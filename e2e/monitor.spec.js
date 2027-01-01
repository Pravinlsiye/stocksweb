import { test, expect } from "./fixtures.js";
import { connectWorkspace, openWorkspace, runMode } from "./support/app.js";
import { monitorReport } from "./support/api.js";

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

  await page.getByRole("button", { name: "Stop tracking" }).click();
  await expect(page.getByRole("button", { name: /Track Long/ })).toBeVisible();
  expect(api.monitorRequests.at(-1).position).toBeNull();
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
    await page.getByRole("tab", { name: "Monitor", exact: true }).click();
    await page.getByRole("button", { name: "Start monitor" }).click();
    await expect(page.getByRole("button", { name: "Updating..." })).toBeVisible();

    await page.getByRole("tab", { name: "Next session", exact: true }).click();
    await expect(page.getByRole("button", { name: "Run analysis" })).toBeEnabled();
  } finally {
    releaseMonitor();
    api.monitorGate = null;
  }
  await page.getByRole("tab", { name: "Monitor", exact: true }).click();
  await expect(page.getByText("NIFTY 50 Live Monitor")).toBeVisible();
  expect(api.monitorRequests).toHaveLength(2);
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

test("Given a live monitor, When cadence is paused, Then the pause survives a return", async ({ page, api }) => {
  await page.clock.install();
  await openMonitor(page);
  await page.getByLabel("Refresh cadence").selectOption("0");
  await page.getByRole("tab", { name: "Next session" }).click();
  await page.getByRole("tab", { name: "Monitor", exact: true }).click();
  await expect(page.getByText("Auto-refresh paused")).toBeVisible();
  await page.clock.fastForward(60000);
  expect(api.monitorRequests).toHaveLength(1);
  await page.getByRole("button", { name: "Refresh monitor" }).click();
  await expect.poll(() => api.monitorRequests.length).toBe(2);
  await expect(page.getByText("Auto-refresh paused")).toBeVisible();
});

test("Given a cached monitor, When the user returns to Live monitor, Then refresh resumes", async ({ page, api }) => {
  await openMonitor(page);
  const requestCount = api.monitorRequests.length;

  await page.getByRole("tab", { name: "Intraday", exact: true }).click();
  await page.getByRole("tab", { name: "Monitor", exact: true }).click();

  await expect.poll(() => api.monitorRequests.length).toBeGreaterThan(requestCount);
  await expect(page.getByText("Live feed (2s lag)")).toBeVisible();
});

test("Given a live monitor, When refresh fails then succeeds, Then stale data can recover", async ({ page, api }) => {
  await openMonitor(page);
  api.monitorStatus = 503;

  await page.getByRole("button", { name: "Refresh monitor" }).click();
  await expect(page.getByRole("alert")).toContainText("Live refresh failed.");
  await expect(page.getByRole("alert")).toContainText("Last successful snapshot:");
  await expect(page.getByText("RELIANCE Live Monitor")).toBeVisible();
  await expect(page).toHaveTitle(/STALE FEED/);

  api.monitorStatus = 200;
  await page.getByRole("button", { name: "Retry now" }).click();
  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(page.getByText("Live feed (2s lag)")).toBeVisible();
});

test("first failure offers retry instead of idle; a closed snapshot stays paused", async ({ page, api }) => {
  await page.clock.install();
  api.monitorStatus = 503;
  await runMode(page, "monitor", "Start monitor");
  await expect(page.getByRole("alert")).toContainText("Monitor unavailable.");
  await expect(page.getByText("Live monitor is idle")).toHaveCount(0);
  api.monitorStatus = 200;
  api.monitorReport = (body) => ({ ...monitorReport(body), market_open: false, feed_status: "MARKET_CLOSED" });
  await page.getByRole("button", { name: "Retry now" }).click();
  await expect(page.getByText("NSE closed. Refresh paused.")).toBeVisible();
  await page.clock.fastForward(60000);
  expect(api.monitorRequests).toHaveLength(2);
});

