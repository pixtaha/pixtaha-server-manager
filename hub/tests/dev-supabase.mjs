// Local stand-in for the self-hosted Supabase, for development and tests only.
//
// An in-process Postgres (PGlite) with every migration in supabase/migrations applied, behind the
// one PostgREST endpoint the hub uses: POST /rest/v1/rpc/<function> with JSON arguments.
// Seeded from the fictional sample fleet (src/lib/sample-data.ts). Nothing real is read or written.
//
//   node tests/dev-supabase.mjs            # prints the env to run the hub against it
//
// Options (env): DEV_SB_PORT, DEV_SB_SKIP=0009 (leave a migration out), DEV_SB_SEED=sample|empty|edge
import { readdirSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { PGlite } from "@electric-sql/pglite";
import ts from "typescript";

const here = dirname(fileURLToPath(import.meta.url));
const MIGRATIONS = join(here, "../../supabase/migrations");
export const DEV_SERVICE_KEY = "dev-service-role-key-not-a-secret";

async function sampleDetails() {
  const src = readFileSync(join(here, "../src/lib/sample-data.ts"), "utf8");
  const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
  const file = join(mkdtempSync(join(tmpdir(), "pm-sample-")), "sample-data.mjs");
  writeFileSync(file, js);
  return (await import(pathToFileURL(file).href)).SAMPLE_DETAILS;
}

/** Fictional payloads as a collector would send them, dated a few minutes ago. */
async function seedPayloads(kind) {
  if (kind === "empty") return [];
  const details = await sampleDetails();
  const at = new Date(Date.now() - 6 * 60 * 1000).toISOString();
  const day = at.slice(0, 10).replace(/-/g, "");
  const out = Object.values(details).map((d) => {
    const { hub_status: _h, sample: _s, live: _l, ...p } = d;
    return { ...p, report: { ...p.report, id: `rpt_${d.server.hostname}_${day}`, generated_at: at } };
  });
  if (kind === "edge") {
    // long names, Arabic client and titles, to test wrapping and mixed-direction text
    const base = out[0];
    out.push({
      ...base,
      report: { ...base.report, id: `rpt_edge_${day}` },
      server: { ...base.server, hostname: "a-very-long-server-name-that-keeps-going-and-going-for-sixty-ch", client: "شركة النماء للتجارة والمقاولات العامة المحدودة" },
      attention: [
        { key: "n8n.failed:ar", id: "n8n.executions_failed", severity: "warning", title: "كامبينات النماء — تجميع الأداء (v2): 27 failed executions in 24h", impact: "سير العمل يفشل كل ساعة منذ 03:00 بسبب خطأ 402 من Supabase.", action: "افتح آخر تنفيذ فاشل في n8n-ops ثم راجع حالة مشروع Supabase." },
        { key: "long:1", id: "image.unpinned", severity: "critical", title: "A_title_without_any_spaces_that_must_still_wrap_inside_its_card_instead_of_pushing_the_page_sideways_0123456789", impact: "x".repeat(300), action: "y".repeat(200) },
      ],
    });
  }
  return out;
}

export async function startDevSupabase({ port = 0, skip = [], seed = "sample" } = {}) {
  const db = new PGlite();
  await db.exec("create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;");
  const files = readdirSync(MIGRATIONS).filter((f) => f.endsWith(".sql")).sort();
  for (const f of files) {
    if (skip.some((s) => f.startsWith(s))) continue;
    await db.exec(readFileSync(join(MIGRATIONS, f), "utf8"));
  }
  for (const p of await seedPayloads(seed)) await db.query("select server_manager.ingest_report($1::jsonb)", [JSON.stringify(p)]);

  const calls = [];
  let down = false;
  let delayMs = 0;
  const server = createServer(async (req, res) => {
    let body = "";
    for await (const chunk of req) body += chunk;
    const m = /^\/rest\/v1\/rpc\/([a-z_0-9]+)$/.exec(req.url ?? "");
    const send = (status, obj) => {
      res.writeHead(status, { "Content-Type": "application/json" });
      res.end(JSON.stringify(obj));
    };
    // test controls (dev only): outage, delay, a server's first report, RPC call log
    const ctl = /^\/__dev\/([a-z]+)$/.exec(req.url ?? "");
    if (ctl) {
      const v = JSON.parse(body || "{}");
      if (ctl[1] === "down") down = Boolean(v.down);
      else if (ctl[1] === "delay") delayMs = Number(v.ms) || 0;
      else if (ctl[1] === "ingest") await db.query("select server_manager.ingest_report($1::jsonb)", [JSON.stringify(v)]);
      else if (ctl[1] === "reset") calls.length = 0;
      else if (ctl[1] === "exec") await db.exec(v.sql);
      else if (ctl[1] === "sql") return send(200, (await db.query(v.sql, v.params ?? [])).rows);
      return send(200, { ok: true, calls });
    }
    if (down) return send(503, { message: "database unavailable (dev switch)" });
    if (delayMs) await new Promise((r) => setTimeout(r, delayMs));
    if (req.method !== "POST" || !m) return send(404, { message: "not found" });
    if (req.headers.apikey !== DEV_SERVICE_KEY) return send(401, { message: "invalid api key" });
    const fn = m[1];
    let args = {};
    try {
      args = JSON.parse(body || "{}");
    } catch {
      return send(400, { message: "bad json" });
    }
    calls.push({ fn, op: args.op ?? null });
    const exists = await db.query("select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = $1", [fn]);
    if (!exists.rows.length) return send(404, { code: "PGRST202", message: `function public.${fn} not found` });
    const names = Object.keys(args);
    if (names.some((n) => !/^[a-z_0-9]+$/.test(n))) return send(400, { message: "bad argument name" });
    const sql = `select public.${fn}(${names.map((n, i) => `${n} => $${i + 1}`).join(", ")}) as r`;
    const params = names.map((n) => (args[n] !== null && typeof args[n] === "object" ? JSON.stringify(args[n]) : args[n]));
    try {
      const r = await db.query(sql, params);
      send(200, r.rows[0].r);
    } catch (e) {
      send(400, { message: String(e.message ?? e) });
    }
  });
  await new Promise((r) => server.listen(port, "127.0.0.1", r));
  const url = `http://127.0.0.1:${server.address().port}`;
  return {
    url,
    db,
    calls,
    /** Simulate an outage (every call answers 503) or a slow database. */
    setDown: (v) => (down = v),
    setDelay: (ms) => (delayMs = ms),
    /** A server sends its first report (what `pixtaha-collector report --id-suffix first` does through n8n). */
    ingest: (payload) => db.query("select server_manager.ingest_report($1::jsonb)", [JSON.stringify(payload)]),
    close: async () => {
      await new Promise((r) => server.close(r));
      await db.close();
    },
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const sb = await startDevSupabase({
    port: Number(process.env.DEV_SB_PORT ?? 54329),
    skip: (process.env.DEV_SB_SKIP ?? "").split(",").filter(Boolean),
    seed: process.env.DEV_SB_SEED ?? "sample",
  });
  console.log(`dev Supabase on ${sb.url}\n\nRun the hub against it (fictional data, local only):\n  SUPABASE_URL=${sb.url} SUPABASE_SERVICE_ROLE_KEY=${DEV_SERVICE_KEY} HUB_SECRET=dev-only-secret-dev-only-secret-000 HUB_ADMIN_EMAIL=owner@example.test HUB_INVITE_TOKEN=dev-invite npm run dev\n  then open http://localhost:3000/login/setup?invite=dev-invite`);
}
