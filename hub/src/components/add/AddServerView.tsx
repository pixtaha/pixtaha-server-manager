"use client";

import { ArrowRight, Check, ChevronDown, Copy, Loader, PencilLine } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useState } from "react";
import { StatusIcon, StatusPill } from "@/components/StatusPill";
import { useLivePoll } from "@/components/live/useLivePoll";
import { clientError as clientErr, installCommand, nameError as nameErr, type InstallConfig } from "@/lib/install";
import type { Env, LiveState } from "@/lib/types";

/*
 * Add server (layout from docs/design/dashboard-app.dc.html, pg.add).
 *
 * Live: the page builds the real install command for the server (no secret in it: the installer asks
 * for the report token on the server's terminal), then watches the fleet and switches to "Connected"
 * the moment the new name sends its first report.
 * Sample mode (no database): same form and command; "Connected" can only be previewed.
 */

const NEW_CLIENT = "__new";
const ENVS: Env[] = ["production", "demo", "dev"];
const SAMPLE_NAME = "souq-sahel-api";
const DRAFT_KEY = "pm.add.draft";

const cairoClock = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Cairo", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).format(new Date(iso));

interface Draft { name: string; client: string; newClient: string; env: Env }

export function AddServerView({
  clients,
  hostnames,
  install,
  sample,
  preview,
  previewName,
  now,
}: {
  clients: string[];
  hostnames: string[];
  install: InstallConfig;
  /** No database: nothing can connect, the connected state is a preview. */
  sample: boolean;
  /** Sample mode only: show the connected state (`/add?step=success`). */
  preview: boolean;
  previewName?: string;
  now: string;
}) {
  const ids = { name: useId(), nameHelp: useId(), client: useId(), newClient: useId(), newClientHelp: useId(), env: useId() };
  const [name, setName] = useState(preview ? (previewName && !nameErr(previewName, []) ? previewName : SAMPLE_NAME) : "");
  const [touched, setTouched] = useState(false);
  const [client, setClient] = useState(clients[0] ?? NEW_CLIENT);
  const [newClient, setNewClient] = useState("");
  const [clientTouched, setClientTouched] = useState(false);
  const [env, setEnv] = useState<Env>("production");
  const [copied, setCopied] = useState<"ok" | "blocked" | null>(null);

  // What was typed survives a reload or a trip to another page (this browser tab only).
  useEffect(() => {
    if (preview) return;
    try {
      const d = JSON.parse(sessionStorage.getItem(DRAFT_KEY) ?? "null") as Partial<Draft> | null;
      if (!d) return;
      if (typeof d.name === "string") setName(d.name);
      if (typeof d.client === "string" && (d.client === NEW_CLIENT || clients.includes(d.client))) setClient(d.client);
      if (typeof d.newClient === "string") setNewClient(d.newClient);
      if (d.env && ENVS.includes(d.env)) setEnv(d.env);
    } catch {
      // storage blocked or unreadable: start empty
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (preview) return;
    try {
      sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ name, client, newClient, env } satisfies Draft));
    } catch {
      // ignore
    }
  }, [preview, name, client, newClient, env]);

  const clientName = client === NEW_CLIENT ? newClient.trim() : client;
  const nameError = nameErr(name, preview ? [] : hostnames);
  const clientError = client === NEW_CLIENT ? clientErr(newClient) : null;
  const ready = !nameError && !clientError && !!clientName;
  const command = ready ? installCommand(install, { name, client: clientName, env }) : null;

  // Live: watch the fleet for the new name (every 5 s, only while the form is complete).
  const { data: live, failed } = useLivePoll<LiveState[]>(!sample && ready ? "/api/live" : null, [], Date.parse(now));
  const arrived = live.find((l) => l.hostname === name) ?? null;
  const connected = preview || Boolean(arrived);
  const connectedAt = arrived?.live_at ?? arrived?.last_report_at ?? now;
  useEffect(() => {
    if (!arrived) return;
    try {
      sessionStorage.removeItem(DRAFT_KEY);
    } catch {
      // ignore
    }
  }, [arrived]);

  const copy = async () => {
    if (!command) return;
    try {
      await navigator.clipboard.writeText(command);
      setCopied("ok");
      setTimeout(() => setCopied(null), 1600);
    } catch {
      setCopied("blocked"); // the command is fully visible and selectable below
    }
  };

  return (
    <div className="stack add">
      <div className="add-head">
        <h1 className="page-title">Add server</h1>
        <span className="muted">The agent is read-only. It reports and never changes anything on the server.</span>
      </div>

      <div className="add-grid">
        {/* ---------- 1 · details ---------- */}
        <section className="add-card" aria-labelledby="add-details">
          <h2 id="add-details" className="px-eyebrow add-step">1 · Details</h2>

          <div className="field">
            <label htmlFor={ids.name} className="field-label">Server name</label>
            <input
              id={ids.name}
              className="field-input mono-input"
              dir="ltr"
              value={name}
              placeholder={SAMPLE_NAME}
              autoComplete="off"
              spellCheck={false}
              autoCapitalize="none"
              inputMode="url"
              disabled={connected}
              aria-invalid={touched && !!nameError}
              aria-describedby={ids.nameHelp}
              onChange={(e) => setName(e.target.value.toLowerCase().replace(/\s+/g, "-"))}
              onBlur={() => setTouched(true)}
            />
            <span id={ids.nameHelp} className="field-help">
              {touched && nameError ? (
                <span className="field-error"><StatusIcon status="critical" size={13} />{nameError}</span>
              ) : (
                "Lowercase, as it should appear in reports and alerts."
              )}
            </span>
          </div>

          <div className="field">
            <label htmlFor={ids.client} className="field-label">Client</label>
            <span className="field-select">
              <select id={ids.client} className="field-input" value={client} disabled={connected} onChange={(e) => setClient(e.target.value)}>
                {clients.map((c) => <option key={c} value={c}>{c}</option>)}
                <option value={NEW_CLIENT}>+ New client</option>
              </select>
              <ChevronDown size={16} strokeWidth={1.75} aria-hidden />
            </span>
          </div>
          {client === NEW_CLIENT ? (
            <div className="field">
              <label htmlFor={ids.newClient} className="field-label">New client name</label>
              <input
                id={ids.newClient}
                className="field-input"
                dir="auto"
                value={newClient}
                placeholder="Client name"
                autoComplete="off"
                maxLength={63}
                disabled={connected}
                aria-invalid={clientTouched && !!clientError}
                aria-describedby={ids.newClientHelp}
                onChange={(e) => setNewClient(e.target.value)}
                onBlur={() => setClientTouched(true)}
              />
              <span id={ids.newClientHelp} className="field-help">
                {clientTouched && clientError ? <span className="field-error"><StatusIcon status="critical" size={13} />{clientError}</span> : "As it should appear in reports. Arabic is fine."}
              </span>
            </div>
          ) : null}

          <fieldset className="field seg-field" disabled={connected}>
            <legend className="field-label">Environment</legend>
            <div className="seg">
              {ENVS.map((e) => (
                <label key={e} className="seg-opt">
                  <input type="radio" name={ids.env} value={e} checked={env === e} onChange={() => setEnv(e)} />
                  <span>{e}</span>
                </label>
              ))}
            </div>
          </fieldset>
        </section>

        {/* ---------- 2 · install ---------- */}
        <section className="add-card" aria-labelledby="add-install">
          <h2 id="add-install" className="px-eyebrow add-step">2 · Install the agent</h2>
          <p className="add-p">
            Run this once on the server as a sudo user. It asks for the <strong className="ink">report token</strong>
            {install.liveUrl ? <> and the <strong className="ink">live key</strong></> : null} without showing {install.liveUrl ? "them" : "it"}: paste {install.liveUrl ? "them" : "it"} from your password manager.
            {install.webhook ? null : " It also asks for the report webhook URL."}
          </p>

          <div className={`cmd cmd--block${command ? "" : " cmd--off"}`} dir="ltr">
            <code className="cmd-code" aria-label="Install command" tabIndex={command ? 0 : -1}>
              {command ?? "Enter a server name and client to build the command."}
            </code>
            <div className="cmd-actions">
              <button type="button" className={`px-btn ${connected ? "px-btn--secondary" : "px-btn--primary"} px-btn--sm`} onClick={copy} disabled={!command}>
                {copied === "ok" ? <Check size={16} strokeWidth={2} aria-hidden /> : <Copy size={16} strokeWidth={1.75} aria-hidden />}
                {copied === "ok" ? "Copied" : "Copy command"}
              </button>
            </div>
          </div>
          <span className="sr-only" aria-live="polite">{copied === "ok" ? "Install command copied" : ""}</span>
          {copied === "blocked" ? (
            <p className="field-error" role="alert"><StatusIcon status="warning" size={13} />The browser blocked the clipboard. Select the command above and copy it by hand.</p>
          ) : null}

          <div className="cmd-meta">
            <span>Pinned to <span dir="ltr" className="mono ink">{install.ref.slice(0, 12)}</span></span>
            <span>Needs systemd, curl, Python 3.8+ · Docker optional</span>
          </div>

          {sample ? (
            <p className="sample-note">
              <span className="sample-tag">Sample</span>
              No database is connected, so a server cannot report to this hub. The command is the real one and works against a live hub.
            </p>
          ) : null}

          <div className="add-status">
            {connected ? (
              <div className="connected" role="status">
                <div className="connected-top">
                  <StatusPill status="healthy" label="Connected" />
                  <span className="muted nowrap add-when">First report <span dir="ltr">{cairoClock(connectedAt)}</span></span>
                </div>
                <span className="connected-text">
                  <span dir="ltr" className="cell-strong">{name}</span> is reporting. Its first full report is on the server page now; the daily email starts tomorrow at 09:00 Cairo.
                </span>
                <div className="connected-actions">
                  {arrived || hostnames.includes(name) ? (
                    <Link href={`/servers/${name}`} className="px-btn px-btn--primary">Open server <ArrowRight size={18} strokeWidth={1.75} aria-hidden className="px-flip-rtl" /></Link>
                  ) : (
                    <Link href="/" className="px-btn px-btn--primary">Open Fleet <ArrowRight size={18} strokeWidth={1.75} aria-hidden className="px-flip-rtl" /></Link>
                  )}
                  <a href="/add" className="px-btn px-btn--ghost">Add another</a>
                </div>
              </div>
            ) : (
              <div className="waiting" role="status" aria-live="polite">
                {ready && !sample ? (
                  <span className="waiting-spin" aria-hidden><Loader size={20} strokeWidth={1.75} /></span>
                ) : (
                  <span className="waiting-idle" aria-hidden><PencilLine size={20} strokeWidth={1.75} /></span>
                )}
                <div className="waiting-text">
                  <span className="cell-strong">{!ready ? "Fill in step 1 first" : sample ? "Nothing to wait for in sample mode" : failed ? "Cannot reach the hub right now" : "Waiting for the first report…"}</span>
                  <span className="muted add-when">
                    {!ready
                      ? "The command appears as soon as the name and client are valid."
                      : sample
                        ? "With a database connected, this turns to Connected when the server reports."
                        : failed
                          ? "Still trying every 5 seconds. The install on the server is not affected."
                          : "Checking every 5 seconds. The last part of the command sends the first report, usually within a minute."}
                  </span>
                </div>
              </div>
            )}
          </div>
          {sample && !preview ? <Link href="/add?step=success" className="preview-link">Preview the connected state</Link> : null}
        </section>
      </div>
    </div>
  );
}
