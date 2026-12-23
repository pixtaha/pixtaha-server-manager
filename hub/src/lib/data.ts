import "server-only";
import { connection } from "next/server";
import { requireViewer, viewer } from "./auth/server";
import { liveAccept, liveAcknowledge, liveAlerts, liveConfigured, liveFleet, liveNowFleet, liveNowServer, liveOpenAlertIds, liveRecheck, liveReport, liveReports, liveServer, liveSupabase } from "./live";
import { SAMPLE_ALERTS, SAMPLE_DETAILS, SAMPLE_FLEET, SAMPLE_SUPABASE } from "./sample-data";
import type { AlertsSnapshot, FleetSnapshot, LiveState, ReportListItem, ServerDetail, SupabaseSnapshot } from "./types";

/**
 * Data access for the hub. With SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY set, it reads the
 * schema server_manager on the self-hosted Supabase (see live.ts); without them it serves the
 * fictional sample fleet, so previews and local runs keep working.
 *
 * Every function checks the viewer itself (auth/server.ts viewer()): the (app) layout check alone
 * is not enough, because a client navigation can render a page without running its layout.
 * Page data redirects to sign-in; API data throws.
 */

/** For the API-side data (live poll, re-check, accept). The routes answer 401 before this runs. */
async function assertViewer(): Promise<void> {
  if (!(await viewer()).allowed) throw new Error("unauthorized");
}

export async function getFleet(): Promise<FleetSnapshot> {
  await requireViewer();
  await connection(); // always render per request: fleet data changes every report
  return liveConfigured() ? liveFleet() : SAMPLE_FLEET;
}

/** Latest payload v1 for one server, or `null` when the hostname is unknown. */
export async function getServer(hostname: string): Promise<ServerDetail | null> {
  await requireViewer();
  await connection();
  return liveConfigured() ? liveServer(hostname) : (SAMPLE_DETAILS[hostname] ?? null);
}

/** Live channel for the browser poll. `null` in sample mode (nothing to poll). */
export async function getLive(hostname?: string): Promise<LiveState | LiveState[] | null> {
  await assertViewer();
  if (!liveConfigured()) return null;
  return hostname ? liveNowServer(hostname) : liveNowFleet();
}

export async function requestRecheck(hostname: string): Promise<boolean> {
  await assertViewer();
  if (!liveConfigured()) return false;
  return liveRecheck(hostname);
}

export async function setAccepted(hostname: string, key: string, accept: boolean, note: string | null, by: string | null): Promise<boolean> {
  await assertViewer();
  if (!liveConfigured()) return false;
  return liveAccept(hostname, key, accept, note, by);
}

/** All alerts (open, acknowledged, resolved). Grouping of duplicates happens in the UI. */
export async function getAlerts(): Promise<AlertsSnapshot> {
  await requireViewer();
  await connection();
  return liveConfigured() ? liveAlerts() : SAMPLE_ALERTS;
}

/** Ids of open alerts for the navigation badge. One cached fleet read in live mode, no per-server calls. */
export async function getOpenAlertIds(): Promise<string[]> {
  await requireViewer();
  await connection();
  if (liveConfigured()) return liveOpenAlertIds();
  return SAMPLE_ALERTS.alerts.filter((a) => a.state === "open").map((a) => a.id);
}

/**
 * Save "Acknowledge" (or undo) for a list of issues. Returns the number saved, `"sample"` when there
 * is no database (sample mode keeps it in the browser), or `"not-migrated"` until 0009 is applied.
 */
export async function acknowledgeAlerts(items: { hostname: string; key: string }[], ack: boolean, by: string | null): Promise<number | "sample" | "not-migrated"> {
  await assertViewer();
  if (!liveConfigured()) return "sample";
  const n = await liveAcknowledge(items, ack, by);
  return n === null ? "not-migrated" : n;
}

/** Supabase projects watched by the keep-alive script on each server (collector 1.3.0+). */
export async function getSupabase(): Promise<SupabaseSnapshot> {
  await requireViewer();
  await connection();
  return liveConfigured() ? liveSupabase() : SAMPLE_SUPABASE;
}

/**
 * Stored daily reports, newest first: at most `limit`, optionally for one server (filtered in the
 * database). `hosts` lists every server for the filter chips (from the cached fleet read).
 * Sample mode lists the fictional servers' latest reports.
 */
export async function getReports(opts: { limit?: number; hostname?: string } = {}): Promise<{ sample: boolean; items: ReportListItem[]; hosts: string[] }> {
  await requireViewer();
  await connection();
  const limit = Math.min(1000, Math.max(1, opts.limit ?? 120));
  if (liveConfigured()) {
    const [items, fleet] = await Promise.all([liveReports(limit, opts.hostname), liveFleet()]);
    return { sample: false, items, hosts: fleet.servers.map((s) => s.hostname).sort() };
  }
  const all = Object.values(SAMPLE_DETAILS).map(sampleItem).sort((a, b) => b.generated_at.localeCompare(a.generated_at));
  const items = (opts.hostname ? all.filter((r) => r.hostname === opts.hostname) : all).slice(0, limit);
  return { sample: true, items, hosts: all.map((r) => r.hostname).sort() };
}

export async function getReport(id: string): Promise<{ item: ReportListItem; detail: ServerDetail } | null> {
  await requireViewer();
  await connection();
  if (liveConfigured()) return liveReport(id);
  const d = Object.values(SAMPLE_DETAILS).find((x) => x.report.id === id);
  return d ? { item: sampleItem(d), detail: d } : null;
}

function sampleItem(d: ServerDetail): ReportListItem {
  return {
    id: d.report.id, hostname: d.server.hostname, client: d.server.client, env: d.server.env, type: d.report.type,
    generated_at: d.report.generated_at, received_at: d.report.generated_at, status: d.hub_status,
    critical: d.attention.filter((a) => a.severity === "critical").length, warning: d.attention.filter((a) => a.severity === "warning").length,
  };
}
