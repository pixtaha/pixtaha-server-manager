"use client";

import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";

/**
 * Alert actions shared by the Alerts page and the navigation badge (lives in the app shell).
 *
 * Acknowledge is saved through POST /api/alerts. The list updates at once (optimistic) and is put
 * back if saving fails, with a message that says why. In sample mode there is no database, so the
 * acknowledgement lasts for the browser session and the page says so.
 * Mute exists in sample mode only: nothing on the server side reads it yet.
 */
export type AckResult = { ok: true; saved: "database" | "session" } | { ok: false; message: string };

interface AlertsActions {
  acked: ReadonlySet<string>;
  /** Alert id -> ISO time the mute ends (sample mode only). */
  muted: Readonly<Record<string, string>>;
  acknowledge: (ids: string[]) => Promise<AckResult>;
  mute: (ids: string[], minutes: number) => void;
  /** Open alerts that are not acknowledged. */
  openCount: number;
}

const Ctx = createContext<AlertsActions | null>(null);

/** Alert ids are `<hostname>|<issue key>`. Offline alerts (`|agent.heartbeat`) are not stored issues. */
const HEARTBEAT = "|agent.heartbeat";
function split(id: string): { host: string; key: string } {
  const i = id.indexOf("|");
  return { host: id.slice(0, i), key: id.slice(i + 1) };
}

export function AlertsStateProvider({ openIds, children }: { openIds: string[]; children: ReactNode }) {
  const router = useRouter();
  const [acked, setAcked] = useState<ReadonlySet<string>>(() => new Set());
  const [muted, setMuted] = useState<Record<string, string>>({});

  const acknowledge = useCallback(
    async (ids: string[]): Promise<AckResult> => {
      const add = (list: string[]) => setAcked((cur) => new Set([...cur, ...list]));
      const remove = (list: string[]) => setAcked((cur) => new Set([...cur].filter((id) => !list.includes(id))));
      const stored = ids.filter((id) => !id.endsWith(HEARTBEAT));
      if (!stored.length) {
        return { ok: false, message: "Offline alerts cannot be acknowledged. They close on their own when the server reports again." };
      }
      add(stored);
      try {
        const res = await fetch("/api/alerts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ items: stored.map(split), ack: true }),
        });
        if (res.status === 401) {
          window.location.assign("/login");
          return { ok: false, message: "Your session ended. Sign in again." };
        }
        const body = (await res.json().catch(() => ({}))) as { ok?: boolean; sample?: boolean; error?: string };
        if (res.ok && body.ok) {
          if (body.sample) return { ok: true, saved: "session" };
          router.refresh(); // the server now reports them as acknowledged
          return { ok: true, saved: "database" };
        }
        remove(stored);
        if (body.error === "not-migrated") {
          return { ok: false, message: "Not saved: the database is missing migration 0009 (acknowledge). Apply it, then try again." };
        }
        return { ok: false, message: "Not saved: the database did not answer. Nothing changed. Try again in a moment." };
      } catch {
        remove(stored);
        return { ok: false, message: "Not saved: no connection to the hub. Nothing changed. Check your network and try again." };
      }
    },
    [router],
  );

  const mute = useCallback((ids: string[], minutes: number) => {
    const until = new Date(Date.now() + minutes * 60000).toISOString();
    setMuted((cur) => ({ ...cur, ...Object.fromEntries(ids.map((id) => [id, until])) }));
  }, []);

  const value = useMemo(
    () => ({ acked, muted, acknowledge, mute, openCount: openIds.filter((id) => !acked.has(id)).length }),
    [acked, muted, acknowledge, mute, openIds],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAlertsState(): AlertsActions {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAlertsState must be used inside AlertsStateProvider");
  return v;
}
