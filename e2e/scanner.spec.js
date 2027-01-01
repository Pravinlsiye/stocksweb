import { test, expect } from "./fixtures.js";
import { connectWorkspace, openWatchlist, openWorkspace, runMode } from "./support/app.js";

test.beforeEach(async ({ page, api }) => {
  api.scannerPreferencesStatus = 200;
  await openWorkspace(page);
  await connectWorkspace(page);
});

async function openScanner(page) {
  await runMode(page, "scanner", "Scan now");
  await expect(
    page.getByRole("heading", { name: "Market movers", exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("table", { name: "Market movers" })).toBeVisible();
}

test("Given live scanner results, When Market movers opens, Then rows and pagination are shown", async ({ page }) => {
  await openScanner(page);

  await expect(page.getByRole("table", { name: "Market movers" }).getByRole("row", { name: /RELIANCE/ })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Market movers pagination" })).toContainText("1-10 of 25");
});

test("Given cached scanner results, When the user returns to Market movers, Then scanning resumes", async ({ page, api }) => {
  await openScanner(page);
  const requestCount = api.scannerRequests.length;

  await page.getByRole("tab", { name: "Intraday", exact: true }).click();
  await page.getByRole("tab", { name: "Movers", exact: true }).click();

  await expect.poll(() => api.scannerRequests.length).toBeGreaterThan(requestCount);
  await expect(page.getByText("NSE Live", { exact: true })).toBeVisible();
});

test("Given a pending scan, When Intraday is selected, Then the analysis action is re-enabled", async ({ page, api }) => {
  let releaseScanner;
  api.scannerGate = new Promise((resolve) => {
    releaseScanner = resolve;
  });
  try {
    await page.getByRole("tab", { name: "Movers", exact: true }).click();
    await expect(page.getByRole("button", { name: "Scanning..." })).toBeVisible();

    await page.getByRole("tab", { name: "Intraday", exact: true }).click();
    await expect(page.getByRole("button", { name: "Run analysis" })).toBeEnabled();
  } finally {
    releaseScanner();
    api.scannerGate = null;
  }
});

test("Given scanner filters, When Min price is applied, Then the API receives the filter", async ({ page, api }) => {
  await openScanner(page);
  const requestCount = api.scannerRequests.length;

  await page.getByRole("button", { name: "Filters", exact: true }).click();
  await page.getByLabel("Min price (Rs)").fill("500");
  await page.getByRole("button", { name: "Up", exact: true }).click();
  await expect(page.getByLabel("Min price (Rs)")).toHaveValue("500");
  await expect.poll(() => api.scannerRequests.at(-1)?.direction).toBe("up");
  expect(api.scannerRequests.at(-1).min_price).toBe(100);
  await page.getByRole("button", { name: "Apply", exact: true }).click();
  await expect.poll(() => api.scannerRequests.length).toBe(requestCount + 2);
  expect(api.scannerRequests.at(-1)).toMatchObject({ min_price: 500, direction: "up" });
});

test("Given live scanner results, When category and sort change, Then the results update in place", async ({ page, api }) => {
  await openScanner(page);
  const requestCount = api.scannerRequests.length;

  await page.getByRole("button", { name: "Gainers", exact: true }).click();
  await expect.poll(() => api.scannerRequests.at(-1)?.category).toBe("gainers");
  expect(api.scannerRequests.length).toBeGreaterThan(requestCount);

  const stockSort = page.getByRole("button", { name: /^Stock/ });
  await stockSort.click();
  await expect(page.getByRole("columnheader", { name: /^Stock/ })).toHaveAttribute("aria-sort", "ascending");
  await expect(page.getByRole("table", { name: "Market movers" }).getByRole("row").nth(1)).toContainText("ADANIENT");
});

test("Given 25 scanner results, When Next is clicked, Then the second page is shown", async ({ page }) => {
  await openScanner(page);
  const pagination = page.getByRole("navigation", { name: "Market movers pagination" });

  await pagination.getByRole("button", { name: "Next" }).click();

  await expect(pagination).toContainText("11-20 of 25");
  await expect(page.getByRole("row", { name: /AXISBANK/ })).toBeVisible();
});

test("Given server-backed scanner preferences, When a view is saved, Then it can be selected and deleted", async ({ page, api }) => {
  await page.clock.install();
  await openScanner(page);
  await page.getByRole("button", { name: "Filters", exact: true }).click();
  await page.getByLabel("Min price (Rs)").fill("500");
  await page.getByRole("button", { name: "Apply", exact: true }).click();

  page.once("dialog", (dialog) => dialog.accept("Momentum list"));
  await page.getByRole("button", { name: "Save view" }).click();
  await expect(page.getByText('Saved view "Momentum list".')).toBeVisible();

  const views = page.getByLabel("Saved filter view");
  await expect(views.locator("option", { hasText: "Momentum list" })).toHaveCount(1);
  await page.getByRole("button", { name: "Gainers" }).click();
  await page.clock.fastForward(1000);
  await expect.poll(() => api.preferenceWrites.at(-1)?.active_view_id).toBe("");
  await views.selectOption({ label: "Momentum list" });
  await expect.poll(() => api.scannerRequests.at(-1)?.category).toBe("burst_1m");

  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Delete view" }).click();
  await expect(views.locator("option", { hasText: "Momentum list" })).toHaveCount(0);
});

test("Given a mover outside the watchlist, When Save CSV is clicked, Then it is added to the watchlist", async ({ page }) => {
  await openScanner(page);
  const row = page.getByRole("row", { name: /INFY/ });

  await row.getByRole("button", { name: "+ CSV" }).click();
  await expect(row.getByRole("button", { name: "+ CSV" })).toHaveCount(0);
  const watchlist = await openWatchlist(page);
  await expect(watchlist.getByRole("button", { name: /^INFY/ })).toBeVisible();
});

test("Given a scanner candidate, When Monitor 1m is clicked, Then live monitor opens for that symbol", async ({ page }) => {
  await openScanner(page);
  const row = page.getByRole("table", { name: "Market movers" }).getByRole("row", { name: /RELIANCE/ });

  await row.getByRole("button", { name: "Monitor 1m" }).click();

  await expect(page.getByText("RELIANCE Live Monitor")).toBeVisible();
  await expect(page.getByRole("complementary", { name: "Stock news" })).toBeVisible();
});

test("Given scanner results, When refresh fails, Then the stale data and retry action are visible", async ({ page, api }) => {
  await openScanner(page);
  api.scannerStatus = 503;

  await page.getByRole("button", { name: "Scan now" }).click();

  await expect(page.getByRole("alert")).toContainText("Scanner refresh failed");
  await expect(page.getByRole("alert")).toContainText("Last successful snapshot:");
  await expect(page.getByRole("table", { name: "Market movers" })).toBeVisible();
  api.scannerStatus = 200;
  await page.getByRole("button", { name: "Retry scan" }).click();
  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(page.getByText("NSE Live")).toBeVisible();
});

test("a first scan failure can retry into empty results and reset filters", async ({ page, api }) => {
  api.scannerStatus = 503;
  await page.getByRole("tab", { name: "Movers" }).click();
  await expect(page.getByRole("alert")).toContainText("Scanner unavailable.");
  await expect(page.getByRole("alert")).toContainText("No snapshot available");
  api.scannerStatus = 200;
  const full = api.scannerData;
  api.scannerData = { ...full, items: [], top_picks: [] };
  await page.getByRole("button", { name: "Retry scan" }).click();
  await expect(page.getByText("No stocks matched your current filters")).toBeVisible();
  api.scannerData = full;
  await page.getByRole("button", { name: "Reset filters" }).click();
  await expect(page.getByText("NSE Live")).toBeVisible();
  await expect(page.getByRole("table", { name: "Market movers" })).toBeVisible();
});

test("unlisted handoff preserves paused sort and page, then polling clamps a shorter result", async ({ page, api }) => {
  await page.clock.install();
  await openScanner(page);
  const interval = page.getByLabel("Auto-scan interval");
  await interval.selectOption("0");
  await page.getByRole("button", { name: /^Stock/ }).click();
  await page.getByLabel("Rows", { exact: true }).selectOption("15");
  await page.getByRole("button", { name: "Next", exact: true }).click();
  const table = page.getByRole("table", { name: "Market movers" });
  const pagination = page.getByRole("navigation", { name: "Market movers pagination" });
  await expect(pagination).toContainText("16-25 of 25");
  const row = table.getByRole("row", { name: /WIPRO/ });
  await row.getByRole("button", { name: "Monitor 1m" }).click();
  await expect(page.getByText("WIPRO Live Monitor")).toBeVisible();
  expect(api.monitorRequests.at(-1)).toMatchObject({ symbol: "WIPRO", allow_unlisted: true });
  await page.getByRole("tab", { name: "Movers" }).click();
  await expect(page.getByText("Auto-scan paused")).toBeVisible();
  await page.clock.fastForward(60000);
  expect(api.scannerRequests).toHaveLength(1);
  await expect(pagination).toContainText("16-25 of 25");
  await expect(table.getByRole("columnheader", { name: /^Stock/ })).toHaveAttribute("aria-sort", "ascending");
  await expect(row).toBeVisible();
  api.scannerData.items = api.scannerData.items.slice(0, 3);
  await interval.selectOption("10");
  await expect(pagination).toContainText("1-3 of 3");
});

test("polling keeps focus on the same ticker and stops at market close", async ({ page, api }) => {
  await page.clock.install();
  await openScanner(page);
  const table = page.getByRole("table", { name: "Market movers" });
  const ticker = table.getByRole("button", { name: "RELIANCE", exact: true });
  await ticker.focus();
  api.scannerData.market_open = false;
  api.scannerData.items[0].ltp = 1550;
  await page.clock.fastForward(15000);
  await expect(table.getByText("1,550.00", { exact: true })).toBeVisible();
  await expect(ticker).toBeFocused();
  await expect(page.getByText("Market closed", { exact: true })).toBeVisible();
  await page.getByRole("tab", { name: "Intraday" }).click();
  await page.getByRole("tab", { name: "Movers" }).click();
  await page.clock.fastForward(60000);
  expect(api.scannerRequests).toHaveLength(2);
});
