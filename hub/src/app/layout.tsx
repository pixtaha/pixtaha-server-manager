import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import type { ReactNode } from "react";
import { ServiceWorkerRegister } from "@/components/ServiceWorkerRegister";
import { themeInitScript } from "@/components/ThemeToggle";
// Arabic companion face: split by unicode-range, so it is downloaded only when Arabic text is on the page
// (client names, n8n workflow names).
import "@fontsource/ibm-plex-sans-arabic/arabic-400.css";
import "@fontsource/ibm-plex-sans-arabic/arabic-500.css";
import "@fontsource/ibm-plex-sans-arabic/arabic-600.css";
import "@/styles/tokens.css";
import "@/styles/app.css";

/**
 * IBM Plex Sans, self-hosted from @fontsource (no request to Google, at build time or run time).
 * Loaded through next/font for its metric-matched fallback face: when the real font swaps in, lines
 * keep their width and nothing shifts. Not preloaded on purpose: measured on a throttled phone
 * profile (slow 4G, 4x slower CPU), preloading five font files pushed first paint from 1.5 s to
 * 1.75 s on the dashboard and from 1.45 s to 2.3 s on sign-in, for no gain in LCP.
 */
const plex = localFont({
  src: [
    { path: "../../node_modules/@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "../../node_modules/@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-500-normal.woff2", weight: "500", style: "normal" },
    { path: "../../node_modules/@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-600-normal.woff2", weight: "600", style: "normal" },
  ],
  display: "swap",
  preload: false,
  variable: "--font-plex",
  adjustFontFallback: "Arial",
});

/** IBM Plex Mono (numbers, hostnames, commands): same reason, it is on the first screen of Fleet and Server. */
const plexMono = localFont({
  src: [
    { path: "../../node_modules/@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "../../node_modules/@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff2", weight: "500", style: "normal" },
  ],
  display: "swap",
  preload: false,
  variable: "--font-plex-mono",
  adjustFontFallback: false,
  fallback: ["ui-monospace", "monospace"],
});

export const metadata: Metadata = {
  title: { default: "Server Manager · Pixtaha Management", template: "%s · Pixtaha Management" },
  description: "Fleet health for every server, container and service.",
  robots: { index: false, follow: false },
  applicationName: "Pixtaha Management",
  appleWebApp: { capable: true, title: "Pixtaha", statusBarStyle: "black-translucent" },
  icons: {
    icon: [
      { url: "/icons/favicon-32.png", sizes: "32x32", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  // "cover" lets the standalone iOS app draw under the status bar; env(safe-area-inset-*) padding keeps content clear of it.
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#14110E" },
    { media: "(prefers-color-scheme: light)", color: "#FAF6F1" },
  ],
};

/** Root: document, fonts, tokens and theme only. The app shell lives in (app)/layout.tsx, the sign-in shell in (auth). */
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" dir="ltr" data-theme="dark" className={`${plex.variable} ${plexMono.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body>
        {children}
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
