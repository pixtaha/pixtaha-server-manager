// Journey 1: first-time setup from the invite link, sign out, sign in with password + authenticator,
// and what a visitor without a session can reach.
import { expect, test } from "@playwright/test";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { AUTH, dev, EMAIL, LIVE, PASSWORD, totp } from "./helpers.mjs";

const SECRET_FILE = AUTH.replace(".auth.json", ".totp.txt");

async function enterCode(page, code) {
  for (let i = 0; i < 6; i++) await page.getByLabel(`Digit ${i + 1} of 6`).fill(code[i]);
}

test.describe.configure({ mode: "serial" });

test("a visitor without a session is sent to sign-in and gets no data", async ({ page, request }) => {
  for (const path of ["/", "/alerts", "/servers/core-01", "/reports", "/add", "/supabase"]) {
    await page.goto(LIVE + path);
    await expect(page).toHaveURL(/\/login$/);
  }
  expect((await request.get(`${LIVE}/api/live`)).status()).toBe(401);
  expect((await request.post(`${LIVE}/api/alerts`, { data: { items: [{ host: "core-01", key: "k" }], ack: true } })).status()).toBe(401);
  expect((await request.post(`${LIVE}/api/issues`, { data: { host: "core-01", key: "k", accept: true } })).status()).toBe(401);
});

test("first-time setup: invite link, password, authenticator, backup codes", async ({ page }) => {
  const [{ n }] = await dev("sql", { sql: "select count(*)::int as n from server_manager.hub_users" });
  test.skip(n > 0, "account already created by the other viewport run");

  await page.goto(`${LIVE}/login/setup?invite=wrong-token`);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByLabel("Repeat password").fill(PASSWORD);
  await page.getByRole("button", { name: /create|continue|set/i }).first().click();
  await expect(page.getByRole("alert").or(page.locator(".field-error, .auth-error")).first()).toBeVisible();

  await page.goto(`${LIVE}/login/setup?invite=e2e-invite-token`);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByLabel("Repeat password").fill(PASSWORD);
  await page.getByRole("button", { name: /create|continue|set/i }).first().click();

  // step 1: passkey is optional here (no authenticator hardware in the test browser)
  // "Skip for now" is offered once a passkey attempt fails or is cancelled
  await page.getByRole("button", { name: "Create passkey" }).click();
  await page.getByRole("button", { name: "Skip for now" }).click();

  // step 2: authenticator
  await page.locator(".totp-secret").waitFor();
  await page.getByRole("button", { name: /reveal|show/i }).click();
  const secret = (await page.locator(".totp-secret").innerText()).replace(/\s/g, "");
  expect(secret).toMatch(/^[A-Z2-7]{16,}$/);
  writeFileSync(SECRET_FILE, secret);
  await enterCode(page, "000000");
  await page.getByRole("button", { name: /verify|confirm|continue/i }).click();
  await expect(page.getByText(/wrong|incorrect|not match|try again/i).first()).toBeVisible();
  await enterCode(page, totp(secret));
  await page.getByRole("button", { name: /verify|confirm|continue/i }).click();

  // step 3: backup codes must be confirmed as saved before the dashboard opens
  await expect(page.getByRole("list", { name: "Backup codes" }).getByRole("listitem")).toHaveCount(10);
  const open = page.getByRole("button", { name: /open|finish|dashboard|done/i }).last();
  await expect(open).toBeDisabled();
  await page.getByRole("checkbox").check();
  await open.click();
  await expect(page.getByRole("heading", { name: "Fleet" })).toBeVisible();
});

test("sign in with password and authenticator code; wrong password says so and keeps the email", async ({ page, context }) => {
  const secret = readFileSync(SECRET_FILE, "utf8");
  await page.goto(`${LIVE}/login`);
  await page.getByRole("button", { name: "Use password instead" }).click();
  await page.getByLabel("Email").fill(EMAIL);
  await page.getByLabel("Password", { exact: true }).fill("not the password");
  await page.getByRole("button", { name: /^(sign in|continue)/i }).first().click();
  await expect(page.getByText(/not correct/i).first()).toBeVisible();
  await expect(page.getByLabel("Email")).toHaveValue(EMAIL);

  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: /^(sign in|continue)/i }).first().click();
  await page.getByLabel("Digit 1 of 6").waitFor();
  await enterCode(page, totp(secret));
  const submit = page.getByRole("button", { name: /verify|sign in|continue/i }).first();
  if (await submit.isEnabled().catch(() => false)) await submit.click().catch(() => {});
  await expect(page.getByRole("heading", { name: "Fleet" })).toBeVisible();
  await context.storageState({ path: AUTH });
  expect(existsSync(AUTH)).toBe(true);
});
