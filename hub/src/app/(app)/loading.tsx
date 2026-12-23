/**
 * Shown the moment a dashboard link is tapped, until the page's data arrives: the tap is always
 * answered within a frame, also when the database is slow.
 */
export default function AppLoading() {
  return (
    <div className="stack" aria-busy="true" aria-live="polite">
      <span className="sr-only">Loading…</span>
      <div className="skel-head" aria-hidden>
        <div className="skel" style={{ height: 30, width: 180 }} />
        <div className="skel" style={{ height: 14, width: 260 }} />
      </div>
      <div className="skel-kpis" aria-hidden>
        {[0, 1, 2, 3].map((k) => (
          <div key={k} className="skel-card">
            <div className="skel" style={{ height: 12, width: "45%" }} />
            <div className="skel" style={{ height: 24, width: "60%" }} />
          </div>
        ))}
      </div>
      <div className="skel-list" aria-hidden>
        {[0, 1, 2, 3, 4].map((k) => (
          <div key={k} className="skel-row">
            <div className="skel" style={{ height: 14, width: "32%" }} />
            <div className="skel" style={{ height: 12, width: "58%" }} />
          </div>
        ))}
      </div>
    </div>
  );
}
