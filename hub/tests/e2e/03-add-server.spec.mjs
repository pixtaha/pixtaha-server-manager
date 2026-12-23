// Journey 4: add a server. Details -> the real install command -> the first report arrives.
import { expect, test } from "@playwright/test";
import { AUTH, dev, LIVE, noSidewaysScroll } from "./helpers.mjs";

test.use({ storageState: AUTH });

test("add a server: validation, the real command without any secret, the draft survives a reload, then Connected", async ({ page }, info) => {
  const name = `new-box-${info.project.name.replace(/[^a-z0-9]/g, "")}`;
  await page.goto(LIVE + "/add");
  const cmd = page.getByLabel("Install command");
  await expect(cmd).toContainText("Enter a server name and client");
  await expect(page.getByRole("button", { name: "Copy command" })).toBeDisabled();
  await expect(page.getByText("Fill in step 1 first")).toBeVisible();

  // invalid input: says what is wrong and what to do, and keeps what was typed
  const field = page.getByLabel("Server name");
  await field.fill("core-01");
  await field.blur();
  await expect(page.getByText("already in the fleet")).toBeVisible();
  await field.fill("-bad_name!");
  await field.blur();
  await expect(page.getByText("lowercase letters, digits and dashes only")).toBeVisible();
  await expect(field).toHaveValue("-bad_name!");
  await expect(page.getByRole("button", { name: "Copy command" })).toBeDisabled();

  // new client with an Arabic name and a quote: quoted safely for the shell
  await field.fill(name);
  await page.getByLabel("Client", { exact: true }).selectOption({ label: "+ New client" });
  const nc = page.getByLabel("New client name");
  await nc.fill("it's \"bad\"; rm -rf /");
  await nc.blur();
  await expect(page.getByText("Use letters, digits and spaces only")).toBeVisible();
  await expect(page.getByRole("button", { name: "Copy command" })).toBeDisabled();
  await nc.fill("شركة النماء");
  await page.getByRole("radio", { name: "demo" }).check();

  const text = await cmd.innerText();
  expect(text).toContain("/collector/install.sh -o /tmp/pixtaha-install.sh");
  expect(text).toContain(`--hostname ${name}`);
  expect(text).toContain("--client 'شركة النماء'");
  expect(text).toContain("--env demo");
  expect(text).toContain("--webhook 'https://n8n.example.test/webhook/server-daily-report'");
  expect(text).not.toContain("--live-url"); // only an https database URL goes into the command (the stand-in is http)
  expect(text).toContain("pixtaha-collector report --id-suffix first");
  expect(text).not.toMatch(/token|secret|key|password/i);
  expect(await noSidewaysScroll(page)).toBe(true);

  // what was typed survives a reload
  await page.reload();
  await expect(page.getByLabel("Server name")).toHaveValue(name);
  await expect(page.getByLabel("New client name")).toHaveValue("شركة النماء");
  await expect(page.getByRole("radio", { name: "demo" })).toBeChecked();
  await expect(page.getByText("Waiting for the first report…")).toBeVisible();

  // the server runs the command: its first report reaches the database
  await dev("ingest", {
    schema_version: "1.0",
    report: { id: `rpt_${name}_first`, type: "daily", generated_at: new Date().toISOString(), collector_version: "1.3.0" },
    server: { hostname: name, client: "شركة النماء", env: "demo", os: "Ubuntu 24.04", cpu_cores: 2, ram_total_mb: 4096, disk_total_gb: 80, public_ip: "203.0.113.50", uptime_seconds: 3600 },
    status: { overall: "healthy" },
    kpis: { cpu_avg_pct: 3, ram_used_mb: 900, disk_used_pct: 12 },
    attention: [],
    changes: [],
    blocks: {},
  });
  await expect(page.getByText("Connected")).toBeVisible({ timeout: 12_000 });
  await page.getByRole("link", { name: "Open server" }).click();
  await expect(page).toHaveURL(new RegExp(`/servers/${name}$`));
  await expect(page.getByRole("heading", { name })).toBeVisible();
});
