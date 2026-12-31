import { test, expect } from "./fixtures.js";
import { connectWorkspace, openWorkspace, runMode } from "./support/app.js";

test.beforeEach(async ({ page }) => {
  await openWorkspace(page);
  await connectWorkspace(page);
});

async function openMonitor(page, symbol = "RELIANCE") {
  await runMode(page, "monitor", "Start monitor", symbol);
  await expect(page.getByText(`${symbol} Live Monitor`)).toBeVisible();
}

test("Given a live monitor, When a long position is tracked, Then exit guidance and P&L appear", async ({ page, api }) => {
  await openMonitor(page);

  await page.getByRole("button", { name: /Track Long/ }).click();

  await expect(page.getByText("Position Exit Call")).toBeVisible();
  await expect(page.getByText(/LONG 100 qty/)).toBeVisible();
  await expect(page.getByText("Live Net P&L", { exact: false })).toBeVisible();
  expect(api.monitorRequests.at(-1).position.side).toBe("LONG");

  await page.getByRole("button", { name: "Close trade" }).click();
  await expect(page.getByText("Mark a live or paper entry to get real-time trailing stop ratchets")).toBeVisible();
});

test("Given a live monitor, When a custom position is set, Then the requested quantity is shown", async ({ page, api }) => {
  await openMonitor(page);
  await page.getByLabel("Entry (₹)").fill("1510");
  await page.getByLabel("Qty").fill("25");
  await page.getByRole("button", { name: "Set", exact: true }).click();

  await expect(page.getByText(/LONG 25 qty/)).toBeVisible();
  expect(api.monitorRequests.at(-1).position.quantity).toBe(25);
});

test("Given a pending monitor request, When another mode is selected, Then analysis remains enabled", async ({ page, api }) => {
  let releaseMonitor;
  api.monitorGate = new Promise((resolve) => {
    releaseMonitor = resolve;
  });
  try {
    await page.getByRole("tab", { name: "Live monitor", exact: true }).click();
    await page.getByRole("button", { name: "Start monitor" }).click();
    await expect(page.getByRole("button", { name: "Updating..." })).toBeVisible();

    await page.getByRole("tab", { name: "Next session", exact: true }).click();
    await expect(page.getByRole("button", { name: "Run analysis" })).toBeEnabled();
  } finally {
    releaseMonitor();
    api.monitorGate = null;
  }
});

test("Given a tracked position, When the workspace reloads, Then monitor restores it", async ({ page, api }) => {
  await openMonitor(page);
  await page.getByRole("button", { name: /Track Short/ }).click();
  await expect(page.getByText("Position Exit Call")).toBeVisible();

  await page.reload();
  await runMode(page, "monitor", "Start monitor", "RELIANCE");

  await expect(page.getByText("Position Exit Call")).toBeVisible();
  expect(api.monitorRequests.at(-1).position.side).toBe("SHORT");
});

test("Given a live monitor, When cadence is paused, Then the paused state is visible", async ({ page }) => {
  await openMonitor(page);
  await page.getByLabel("Refresh cadence").selectOption("0");

  await expect(page.getByText("Auto-refresh paused")).toBeVisible();
});

test("Given a cached monitor, When the user returns to Live monitor, Then refresh resumes", async ({ page, api }) => {
  await openMonitor(page);
  const requestCount = api.monitorRequests.length;

  await page.getByRole("tab", { name: "Intraday", exact: true }).click();
  await page.getByRole("tab", { name: "Live monitor", exact: true }).click();

  await expect.poll(() => api.monitorRequests.length).toBeGreaterThan(requestCount);
  await expect(page.getByText("Live feed (2s lag)")).toBeVisible();
});

test("Given a live monitor, When refresh fails then succeeds, Then stale data can recover", async ({ page, api }) => {
  await openMonitor(page);
  api.monitorStatus = 503;

  await page.getByRole("button", { name: "Refresh monitor" }).click();
  await expect(page.getByRole("alert")).toContainText("Live refresh failed.");

  api.monitorStatus = 200;
  await page.getByRole("button", { name: "Retry now" }).click();
  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(page.getByText("Live feed (2s lag)")).toBeVisible();
});
