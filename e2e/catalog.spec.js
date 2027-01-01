import { test, expect } from "./fixtures.js";
import { connectWorkspace, openWatchlist, openWorkspace } from "./support/app.js";

test.beforeEach(async ({ page }) => {
  await openWorkspace(page);
});

test("Given no connection, When the catalog is visible, Then Add symbol stays disabled", async ({ page }) => {
  await page.getByRole("button", { name: "Close settings" }).click();
  await openWatchlist(page);
  await expect(page.getByRole("button", { name: "Add symbol" })).toBeDisabled();
});

test("Given a connected catalog, When the ticker is empty, Then an NSE symbol is requested", async ({ page }) => {
  await connectWorkspace(page);
  await openWatchlist(page);
  await page.getByRole("button", { name: "Add symbol" }).click();
  await expect(page.getByText("Enter an NSE symbol.")).toBeVisible();
});

test("Given a new ticker, When Add symbol succeeds, Then the hint includes the bar count", async ({ page }) => {
  await connectWorkspace(page);
  await openWatchlist(page);
  await page.getByLabel("NSE ticker").fill("NYKAA");
  await page.getByRole("button", { name: "Add symbol" }).click();
  await expect(page.getByText("Added NYKAA: 1200 bars (2026-09-01 to 2026-12-14).")).toBeVisible();
  await expect(page.getByText("5 symbols (OPEN)")).toBeVisible();
});

test("Given a ticker that already exists, When Add symbol returns a conflict, Then the hint says it is already available", async ({ page }) => {
  await connectWorkspace(page);
  await openWatchlist(page);
  await page.getByLabel("NSE ticker").fill("TCS");
  await page.getByRole("button", { name: "Add symbol" }).click();
  await expect(page.getByText("TCS is already available and selected.")).toBeVisible();
});

test("Given Yahoo has no bars, When a symbol is added, Then the provider error is visible", async ({ page, api }) => {
  api.addStatus = 503;
  await connectWorkspace(page);
  await openWatchlist(page);
  await page.getByLabel("NSE ticker").fill("NYKAA");
  await page.getByRole("button", { name: "Add symbol" }).click();

  await expect(page.getByText("Could not add NYKAA: Yahoo returned no bars")).toBeVisible();
});

test("Watchlist filters can be cleared to reach all tickers and focus returns on Escape", async ({ page }) => {
  await connectWorkspace(page);
  const sheet = await openWatchlist(page);
  const items = sheet.getByRole("group", { name: "Watchlist tickers" }).getByRole("button");
  await expect(items).toHaveCount(4);
  await sheet.getByLabel("Filter symbols").fill("rel");
  await expect(items).toHaveCount(1);
  await expect(items).toContainText("RELIANCE");
  await sheet.getByLabel("Filter symbols").clear();
  await sheet.getByLabel("Behind latest CSV bar only").check();
  await expect(items).toHaveCount(1);
  await expect(items).toContainText("HDFCBANK");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Watchlist" })).toBeFocused();
  await openWatchlist(page);
  await expect(items).toHaveCount(4);
});
