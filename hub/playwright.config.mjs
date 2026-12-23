import { defineConfig } from "@playwright/test";

// Browser tests of the core journeys against the production build, twice:
//   sample hub (no database)                         -> http://127.0.0.1:3211
//   live hub + local stand-in database (PGlite)      -> http://127.0.0.1:3212
// Both are started by tests/e2e/global-setup.mjs. Nothing real is contacted.
const chrome = { channel: "chrome", launchOptions: { args: ["--no-sandbox"] } };

export default defineConfig({
  testDir: "tests/e2e",
  globalSetup: "./tests/e2e/global-setup.mjs",
  globalTeardown: "./tests/e2e/global-teardown.mjs",
  workers: 1,
  fullyParallel: false,
  timeout: 45_000,
  expect: { timeout: 8_000 },
  reporter: [["list"]],
  use: { ...chrome, trace: "off", screenshot: "only-on-failure" },
  projects: [
    { name: "phone-390", use: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } },
    { name: "desktop-1440", use: { viewport: { width: 1440, height: 900 } } },
  ],
});
