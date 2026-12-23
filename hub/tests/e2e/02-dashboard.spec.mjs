// Journeys 2, 3 and 5 on the live hub (local stand-in database, fictional fleet), signed in.
import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { AUTH, dev, LIVE, noSidewaysScroll, smallTargets } from "./helpers.mjs";

test.use({ storageState: AUTH });
test.describe.configure({ mode: "serial" });

const LONG = "a-very-long-server-name-that-keeps-going-and-going-for-sixty-ch";

test("morning check: fleet, worst server first, open it, accept a risk with a note, undo", async ({ page }) => {
  await page.goto(LIVE + "/");
  await expect(page.getByRole("heading", { name: "Fleet" })).toBeVisible();
  const rows = page.locator("a.row--body:visible, .cards a.card:visible");
  // 13 seeded servers (the other viewport run may have added one through "Add server")
  await expect.poll(() => rows.count()).toBeGreaterThanOrEqual(13);
  // most severe first
  await expect(rows.first()).toContainText(/Critical/);

  // search narrows the list and survives a live refresh tick
  await page.getByPlaceholder("Search servers, clients, workloads").fill("nilehub");
  await expect(rows).toHaveCount(1);
  await page.waitForTimeout(5500);
  await expect(page.getByPlaceholder("Search servers, clients, workloads")).toHaveValue("nilehub");
  await expect(rows).toHaveCount(1);

  await rows.first().click();
  await expect(page).toHaveURL(/\/servers\/nilehub-api$/);
  await expect(page.getByRole("heading", { name: "nilehub-api" })).toBeVisible();
  await expect(page.getByText("Needs attention")).toBeVisible();

  // Accept the first open item with a reason; the note is required and kept if saving fails
  const first = page.locator(".attn-item").first();
  const title = await first.locator(".attn-title").innerText();
  await first.getByRole("button", { name: "Accept", exact: true }).click();
  const note = page.getByLabel("Reason for accepting");
  await note.fill("Known: scheduled fix on Sunday");
  await dev("down", { down: true });
  await page.getByRole("button", { name: "Accept risk" }).click();
  await expect(page.getByRole("alert").filter({ hasText: /Not saved/ })).toBeVisible();
  await expect(note).toHaveValue("Known: scheduled fix on Sunday");
  await dev("down", { down: false });
  await page.getByRole("button", { name: "Accept risk" }).click();
  await expect(page.getByRole("button", { name: "Undo accept" }).first()).toBeVisible();
  const rowsDb = await dev("sql", { sql: "select accepted_note from server_manager.issues where hostname = 'nilehub-api' and accepted_at is not null" });
  expect(rowsDb.map((r) => r.accepted_note)).toContain("Known: scheduled fix on Sunday");

  await page.getByRole("button", { name: "Undo accept" }).first().click();
  await expect.poll(async () => (await dev("sql", { sql: "select count(*)::int as n from server_manager.issues where hostname = 'nilehub-api' and accepted_at is not null" }))[0].n).toBe(0);
  expect(title.length).toBeGreaterThan(3);
});

test("one page view costs a fixed number of database calls (no N+1)", async ({ page }) => {
  for (const [path, max] of [["/", 2], ["/alerts", 3], ["/reports", 3], ["/supabase", 2], ["/add", 2]]) {
    await dev("reset");
    await page.goto(LIVE + path);
    await page.waitForLoadState("networkidle");
    const { calls } = await dev("calls");
    const data = calls.filter((c) => c.fn !== "sm_auth" && !c.fn.startsWith("sm_live"));
    const perServer = data.filter((c) => c.fn === "sm_server").length;
    expect(perServer, `${path}: sm_server calls`).toBe(0);
    expect(data.filter((c) => c.fn === "sm_fleet").length, `${path}: sm_fleet calls`).toBeLessThanOrEqual(1);
    expect(data.length, `${path}: data calls ${JSON.stringify(data.map((c) => c.fn))}`).toBeLessThanOrEqual(max);
  }
});

