"use client";

import { RotateCw, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useEffect, useSyncExternalStore, useTransition } from "react";
import { useRouter } from "next/navigation";

/**
 * Shown when a page could not be rendered (most often: the dashboard database did not answer).
 * Says what happened, what is not affected, and what to do next. "Try again" re-renders the route;
 * it also retries on its own every 20 seconds and when the browser comes back online.
 */
const RETRY_EVERY_MS = 20_000;

function subscribeOnline(cb: () => void): () => void {
  window.addEventListener("online", cb);
  window.addEventListener("offline", cb);
  return () => {
    window.removeEventListener("online", cb);
    window.removeEventListener("offline", cb);
  };
}

export function ErrorState({ error, reset, home = true }: { error: Error & { digest?: string }; reset: () => void; home?: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const offline = useSyncExternalStore(subscribeOnline, () => !navigator.onLine, () => false);

  const retry = () =>
    start(() => {
      router.refresh();
      reset();
    });

  // A database outage ends on its own: try again every 20 seconds while this screen is open.
  useEffect(() => {
    const t = setInterval(() => {
      if (!document.hidden && navigator.onLine) retry();
    }, RETRY_EVERY_MS);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    console.error("hub page error:", error.digest ?? error.message);
    // back online: try again without waiting for a tap
    window.addEventListener("online", retry);
    return () => window.removeEventListener("online", retry);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [error]);

  return (
    <div className="state" role="alert">
      <div className="state-icon state-icon--warn"><TriangleAlert size={22} strokeWidth={1.75} aria-hidden /></div>
      <h1 className="state-title">{offline ? "You are offline" : "This page could not load"}</h1>
      <p className="state-text">
        {offline
          ? "The hub needs a connection to read your fleet. It will retry on its own when you are back online."
          : "The hub could not read the dashboard database. That usually means the database host is restarting or unreachable. Your servers keep running and Telegram alerts are sent separately."}
      </p>
      <div className="state-actions">
        <button type="button" className="px-btn px-btn--primary" onClick={retry} disabled={pending} aria-busy={pending}>
          <RotateCw size={18} strokeWidth={1.75} aria-hidden className={pending ? "spin" : undefined} /> {pending ? "Trying…" : "Try again"}
        </button>
        {home ? <Link href="/" className="px-btn px-btn--ghost">Back to Fleet</Link> : null}
      </div>
      {offline ? null : <p className="state-auto">Retrying on its own every 20 seconds.</p>}
      {error.digest ? <p className="state-ref">If it keeps failing, search the Vercel logs for <span dir="ltr" className="mono">{error.digest}</span></p> : null}
    </div>
  );
}
