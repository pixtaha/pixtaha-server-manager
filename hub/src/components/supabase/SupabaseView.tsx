"use client";

import { Check, Copy } from "lucide-react";
import Link from "next/link";
import { useId, useMemo, useState, type ReactNode } from "react";
import { StatusIcon, StatusPill, sevStatus } from "@/components/StatusPill";
import { ago, cairoStamp, mb } from "@/lib/format";
import type { Status, SupabaseProject, SupabaseSnapshot } from "@/lib/types";

/*
 * Supabase keep-alive: every project the script on a server watches (collector 1.3.0+).
 * The hub only reads. Connection strings and keys never reach it: adding a project means running
 * two commands on the server, which this page builds for a given name.
 */

/** Same rule as the server script (add-project.sh): lowercase letters, digits, dash, underscore. */
const NAME_RE = /^[a-z0-9_-]{1,64}$/;
const SCRIPTS = "/opt/supabase-backups/bin";

type Row = SupabaseProject & { hostname: string; client: string; checkedAt: string | null; stale: boolean };

const RANK: Record<Status, number> = { critical: 0, warning: 1, offline: 2, healthy: 3 };

const STATE_LABEL: Record<SupabaseProject["state"], string> = { ok: "Active", paused: "Paused", error: "Unreachable" };
const API_LABEL: Record<SupabaseProject["api"], string> = { ok: "Reachable", fail: "Failing", off: "No key" };

function rowStatus(p: Row): Status {
  if (p.stale) return "offline";
  return sevStatus(p.status);
}

