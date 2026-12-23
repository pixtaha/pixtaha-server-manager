import { NextResponse } from "next/server";
import { viewer } from "@/lib/auth/server";
import { acknowledgeAlerts } from "@/lib/data";

/**
 * POST /api/alerts  { items: [{ host, key }], ack: boolean }
 * Save "Acknowledge" (or undo) for open issues: they move to the Acknowledged tab and leave the
 * open count. Needs a full session (MFA done); same-origin only. Fails closed.
 *   200 { ok: true, saved }        saved in the database
 *   200 { ok: true, sample: true } sample mode: nothing to save, the browser keeps it for the session
 *   501 { error: "not-migrated" }  migration 0009 is not applied yet
 */
export const dynamic = "force-dynamic";

const HOST = /^[A-Za-z0-9][A-Za-z0-9._-]{0,252}$/;
const MAX_ITEMS = 500;
const noStore = { "Cache-Control": "no-store" };
const bad = () => NextResponse.json({ error: "bad request" }, { status: 400, headers: noStore });

export async function POST(req: Request) {
  const v = await viewer();
  if (!v.allowed) return NextResponse.json({ error: "unauthorized" }, { status: 401, headers: noStore });
  const origin = req.headers.get("origin");
  const hosts = [req.headers.get("host"), req.headers.get("x-forwarded-host")].filter(Boolean);
  if (origin && !hosts.includes(new URL(origin).host)) return NextResponse.json({ error: "bad origin" }, { status: 403, headers: noStore });

  let body: { items?: unknown; ack?: unknown };
  try {
    body = await req.json();
  } catch {
    return bad();
  }
  if (!Array.isArray(body.items) || body.items.length === 0 || body.items.length > MAX_ITEMS || typeof body.ack !== "boolean") return bad();
  const items: { hostname: string; key: string }[] = [];
  for (const it of body.items as { host?: unknown; key?: unknown }[]) {
    const host = typeof it?.host === "string" ? it.host : "";
    const key = typeof it?.key === "string" ? it.key : "";
    if (!HOST.test(host) || !key || key.length > 500) return bad();
    items.push({ hostname: host, key });
  }
  try {
    const r = await acknowledgeAlerts(items, body.ack, v.session?.email ?? null);
    if (r === "sample") return NextResponse.json({ ok: true, sample: true }, { headers: noStore });
    if (r === "not-migrated") return NextResponse.json({ error: "not-migrated" }, { status: 501, headers: noStore });
    return NextResponse.json({ ok: true, saved: r }, { headers: noStore });
  } catch {
    return NextResponse.json({ error: "unavailable" }, { status: 503, headers: noStore });
  }
}
