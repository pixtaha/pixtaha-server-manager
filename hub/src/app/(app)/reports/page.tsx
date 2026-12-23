import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { StatusPill } from "@/components/StatusPill";
import { getReports } from "@/lib/data";
import { cairoTime } from "@/lib/format";
import type { ReportListItem } from "@/lib/types";

export const metadata = { title: "Daily reports" };

const DAY = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Cairo", weekday: "long", day: "numeric", month: "long", year: "numeric" });
const dayKey = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo" }).format(new Date(iso));

/** Reports loaded per step. The list grows by this much with "Show older reports". */
const PAGE = 120;
const MAX = 960;

/**
 * Every daily report the collectors sent, newest first, grouped by Cairo day.
 * `?server=<hostname>` filters in the database; `?n=<count>` loads more (120 per step).
 */
export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ server?: string; n?: string }> }) {
  const sp = await searchParams;
  const server = sp.server && /^[A-Za-z0-9][A-Za-z0-9._-]{0,252}$/.test(sp.server) ? sp.server : undefined;
  const n = Math.min(MAX, Math.max(PAGE, Math.round(Number(sp.n) / PAGE) * PAGE || PAGE));
  // one extra row tells us whether older reports exist
  const { sample, items: fetched, hosts } = await getReports({ limit: n + 1, hostname: server });
  const more = fetched.length > n;
  const list = fetched.slice(0, n);

  const days = new Map<string, ReportListItem[]>();
  for (const r of list) {
    const k = dayKey(r.generated_at);
    days.set(k, [...(days.get(k) ?? []), r]);
  }
  const href = (h?: string, count?: number) => {
    const q = new URLSearchParams();
    if (h) q.set("server", h);
    if (count && count > PAGE) q.set("n", String(count));
    const s = q.toString();
    return s ? `/reports?${s}` : "/reports";
  };

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <h1 className="page-title">Daily reports</h1>
          <p className="page-sub">Every report the collectors sent, as it was when it arrived. The 09:00 email is built from the same report.</p>
        </div>
      </div>

      {hosts.length > 1 ? (
        <nav className="chip-row" aria-label="Filter by server">
          <Link href="/reports" className="chip" aria-current={!server ? "page" : undefined}>All servers</Link>
          {hosts.map((h) => (
            <Link key={h} href={href(h)} className="chip" aria-current={server === h ? "page" : undefined} dir="ltr">{h}</Link>
          ))}
        </nav>
      ) : null}

      {list.length === 0 ? (
        <div className="soon">
          {server ? (
            <>No reports from <span dir="ltr" className="cell-strong">{server}</span> yet. <Link href="/reports">Show all servers</Link></>
          ) : (
            <>No reports yet. Each server sends one at 08:55 Cairo time. <Link href="/add">Add a server</Link></>
          )}
        </div>
      ) : (
        [...days.entries()].map(([k, rows]) => (
          <section key={k} className="panel panel--flush" aria-label={DAY.format(new Date(rows[0].generated_at))}>
            <div className="panel-head">
              <h2 className="panel-title">{DAY.format(new Date(rows[0].generated_at))}</h2>
              <span className="panel-meta">{rows.length} report{rows.length > 1 ? "s" : ""}</span>
            </div>
            <div className="rep-head" aria-hidden>
              <span>Server</span><span>Status</span><span>Issues</span><span>Time</span><span />
            </div>
            {rows.map((r) => (
              <Link key={r.id} href={`/reports/${encodeURIComponent(r.id)}`} className="rep-row" aria-label={`${r.hostname}, ${r.status}, ${cairoTime(r.generated_at)}`}>
                <span className="rep-server">
                  <span className="cell-strong ellipsis" dir="ltr">{r.hostname}</span>
                  <span className="rep-sub">
                    <span className="ellipsis bidi">{r.client}</span> <span className="env">{r.env}</span>
                    {/-test\d*$|-manual|-first$/.test(r.id) ? <span className="env">test</span> : null}
                  </span>
                </span>
                <span className="rep-status"><StatusPill status={r.status} size="sm" /></span>
                <span className="rep-issues" dir="ltr">
                  {r.critical || r.warning ? (
                    <>
                      {r.critical ? <span className="sev-critical">{r.critical} critical</span> : null}
                      {r.critical && r.warning ? " · " : null}
                      {r.warning ? <span className="sev-warning">{r.warning} warning{r.warning > 1 ? "s" : ""}</span> : null}
                    </>
                  ) : (
                    <span className="subtle">No issues</span>
                  )}
                </span>
                <span className="rep-time mono" dir="ltr">{cairoTime(r.generated_at)}</span>
                <span className="rep-go" aria-hidden><ChevronRight size={16} strokeWidth={1.75} className="px-flip-rtl" /></span>
              </Link>
            ))}
          </section>
        ))
      )}

      {more && n < MAX ? (
        <div className="more-row">
          <Link href={href(server, n + PAGE)} scroll={false} className="px-btn px-btn--secondary">Show older reports</Link>
        </div>
      ) : more ? (
        <span className="foot-note">Showing the newest {MAX} reports. Filter by server to look further back.</span>
      ) : null}
      {sample ? <span className="foot-note">Sample data · fictional reports. Real reports appear here once the collectors send them.</span> : null}
    </div>
  );
}