export function SupabaseView({ data }: { data: SupabaseSnapshot }) {
  const rows = useMemo<Row[]>(
    () =>
      data.servers
        .flatMap((s) => s.block.projects.map((p) => ({ ...p, hostname: s.hostname, client: s.client, checkedAt: s.block.checked_at, stale: s.block.stale })))
        .sort((a, b) => RANK[rowStatus(a)] - RANK[rowStatus(b)] || a.name.localeCompare(b.name)),
    [data],
  );
  const count = (pred: (r: Row) => boolean) => rows.filter(pred).length;
  const paused = count((r) => !r.stale && r.state === "paused");
  const unreachable = count((r) => !r.stale && r.state === "error");
  const oldBackup = count((r) => r.backup_status === "warning" || r.backup_status === "critical");
  const noKey = count((r) => r.kind === "cloud" && r.api === "off");
  const stale = data.servers.filter((s) => s.block.stale);

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <h1 className="page-title">Supabase</h1>
          <p className="page-sub">
            Projects the keep-alive script touches every 6 hours, so free projects are not paused. Backups and state come from each server&apos;s newest report.
          </p>
        </div>
      </div>

      <section className="kpis" aria-label="Summary">
        <Tile label="Projects" value={rows.length} sub={`${count((r) => r.kind === "cloud")} cloud · ${count((r) => r.kind === "self-hosted")} self-hosted`} />
        <Tile label="Paused" value={paused} sub={paused ? "Apps using them are down" : "None paused"} status={paused ? "critical" : "healthy"} />
        <Tile label="Unreachable" value={unreachable} sub={unreachable ? "Password or project changed" : "All reachable"} status={unreachable ? "warning" : "healthy"} />
        <Tile label="Backup older than 48 h" value={oldBackup} sub={oldBackup ? "Check the daily backup job" : "All backups fresh"} status={oldBackup ? "warning" : "healthy"} />
      </section>

      {stale.map((s) => (
        <p key={s.hostname} className="panel panel-note" role="status">
          <StatusIcon status="warning" size={13} /> The keep-alive on <span dir="ltr">{s.hostname}</span> has not run for over 13 hours
          {s.block.checked_at ? <> (last run {cairoStamp(s.block.checked_at)})</> : null}. Check its cron job.
        </p>
      ))}

      <section className="panel panel--flush" aria-labelledby="sb-list">
        <div className="panel-head">
          <h2 id="sb-list" className="panel-title">Projects</h2>
          <span className="panel-meta">
            {data.servers.length === 1 ? (
              <>Server <span dir="ltr">{data.servers[0].hostname}</span>
                {data.servers[0].block.checked_at ? <> · checked {ago(data.servers[0].block.checked_at, data.generatedAt)}</> : null}</>
            ) : (
              `${data.servers.length} servers`
            )}
          </span>
        </div>
        {rows.length === 0 ? (
          <div className="panel-body">
            <div className="soon">No server reports Supabase projects yet. Install the keep-alive on a server and update its collector to 1.3.0.</div>
          </div>
        ) : (
          <div className="dtable-wrap">
            <table className="dtable" aria-label="Supabase projects">
              <thead>
                <tr>
                  <th scope="col">Project</th>
                  <th scope="col">Status</th>
                  <th scope="col">Keep-alive</th>
                  <th scope="col">API</th>
                  <th scope="col">Last backup</th>
                  {data.servers.length > 1 ? <th scope="col">Server</th> : null}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={`${r.hostname}/${r.name}`}>
                    <td className="dt-primary">
                      <span dir="ltr" className="ink">{r.name}</span>
                      <div className="subtle" style={{ fontSize: 12 }}>{r.kind === "cloud" ? "Supabase Cloud" : "Self-hosted"}</div>
                    </td>
                    <td data-label="Status"><StatusPill status={rowStatus(r)} size="sm" label={r.stale ? "Not checked" : STATE_LABEL[r.state]} /></td>
                    <td className="muted" data-label="Keep-alive">
                      {r.pings_7d != null ? <span dir="ltr">{r.pings_7d} pings / 7 days</span> : "—"}
                    </td>
                    <td className="muted" data-label="API">
                      {r.kind === "self-hosted" ? "Not needed" : r.api === "fail" ? <StatusPill status="warning" size="sm" variant="plain" label={API_LABEL.fail} /> : API_LABEL[r.api]}
                    </td>
                    <td data-label="Last backup">
                      {r.last_backup_at ? (
                        <StatusPill
                          status={sevStatus(r.backup_status)}
                          size="sm"
                          variant="plain"
                          label={`${ago(r.last_backup_at, data.generatedAt)}${r.last_backup_mb != null ? ` · ${mb(r.last_backup_mb)}` : ""}`}
                        />
                      ) : (
                        <StatusPill status="warning" size="sm" variant="plain" label="No backup" />
                      )}
                    </td>
                    {data.servers.length > 1 ? (
                      <td data-label="Server"><Link href={`/servers/${encodeURIComponent(r.hostname)}`} dir="ltr">{r.hostname}</Link></td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {noKey ? <p className="panel-note">{noKey} cloud {noKey > 1 ? "projects have" : "project has"} no API key: the keep-alive writes to the database but does not call the API. Add the key with step 2 below.</p> : null}
      </section>

      <AddProject existing={rows.map((r) => r.name)} />

      {data.sample ? (
        <p className="sample-note">
          <span className="sample-tag">Sample</span>
          Fictional projects. Live data appears when a server runs the keep-alive with collector 1.3.0.
        </p>
      ) : null}
    </div>
  );
}

function Tile({ label, value, sub, status }: { label: string; value: number; sub: string; status?: Status }) {
  return (
    <div className="kpi">
      <span className="kpi-label">{label}</span>
      <span className="kpi-value" dir="ltr">{value}</span>
      <span className="kpi-sub">
        {status ? <StatusIcon status={status} size={13} /> : null}
        {sub}
      </span>
    </div>
  );
}

function AddProject({ existing }: { existing: string[] }) {
  const ids = { name: useId(), help: useId() };
  const [name, setName] = useState("");
  const [touched, setTouched] = useState(false);
  const error = !name ? "Enter a project name." : !NAME_RE.test(name) ? "Use lowercase letters, digits, - and _ only." : null;
  const taken = !error && existing.includes(name);
  const ready = !error;
  const shown = ready ? name : "project-name";

  return (
    <section className="add-card" aria-labelledby="sb-add">
      <div>
        <h2 id="sb-add" className="panel-title">Add a project</h2>
        <p className="add-p" style={{ marginBlockStart: 6 }}>
          Run these on the backup server. The connection string and key are pasted into the terminal, never into this page, so they stay on the server.
        </p>
      </div>

      <div className="field">
        <label className="field-label" htmlFor={ids.name}>Project name</label>
        <input
          id={ids.name}
          className="field-input mono-input"
          dir="ltr"
          value={name}
          placeholder="client-shop"
          autoComplete="off"
          spellCheck={false}
          onChange={(e) => setName(e.target.value.trim().toLowerCase())}
          onBlur={() => setTouched(true)}
          aria-invalid={touched && !!error}
          aria-describedby={ids.help}
        />
        <span id={ids.help} className="field-help">
          {touched && error ? (
            <span className="field-error"><StatusIcon status="critical" size={13} /> {error}</span>
          ) : taken ? (
            <span className="field-error" style={{ color: "var(--color-warning)" }}><StatusIcon status="warning" size={13} /> Already added. Step 1 will refuse it; step 2 can still update the key.</span>
          ) : (
            "Your own label, used for backup files and alerts. It does not have to match the name in Supabase."
          )}
        </span>
      </div>

      <Step
        n={1}
        title="Back up and keep alive"
        body={<>In Supabase: <strong>Connect</strong> → <strong>Session pooler</strong>. Copy the string, put the database password in place of <code>[YOUR-PASSWORD]</code>, and paste it when asked.</>}
        command={`${SCRIPTS}/add-project.sh ${shown}`}
        enabled={ready}
      />
      <Step
        n={2}
        title="Add API requests (Supabase Cloud only)"
        body={<>In Supabase: <strong>Project Settings</strong> → <strong>API Keys</strong>. Copy the <strong>Publishable</strong> key, or <strong>anon public</strong> on older projects. Never the <code>service_role</code> or secret key.</>}
        command={`${SCRIPTS}/add-rest.sh ${shown}`}
        enabled={ready}
      />
      <p className="field-help">
        The project shows up here after the next keep-alive run (every 6 hours) and the next report. To see it sooner, run{" "}
        <code dir="ltr">{SCRIPTS}/keepalive.sh</code> and press <strong>Re-check now</strong> on the server page.
      </p>
    </section>
  );
}

function Step({ n, title, body, command, enabled }: { n: number; title: string; body: ReactNode; command: string; enabled: boolean }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(command);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };
  return (
    <div className="field">
      <span className="px-eyebrow add-step">{n} · {title}</span>
      <p className="add-p">{body}</p>
      <div className={`cmd${enabled ? "" : " cmd--off"}`} dir="ltr">
        <code className="cmd-code" aria-label={`Step ${n} command`}>{command}</code>
        <div className="cmd-actions">
          <button type="button" className="px-btn px-btn--secondary px-btn--sm" onClick={copy} disabled={!enabled}>
            {copied ? <Check size={16} strokeWidth={2} aria-hidden /> : <Copy size={16} strokeWidth={1.75} aria-hidden />}
            {copied ? "Copied" : "Copy"}
          </button>
        </div>
      </div>
      <span className="sr-only" aria-live="polite">{copied ? `Step ${n} command copied` : ""}</span>
    </div>
  );
}
