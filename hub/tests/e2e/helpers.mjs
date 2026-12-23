import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const SAMPLE = "http://127.0.0.1:3211";
export const LIVE = "http://127.0.0.1:3212";
export const AUTH = fileURLToPath(new URL("./.auth.json", import.meta.url));
export const EMAIL = "owner@example.test";
export const PASSWORD = "correct horse battery staple 42";

const sbUrl = () => JSON.parse(readFileSync(new URL("./.state.json", import.meta.url), "utf8")).sb;

/** Control the local stand-in database: outage, delay, a new server's first report, raw SQL. */
export async function dev(action, body = {}) {
  const r = await fetch(`${sbUrl()}/__dev/${action}`, { method: "POST", body: JSON.stringify(body) });
  return r.json();
}

/** RFC 6238 code for a base32 secret (what an authenticator app shows). */
export function totp(secretB32, at = Date.now()) {
  const abc = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const ch of secretB32.replace(/[\s=]/g, "").toUpperCase()) bits += abc.indexOf(ch).toString(2).padStart(5, "0");
  const key = Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2)));
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(Math.floor(at / 30000)));
  const h = createHmac("sha1", key).update(msg).digest();
  const o = h[h.length - 1] & 15;
  const n = ((h[o] & 127) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
  return String(n % 1_000_000).padStart(6, "0");
}

/** The page never scrolls sideways. */
export async function noSidewaysScroll(page) {
  return page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);
}

/** Visible controls smaller than 44 px tall on a touch screen (ignoring inline text links). */
export async function smallTargets(page) {
  return page.evaluate(() =>
    [...document.querySelectorAll("button, a.px-btn, a.chip, a.nav-item, input[type=checkbox], input[type=radio], select, .tab, a.rep-row, a.card")]
      .filter((e) => {
        const r = e.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) return false;
        // a checkbox/radio counts with its label
        const box = e.matches("input") && e.closest("label") ? e.closest("label").getBoundingClientRect() : r;
        return box.height < 43.5;
      })
      .map((e) => `${e.tagName}.${e.className}:${Math.round(e.getBoundingClientRect().height)}`),
  );
}