test("polls preserve price edits and the original stop and timestamp; reversing starts a new position", async ({ page, api }) => {
  await page.clock.install();
  await openMonitor(page);
  await page.getByRole("button", { name: /Track Long/ }).click();
  await page.getByRole("button", { name: "Edit position" }).click();
  const first = api.monitorRequests.at(-1).position;
  expect(first.initial_sl).toBe(1488);
  const entry = page.getByLabel("Entry (₹)");
  await entry.fill("1501.47");
  await page.getByLabel("Qty").fill("33");
  await page.clock.fastForward(10000);
  await expect.poll(() => api.monitorRequests.length).toBe(3);
  await expect(page.getByRole("button", { name: "Refresh monitor" })).toBeEnabled();
  await expect(entry).toHaveValue("1501.47");
  await expect(page.getByLabel("Qty")).toHaveValue("33");
  await page.getByRole("button", { name: "Update", exact: true }).click();
  await expect(page.getByText("LONG 33 qty", { exact: false })).toBeVisible();
  expect(api.monitorRequests.at(-1).position).toMatchObject({ entry_price: 1501.47, tracked_at: first.tracked_at, initial_sl: 1488 });
  await page.getByRole("button", { name: "Edit position" }).click();
  await page.getByLabel("Side", { exact: true }).selectOption("SHORT");
  await entry.fill("1256.47");
  await page.getByRole("button", { name: "Update", exact: true }).click();
  await expect(page.getByText("SHORT 33 qty", { exact: false })).toBeVisible();
  expect(api.monitorRequests.at(-1).position).toMatchObject({ entry_price: 1256.47, initial_sl: null });
  expect(api.monitorRequests.at(-1).position.tracked_at).not.toBe(first.tracked_at);
});

test("draft symbols, news and chart focus survive polls; alerts follow only the active feed", async ({ page, api }) => {
  await page.clock.install();
  await openMonitor(page);
  await expect(page.getByRole("link", { name: "RELIANCE plant walkthrough" })).toBeVisible();
  const field = page.getByLabel("Symbol", { exact: true });
  await field.fill("TC");
  const chart = page.getByRole("img", { name: /price tape/ });
  await chart.focus();
  await page.keyboard.press("ArrowLeft");
  await expect(page.getByText("10:14 IST", { exact: true })).toBeVisible();
  api.monitorReport = (body) => {
    const report = monitorReport(body);
    report.entry_radar.action = "ENTER LONG";
    report.tape[14].close = 1507.25;
    return report;
  };
  await page.clock.fastForward(10000);
  await expect(page.getByText("Close: 1,507.25")).toBeVisible();
  await expect(chart).toBeFocused();
  await expect(field).toHaveValue("TC");
  await expect(page).toHaveTitle(/ENTER LONG.*RELIANCE/);
  expect(api.monitorRequests.map((body) => body.symbol)).toEqual(["RELIANCE", "RELIANCE"]);
  await page.getByRole("button", { name: "Settings" }).click();
  await page.getByLabel("Stocks API key").fill("draft");
  await page.getByRole("button", { name: "Close settings" }).click();
  await page.clock.fastForward(10000);
  await expect.poll(() => api.monitorRequests.length).toBe(3);
  expect(api.newsRequests).toEqual(["RELIANCE"]);
  await page.getByRole("tab", { name: "Intraday" }).click();
  await expect(page).toHaveTitle("StocksWeb");
});

test("a hidden tab cancels the in-flight refresh and resumes once without overlapping", async ({ page, api }) => {
  await page.clock.install();
  await openMonitor(page);
  const gate = Promise.withResolvers();
  api.monitorGate = gate.promise;
  const setHidden = (hidden) => page.evaluate((value) => {
    Object.defineProperty(document, "hidden", { configurable: true, value });
    document.dispatchEvent(new Event("visibilitychange"));
  }, hidden);
  try {
    await page.clock.fastForward(10000);
    await expect.poll(() => api.monitorRequests.length).toBe(2);
    await page.clock.fastForward(30000);
    await setHidden(true);
    await expect(page.getByText("Paused while this tab is in the background.")).toBeVisible();
    await page.clock.fastForward(30000);
    expect(api.monitorRequests).toHaveLength(2);
  } finally {
    gate.resolve();
    api.monitorGate = null;
  }
  await setHidden(false);
  await expect.poll(() => api.monitorRequests.length).toBe(3);
  await expect(page.getByRole("button", { name: "Refresh monitor" })).toBeEnabled();
  await expect(page.getByRole("alert")).toHaveCount(0);
  await page.getByRole("button", { name: "Settings" }).click();
  await page.getByRole("button", { name: "Disconnect" }).click();
  await page.clock.fastForward(60000);
  expect(api.monitorRequests).toHaveLength(3);
  await expect(page).toHaveTitle("StocksWeb");
});
