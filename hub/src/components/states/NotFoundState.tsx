import { SearchX } from "lucide-react";
import Link from "next/link";

/** A server, report or page that does not exist (or was removed). */
export function NotFoundState({ what = "page" }: { what?: "page" | "server" | "report" }) {
  const text =
    what === "server"
      ? "No server with this name reports to the hub. It may have been renamed or removed, or the link has a typo."
      : what === "report"
        ? "This report is not stored. Reports are kept from the day the server was added; the link may be from before that or mistyped."
        : "Nothing lives at this address. The link may be old or mistyped.";
  return (
    <div className="state">
      <div className="state-icon"><SearchX size={22} strokeWidth={1.75} aria-hidden /></div>
      <h1 className="state-title">{what === "server" ? "Server not found" : what === "report" ? "Report not found" : "Page not found"}</h1>
      <p className="state-text">{text}</p>
      <div className="state-actions">
        <Link href="/" className="px-btn px-btn--primary">Open Fleet</Link>
        {what === "report" ? <Link href="/reports" className="px-btn px-btn--ghost">All reports</Link> : null}
      </div>
    </div>
  );
}
