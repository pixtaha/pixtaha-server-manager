import { spawn } from "node:child_process";
import { existsSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { setTimeout as sleep } from "node:timers/promises";
import { DEV_SERVICE_KEY, startDevSupabase } from "../dev-supabase.mjs";

const HUB = fileURLToPath(new URL("../..", import.meta.url));
const NEXT = fileURLToPath(new URL("../../node_modules/next/dist/bin/next", import.meta.url));
export const STATE = fileURLToPath(new URL("./.state.json", import.meta.url));

async function startHub(port, env) {
  const child = spawn(process.execPath, [NEXT, "start", "-p", String(port), "-H", "127.0.0.1"], {
    cwd: HUB,
    env: { PATH: process.env.PATH, NODE_ENV: "production", NEXT_TELEMETRY_DISABLED: "1", ...env },
    stdio: "ignore",
  });
  for (let i = 0; i < 150; i++) {
    try {
      await fetch(`http://127.0.0.1:${port}/offline.html`);
      return child;
    } catch {
      await sleep(200);
    }
  }
  child.kill();
  throw new Error(`hub on ${port} did not start`);
}

export default async function globalSetup() {
  if (!existsSync(`${HUB}/.next/BUILD_ID`)) throw new Error("Build first: npm run build");
  const sb = await startDevSupabase({ seed: "edge" });
  const sample = await startHub(3211, {});
  const live = await startHub(3212, {
    SUPABASE_URL: sb.url,
    SUPABASE_SERVICE_ROLE_KEY: DEV_SERVICE_KEY,
    HUB_SECRET: "e2e-only-secret-e2e-only-secret-0000",
    HUB_ADMIN_EMAIL: "owner@example.test",
    HUB_INVITE_TOKEN: "e2e-invite-token",
    HUB_COLLECTOR_WEBHOOK_URL: "https://n8n.example.test/webhook/server-daily-report",
  });
  writeFileSync(STATE, JSON.stringify({ sb: sb.url }));
  globalThis.__pm = { sb, sample, live };
}
