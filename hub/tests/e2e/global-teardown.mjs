import { rmSync } from "node:fs";
import { STATE } from "./global-setup.mjs";

export default async function globalTeardown() {
  const pm = globalThis.__pm;
  pm?.sample.kill();
  pm?.live.kill();
  await pm?.sb.close();
  rmSync(STATE, { force: true });
  rmSync(new URL("./.auth.json", import.meta.url), { force: true });
  rmSync(new URL("./.totp.txt", import.meta.url), { force: true });
}