test("alerts: acknowledge is saved and survives a reload; a failed save keeps the selection and says why", async ({ page }) => {
  await page.goto(LIVE + "/alerts");
  const openTab = page.getByRole("tab", { name: /Open/ });
  const before = Number((await openTab.innerText()).replace(/\D/g, ""));
  expect(before).toBeGreaterThan(2);

  // database down: nothing changes, the message explains it, the row stays selected
  const firstBox = page.getByRole("checkbox", { name: /^Select (?!all)/ }).first();
  await firstBox.check();
  await dev("down", { down: true });
  await page.getByRole("button", { name: "Acknowledge" }).click();
  await expect(page.getByRole("alert").filter({ hasText: /Not saved/ })).toBeVisible();
  await expect(firstBox).toBeChecked();
  await expect(openTab).toContainText(String(before));
  await dev("down", { down: false });

  // migration 0009 missing: says exactly that
  const sql0009 = readFileSync(new URL("../../../supabase/migrations/0009_ack_issues.sql", import.meta.url), "utf8");
  await dev("sql", { sql: "drop function public.sm_issue_ack(jsonb, boolean, text)" });
  await page.getByRole("button", { name: "Acknowledge" }).click();
  await expect(page.getByRole("alert").filter({ hasText: /migration 0009/ })).toBeVisible();
  await fetch(JSON.parse(readFileSync(new URL("./.state.json", import.meta.url), "utf8")).sb + "/__dev/exec", { method: "POST", body: JSON.stringify({ sql: sql0009 }) });

  // works: leaves Open, shows under Acknowledged, still there after a reload
  await page.getByRole("button", { name: "Acknowledge" }).click();
  await expect(page.getByRole("status").filter({ hasText: /acknowledged\./ })).toBeVisible();
  await expect.poll(async () => Number((await openTab.innerText()).replace(/\D/g, ""))).toBeLessThan(before);
  const after = Number((await openTab.innerText()).replace(/\D/g, ""));
  await page.reload();
  await expect(page.getByRole("tab", { name: /Open/ })).toContainText(String(after));
  await page.getByRole("tab", { name: /Acknowledged/ }).click();
  await expect(page.locator(".al-row:not(.al-row--head)").first()).toBeVisible();
  // the navigation badge follows
  if (await page.locator(".sidebar .nav-count").isVisible().catch(() => false)) {
    await expect(page.locator(".sidebar .nav-count")).toHaveText(String(after));
  }
});

test("long names and Arabic text wrap inside the page, in the right direction", async ({ page }) => {
  await page.goto(`${LIVE}/servers/${LONG}`);
  await expect(page.getByRole("heading", { name: LONG })).toBeVisible();
  expect(await noSidewaysScroll(page)).toBe(true);
  const ar = page.locator(".attn-title", { hasText: "كامبينات" });
  await expect(ar).toBeVisible();
  expect(await ar.evaluate((e) => getComputedStyle(e).unicodeBidi)).toBe("plaintext");
  // Arabic face is loaded for Arabic text only when it is on the page
  await expect.poll(() => page.evaluate(() => [...document.fonts].some((f) => f.family.includes("IBM Plex Sans Arabic") && f.status === "loaded"))).toBe(true);
  for (const path of ["/", "/alerts", "/reports"]) {
    await page.goto(LIVE + path);
    await page.waitForLoadState("networkidle");
    expect(await noSidewaysScroll(page), `${path} scrolls sideways`).toBe(true);
  }
});

