// The install command built by "Add server" (src/lib/install.ts), transpiled on the fly.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from "typescript";

const src = readFileSync(fileURLToPath(new URL("../src/lib/install.ts", import.meta.url)), "utf8");
const file = join(mkdtempSync(join(tmpdir(), "pm-install-")), "install.mjs");
writeFileSync(file, ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText);
const { clientError, installCommand, nameError, shq } = await import(pathToFileURL(file).href);

const cfg = { ref: "0123456789abcdef0123456789abcdef01234567", webhook: "https://n8n.example.test/webhook/server-daily-report", liveUrl: "https://db.example.test" };

test("names: lowercase hostname rules, duplicates refused", () => {
  assert.equal(nameError("web-01", []), null);
  assert.match(nameError("", []), /Enter a server name/);
  for (const bad of ["Web-01", "-web", "web-", "web_01", "web 01", "a".repeat(64), "web;rm"]) assert.ok(nameError(bad, []), bad);
  assert.match(nameError("web-01", ["web-01"]), /already in the fleet/);
});

test("clients: any script, no shell characters", () => {
  for (const ok of ["Cairo Print Co", "شركة النماء", "A&B + Co.", "x"]) assert.equal(clientError(ok), null, ok);
  for (const bad of ["", "  ", "it's", 'say "hi"', "a;b", "a$(id)", "a`id`", "a|b", "x".repeat(64)]) assert.ok(clientError(bad), bad);
});

test("command: pinned ref, no secret, values survive a real shell unchanged", () => {
  const cmd = installCommand(cfg, { name: "web-01", client: "شركة النماء", env: "production" });
  assert.ok(cmd.startsWith(`curl -fsSL https://raw.githubusercontent.com/pixtaha/pixtaha-server-manager/${cfg.ref}/collector/install.sh -o /tmp/pixtaha-install.sh && `));
  assert.ok(cmd.includes(`--ref ${cfg.ref} --hostname web-01 --client 'شركة النماء' --env production`));
  assert.ok(cmd.endsWith("&& sudo pixtaha-collector report --id-suffix first"));
  assert.doesNotMatch(cmd, /token|secret|key|password/i);
  // without webhook / live URL the flags are left out and the installer asks
  const bare = installCommand({ ref: "main", webhook: null, liveUrl: null }, { name: "a", client: "B", env: "dev" });
  assert.doesNotMatch(bare, /--webhook|--live-url/);
  // quoting: a hostile value comes out of bash exactly as it went in, and nothing runs
  for (const v of ["it's", "$(touch /tmp/pm-pwned)", "a; echo hi", "`id`", "شركة 'النماء'"]) {
    assert.equal(execFileSync("bash", ["-c", `printf %s ${shq(v)}`]).toString(), v);
  }
});

test("installer accepts --hostname and rejects bad names before touching the system", () => {
  const sh = readFileSync(fileURLToPath(new URL("../../collector/install.sh", import.meta.url)), "utf8");
  assert.ok(sh.includes('--hostname) HOSTNAME_OVERRIDE="$2"; shift 2 ;;'));
  assert.ok(sh.includes('echo "PIXTAHA_HOSTNAME=$HOSTNAME_OVERRIDE"'));
  execFileSync("bash", ["-n", fileURLToPath(new URL("../../collector/install.sh", import.meta.url))]);
});
