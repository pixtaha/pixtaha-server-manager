/**
 * The collector install command shown on "Add server". Pure functions, shared by the page and tests.
 *
 * No secret is ever part of the command: the installer asks for the report token (and the live key)
 * on the server's own terminal without echo, so they never pass through the hub or the clipboard.
 */

export const REPO_RAW = "https://raw.githubusercontent.com/pixtaha/pixtaha-server-manager";

/** Hostname-style: lowercase letters, digits and dashes; no dash at either end; 63 chars max. */
export const NAME_RE = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/;
/** Client names: letters of any script, digits, spaces and a few separators. No quotes or shell characters. */
export const CLIENT_RE = /^[\p{L}\p{N}][\p{L}\p{N} .&+_-]{0,62}$/u;

export type InstallEnv = "production" | "demo" | "dev";

export interface InstallConfig {
  /** Git ref the collector is installed from: the commit this hub was built from, else "main". */
  ref: string;
  /** n8n report webhook (HUB_COLLECTOR_WEBHOOK_URL). Null: the installer asks for it. */
  webhook: string | null;
  /** Supabase URL for the live channel. Null: installed without the live dashboard. */
  liveUrl: string | null;
}

/** POSIX single-quote: safe for any value, including Arabic names and spaces. */
export function shq(v: string): string {
  return `'${v.replace(/'/g, `'\\''`)}'`;
}

export function nameError(name: string, existing: readonly string[]): string | null {
  if (!name) return "Enter a server name.";
  if (!NAME_RE.test(name)) return "Use lowercase letters, digits and dashes only (no spaces, no dash at the ends).";
  if (existing.includes(name)) return "A server with this name is already in the fleet. Pick another name.";
  return null;
}

export function clientError(client: string): string | null {
  if (!client.trim()) return "Enter the client name.";
  if (!CLIENT_RE.test(client.trim())) return "Use letters, digits and spaces only (also . & + _ -).";
  return null;
}

/** Three steps on one line: download the pinned installer, run it, send the first report. */
export function installCommand(cfg: InstallConfig, v: { name: string; client: string; env: InstallEnv }): string {
  const flags = [
    `--ref ${cfg.ref}`,
    `--hostname ${v.name}`,
    `--client ${shq(v.client.trim())}`,
    `--env ${v.env}`,
    cfg.webhook ? `--webhook ${shq(cfg.webhook)}` : "",
    cfg.liveUrl ? `--live-url ${shq(cfg.liveUrl)}` : "",
  ].filter(Boolean);
  return [
    `curl -fsSL ${REPO_RAW}/${cfg.ref}/collector/install.sh -o /tmp/pixtaha-install.sh`,
    `sudo bash /tmp/pixtaha-install.sh ${flags.join(" ")}`,
    "sudo pixtaha-collector report --id-suffix first",
  ].join(" && ");
}
