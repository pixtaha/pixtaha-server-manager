// The sample hub (no database): every screen renders with the fictional fleet, nothing scrolls
// sideways, the reports list filters and pages, and sign-in screens show their states.
import { expect, test } from "@playwright/test";
import { noSidewaysScroll, SAMPLE, smallTargets } from "./helpers.mjs";

const PAGES = ["/", "/?state=empty", "/alerts", "/supabase", "/add", "/add?step=success", "/reports", "/servers/core-01", "/reports/rpt_core-01_20261104", "/login", "/login?state=wrong-code", "/login?state=rate-limited", "/login/setup?step=0", "/login/setup?step=1", "/login/setup?step=2", "/login/setup?step=3"];

test("every screen renders without console errors or sideways scroll", async ({ page }, info) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(`${e.message}`));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  for (const path of PAGES) {
    const res = await page.goto(SAMPLE + path);
    expect(res.status(), path).toBe(200);
    await page.waitForLoadState("networkidle");
    await expect(page.locator("h1").first(), path).toBeVisible();
    expect(await noSidewaysScroll(page), `${path} scrolls sideways`).toBe(true);
    if (info.project.name === "phone-390") expect(await smallTargets(page), `${path} small touch targets`).toEqual([]);
  }
  expect(errors).toEqual([]);
});

test("empty fleet points to the one next step", async ({ page }) => {
  await page.goto(SAMPLE + "/?state=empty");
  await expect(page.locator(".empty-title:visible")).toHaveText("No servers yet");
  await page.locator("a:visible", { hasText: "Add your first server" }).click();
  await expect(page.getByRole("heading", { name: "Add server" })).toBeVisible();
});

test("unknown addresses get the styled not-found page", async ({ page }) => {
  for (const path of ["/nope", "/servers/nope", "/reports/nope"]) {
    await page.goto(SAMPLE + path);
    await expect(page.getByRole("heading", { name: /not found/i })).toBeVisible();
    expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).not.toBe("rgb(255, 255, 255)");
  }
});

test("reports: filter by server, open a report, come back", async ({ page }) => {
  await page.goto(SAMPLE + "/reports");
  await expect(page.locator("a.rep-row")).toHaveCount(12);
  await page.getByRole("link", { name: "core-01", exact: true }).first().click();
  await expect(page).toHaveURL(/server=core-01/);
  await expect(page.locator("a.rep-row")).toHaveCount(1);
  await page.locator("a.rep-row").first().click();
  await expect(page.getByRole("heading", { name: "core-01" })).toBeVisible();
  await page.goto(SAMPLE + "/reports?server=nobody-here");
  await expect(page.getByText("No reports from")).toBeVisible();
  await page.getByRole("link", { name: "Show all servers" }).click();
  await expect(page.locator("a.rep-row")).toHaveCount(12);
});

test("sample alerts: acknowledge works for the session and says it is not saved", async ({ page }) => {
  await page.goto(SAMPLE + "/alerts");
  await page.getByRole("checkbox", { name: /^Select (?!all)/ }).first().check();
  await page.getByRole("button", { name: "Acknowledge" }).click();
  await expect(page.getByText(/acknowledged for this session/)).toBeVisible();
});
