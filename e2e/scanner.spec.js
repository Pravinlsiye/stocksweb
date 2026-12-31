import { test, expect } from "./fixtures.js";
import { connectWorkspace, openWorkspace, runMode } from "./support/app.js";

test.beforeEach(async ({ page, api }) => {
  api.scannerPreferencesStatus = 200;
  await openWorkspace(page);
  await connectWorkspace(page);
});

async function openScanner(page) {
  await runMode(page, "scanner", "Scan now");
  await expect(
    page.getByRole("heading", { name: "NSE market movers & intraday calls", exact: true }),
  ).toBeVisible();
}

test("Given live scanner results, When Market movers opens, Then rows and pagination are shown", async ({ page }) => {
  await openScanner(page);

  await expect(page.getByRole("row", { name: /RELIANCE/ })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Market movers pagination" })).toContainText("1-10 of 25");
});

test("Given cached scanner results, When the user returns to Market movers, Then scanning resumes", async ({ page, api }) => {
  await openScanner(page);
  const requestCount = api.scannerRequests.length;

  await page.getByRole("tab", { name: "Intraday", exact: true }).click();
  await page.getByRole("tab", { name: "Market movers", exact: true }).click();

  await expect.poll(() => api.scannerRequests.length).toBeGreaterThan(requestCount);
  await expect(page.getByText("NSE Live", { exact: true })).toBeVisible();
});

test("Given a pending scan, When Intraday is selected, Then the analysis action is re-enabled", async ({ page, api }) => {
  let releaseScanner;
  api.scannerGate = new Promise((resolve) => {
    releaseScanner = resolve;
  });
  try {
    await page.getByRole("tab", { name: "Market movers", exact: true }).click();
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

  await page.getByLabel("Min price (Rs)").fill("500");
  await page.getByRole("button", { name: "Apply", exact: true }).click();
  await expect.poll(() => api.scannerRequests.length).toBeGreaterThan(requestCount);

  expect(api.scannerRequests.at(-1).min_price).toBe(500);
});

test("Given live scanner results, When category and sort change, Then the results update in place", async ({ page, api }) => {
  await openScanner(page);
  const requestCount = api.scannerRequests.length;

  await page.getByRole("tab", { name: "Gainers", exact: true }).click();
  await expect.poll(() => api.scannerRequests.at(-1)?.category).toBe("gainers");
  expect(api.scannerRequests.length).toBeGreaterThan(requestCount);

  const stockSort = page.getByRole("button", { name: /^Stock/ });
  await stockSort.click();
  await expect(page.getByRole("columnheader", { name: /^Stock/ })).toHaveAttribute("aria-sort", "ascending");
  await expect(page.getByRole("row").nth(1)).toContainText("ADANIENT");
});

test("Given 25 scanner results, When Next is clicked, Then the second page is shown", async ({ page }) => {
  await openScanner(page);
  const pagination = page.getByRole("navigation", { name: "Market movers pagination" });

  await pagination.getByRole("button", { name: "Next" }).click();

  await expect(pagination).toContainText("11-20 of 25");
  await expect(page.getByRole("row", { name: /AXISBANK/ })).toBeVisible();
});

test("Given server-backed scanner preferences, When a view is saved, Then it can be selected and deleted", async ({ page }) => {
  await openScanner(page);
  await page.getByLabel("Min price (Rs)").fill("500");
  await page.getByRole("button", { name: "Apply", exact: true }).click();

  page.once("dialog", (dialog) => dialog.accept("Momentum list"));
  await page.getByRole("button", { name: "Save view" }).click();
  await expect(page.getByText('Saved view "Momentum list".')).toBeVisible();

  const views = page.getByLabel("Saved filter view");
  await expect(views.locator("option", { hasText: "Momentum list" })).toHaveCount(1);
  await views.selectOption({ label: "Momentum list" });

  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Delete view" }).click();
  await expect(views.locator("option", { hasText: "Momentum list" })).toHaveCount(0);
});

test("Given a mover outside the watchlist, When Save CSV is clicked, Then it is added to the watchlist", async ({ page }) => {
  await openScanner(page);
  const row = page.getByRole("row", { name: /INFY/ });

  await row.getByRole("button", { name: "+ CSV" }).click();

  await expect(
    page.getByRole("complementary", { name: "Watchlist" }).getByRole("button", { name: /^INFY/ }),
  ).toBeVisible();
});

test("Given a scanner candidate, When Monitor 1m is clicked, Then live monitor opens for that symbol", async ({ page }) => {
  await openScanner(page);
  const row = page.getByRole("row", { name: /RELIANCE/ });

  await row.getByRole("button", { name: "Monitor 1m" }).click();

  await expect(page.getByText("RELIANCE Live Monitor")).toBeVisible();
  await expect(page.getByRole("complementary", { name: "Stock news" })).toBeVisible();
});

test("Given scanner results, When refresh fails, Then the stale data and retry action are visible", async ({ page, api }) => {
  await openScanner(page);
  api.scannerStatus = 503;

  await page.getByRole("button", { name: "Scan now" }).click();

  await expect(page.getByRole("alert")).toContainText("Scanner refresh failed");
  await expect(page.getByRole("button", { name: "Retry scan" })).toBeVisible();
});