test("someone else's or a missing server shows a clear not-found, not a crash", async ({ page }) => {
  // (HTTP status is 200 here: the page streams behind the loading state, so the not-found arrives in the body)
  await page.goto(`${LIVE}/servers/not-my-server`);
  await expect(page.getByRole("heading", { name: "Server not found" })).toBeVisible();
  await page.getByRole("link", { name: "Open Fleet" }).click();
  await expect(page.getByRole("heading", { name: "Fleet" })).toBeVisible();
  // hostile input is rejected by the API (called from the page, with the session cookie)
  const call = (url, init) => page.evaluate(async ([u, i]) => (await fetch(u, i)).status, [url, init]);
  expect(await call(`/api/live?host=${encodeURIComponent("../../etc/passwd")}`)).toBe(400);
  const post = (body) => ({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  expect(await call("/api/alerts", post({ items: [{ host: "a b", key: "k" }], ack: true }))).toBe(400);
  expect(await call("/api/alerts", post({ items: [], ack: true }))).toBe(400);
  expect(await call("/api/alerts", post({ items: [{ host: "core-01", key: "k" }], ack: "yes" }))).toBe(400);
  expect(await call("/api/issues", post({ host: "core-01", key: "", accept: true }))).toBe(400);
  // a request from another origin is refused even with a valid session
  const cross = await page.request.post(`${LIVE}/api/alerts`, { data: { items: [{ host: "core-01", key: "k" }], ack: true }, headers: { Origin: "https://evil.example", Cookie: (await page.context().cookies()).map((c) => `${c.name}=${c.value}`).join("; ") } });
  expect(cross.status()).toBe(403);
});

test("database outage: a clear error with retry, and it recovers; slow database shows the skeleton at once", async ({ page }) => {
  await page.goto(LIVE + "/");
  await dev("down", { down: true });
  await page.goto(LIVE + "/reports").catch(() => {});
  // the session cannot be checked either, so this is the outage screen (inside or outside the shell)
  await expect(page.getByRole("heading", { name: /could not load|could not start/i })).toBeVisible();
  await dev("down", { down: false });
  await page.getByRole("button", { name: /try again|reload/i }).click();
  await expect(page.getByRole("heading", { name: "Daily reports" })).toBeVisible();

  // slow database: tapping a link answers within 100 ms with the loading state
  await page.goto(LIVE + "/");
  await page.waitForLoadState("networkidle");
  await dev("delay", { ms: 1500 });
  const link = await visibleNav(page, "Daily reports");
  // measured inside the page: from the tap to the first frame that shows the loading state
  await page.evaluate(() => {
    window.__tap = null;
    window.__fb = null;
    addEventListener("pointerdown", () => (window.__tap ??= performance.now()), { capture: true, once: true });
    addEventListener("click", () => (window.__tap ??= performance.now()), { capture: true, once: true });
    new MutationObserver(() => {
      if (window.__fb == null && window.__tap != null && document.querySelector("main [aria-busy=true]")) {
        requestAnimationFrame(() => (window.__fb ??= performance.now()));
      }
    }).observe(document.body, { childList: true, subtree: true, attributes: true });
  });
  await link.click();
  await expect(page.locator("main [aria-busy=true]")).toBeVisible({ timeout: 1000 });
  const feedback = await page.evaluate(() => Math.round(window.__fb - window.__tap));
  await dev("delay", { ms: 0 });
  await expect(page.getByRole("heading", { name: "Daily reports" })).toBeVisible();
  console.log(`tap-to-feedback (${test.info().project.name}): ${feedback} ms`);
  expect(feedback).toBeLessThan(100);
});

async function visibleNav(page, name) {
  const side = page.locator(".sidebar").getByRole("link", { name });
  if (await side.isVisible()) return side;
  await page.getByRole("button", { name: "Menu" }).click();
  return page.getByRole("dialog").getByRole("link", { name });
}

test("touch: every control is at least 44 px tall on the phone", async ({ page }, info) => {
  test.skip(info.project.name !== "phone-390", "touch sizes are checked on the phone viewport");
  for (const path of ["/", "/alerts", "/reports", "/supabase", "/add", "/servers/core-01"]) {
    await page.goto(LIVE + path);
    await page.waitForLoadState("networkidle");
    expect(await smallTargets(page), `${path}`).toEqual([]);
  }
});
