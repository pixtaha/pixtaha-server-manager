// Runs every migration in supabase/migrations against an in-process Postgres (PGlite) and checks
// the hub read/write API. Nothing here touches a real database.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";

const dir = join(dirname(fileURLToPath(import.meta.url)), "../../supabase/migrations");
const files = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();

async function freshDb() {
  const db = new PGlite();
  // roles that exist on Supabase
  await db.exec("create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;");
  for (const f of files) await db.exec(readFileSync(join(dir, f), "utf8"));
  return db;
}

const report = (host, id, at, attention) => ({
  schema_version: "1.0",
  report: { id, type: "daily", generated_at: at },
  server: { hostname: host, client: "Test Client", env: "dev" },
  status: { overall: attention.length ? "warning" : "healthy" },
  attention,
});
const item = (key, severity = "warning") => ({ key, id: key.split(":")[0], severity, title: `title ${key}`, impact: "", action: "" });
const one = async (db, sql, params = []) => (await db.query(sql, params)).rows[0];

test("all migrations apply, twice", async () => {
  const db = await freshDb();
  for (const f of files) await db.exec(readFileSync(join(dir, f), "utf8"));
  await db.close();
});

test("acknowledge is saved, leaves the open list, and only touches open issues (0009)", async () => {
  const db = await freshDb();
  await db.query("select server_manager.ingest_report($1::jsonb)", [JSON.stringify(report("alpha", "r1", "2026-01-01T07:00:00Z", [item("image.unpinned:a"), item("fw.inactive", "critical")]))]);
  await db.query("select server_manager.ingest_report($1::jsonb)", [JSON.stringify(report("beta", "r2", "2026-01-01T07:00:00Z", [item("disk.full")]))]);

  let fleet = (await one(db, "select public.sm_fleet() as j")).j;
  assert.deepEqual(fleet.map((r) => r.hostname), ["alpha", "beta"]);
  assert.deepEqual(fleet[0].acknowledged, []);

  const res = (await one(db, "select public.sm_issue_ack($1::jsonb, true, 'op@example.test') as j", [JSON.stringify([{ hostname: "alpha", key: "image.unpinned:a" }, { hostname: "nope", key: "x" }])])).j;
  assert.equal(res.updated, 1);

  fleet = (await one(db, "select public.sm_fleet() as j")).j;
  assert.deepEqual(fleet[0].acknowledged, ["image.unpinned:a"]);
  assert.deepEqual(fleet[1].acknowledged, []);

  const alerts = (await one(db, "select public.sm_alerts() as j")).j;
  assert.equal(alerts.length, 2);
  const a = alerts[0].issues.find((i) => i.key === "image.unpinned:a");
  assert.ok(a.acknowledged_at);
  assert.equal(alerts[0].issues.find((i) => i.key === "fw.inactive").acknowledged_at, null);
  // same rows as the per-server call
  const srv = (await one(db, "select public.sm_server('alpha') as j")).j;
  assert.deepEqual(alerts[0].issues.map((i) => i.key).sort(), srv.issues.map((i) => i.key).sort());

  // undo
  await db.query("select public.sm_issue_ack($1::jsonb, false)", [JSON.stringify([{ hostname: "alpha", key: "image.unpinned:a" }])]);
  fleet = (await one(db, "select public.sm_fleet() as j")).j;
  assert.deepEqual(fleet[0].acknowledged, []);

  // a resolved issue cannot be acknowledged
  await db.query("select server_manager.ingest_report($1::jsonb)", [JSON.stringify(report("beta", "r3", "2026-01-02T07:00:00Z", []))]);
  const r2 = (await one(db, "select public.sm_issue_ack($1::jsonb, true) as j", [JSON.stringify([{ hostname: "beta", key: "disk.full" }])])).j;
  assert.equal(r2.updated, 0);

  // garbage input does not throw
  assert.equal((await one(db, "select public.sm_issue_ack('{}'::jsonb, true) as j")).j.updated, 0);
  await db.close();
});

test("hub API is closed to anon and authenticated", async () => {
  const db = await freshDb();
  for (const fn of ["sm_fleet()", "sm_alerts()", "sm_server(text)", "sm_issue_ack(jsonb, boolean, text)", "sm_issue_accept(text, text, boolean, text, text)", "sm_reports(integer, text)", "sm_report(text)", "sm_auth(text, jsonb)", "sm_recheck(text)", "sm_live_fleet()", "sm_live_server(text)"]) {
    for (const role of ["anon", "authenticated"]) {
      const r = await one(db, `select has_function_privilege('${role}', 'public.${fn}', 'execute') as ok`);
      assert.equal(r.ok, false, `${role} must not execute ${fn}`);
    }
    assert.equal((await one(db, `select has_function_privilege('service_role', 'public.${fn}', 'execute') as ok`)).ok, true, `service_role executes ${fn}`);
  }
  for (const t of ["servers", "reports", "issues", "hub_users", "hub_sessions", "hub_passkeys", "hub_backup_codes", "settings", "live_points"]) {
    for (const role of ["anon", "authenticated"]) {
      const r = await one(db, `select has_table_privilege('${role}', 'server_manager.${t}', 'select') as ok`);
      assert.equal(r.ok, false, `${role} must not read ${t}`);
    }
  }
  await db.close();
});
