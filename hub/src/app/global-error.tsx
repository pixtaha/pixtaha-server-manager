"use client";

/**
 * Last resort: the root layout itself failed, so no stylesheet or font is guaranteed.
 * Inline styles only, colors from the dark theme tokens.
 */
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en" dir="ltr">
      <body style={{ margin: 0, minHeight: "100dvh", display: "grid", placeItems: "center", background: "#14110E", color: "#F3ECE4", fontFamily: "system-ui, sans-serif", padding: 24 }}>
        <div style={{ maxWidth: 420, textAlign: "center" }}>
          <h1 style={{ fontSize: 22, fontWeight: 600, margin: "0 0 8px" }}>The hub could not start</h1>
          <p style={{ margin: "0 0 20px", lineHeight: 1.5, opacity: 0.8 }}>Something failed before the page could render. Your servers are not affected. Reload, and if it keeps failing check the latest Vercel deployment.</p>
          <button type="button" onClick={() => reset()} style={{ height: 44, paddingInline: 20, borderRadius: 999, border: 0, background: "#E07A56", color: "#1A1411", fontSize: 15, fontWeight: 600, cursor: "pointer" }}>
            Reload
          </button>
        </div>
      </body>
    </html>
  );
}
