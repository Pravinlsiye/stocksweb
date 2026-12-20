import { test, expect } from "./fixtures.js";
import { connectWorkspace, newsColumn, openWorkspace, runMode } from "./support/app.js";

test.beforeEach(async ({ page }) => {
  await openWorkspace(page);
  await connectWorkspace(page);
});

test("Given intraday mode, When the form is shown, Then the symbol field is visible", async ({ page }) => {
  await expect(page.getByLabel(/Symbol/)).toBeVisible();
  await expect(page.getByLabel("Where to scan")).toHaveCount(0);
});

test("Given Market movers, When the mode changes, Then Where to scan replaces the symbol field", async ({ page }) => {
  await page.getByLabel("Mode", { exact: true }).selectOption("scanner");
  await expect(page.getByLabel("Where to scan")).toBeVisible();
  await expect(page.getByRole("button", { name: "Scan movers" })).toBeVisible();
});

test("Given Market movers, When the scanner is idle, Then the news column stays hidden", async ({ page }) => {
  await page.getByLabel("Mode", { exact: true }).selectOption("scanner");
  await expect(page.getByRole("heading", { name: "NSE market movers & intraday calls" })).toBeVisible();
  await expect(newsColumn(page)).toHaveCount(0);
});

test("Given a next-session report, When it loads, Then the news column stays hidden", async ({ page }) => {
  await runMode(page, "predict", "Run analysis");
  await expect(page.getByText("Next-session prediction: RELIANCE")).toBeVisible();
  await expect(newsColumn(page)).toHaveCount(0);
});

test("Given a next-bar report, When it loads, Then the news column stays hidden", async ({ page }) => {
  await runMode(page, "nextbar", "Run analysis");
  await expect(page.getByText("Next 5-min bar (beta): RELIANCE")).toBeVisible();
  await expect(newsColumn(page)).toHaveCount(0);
});

test("Given an intraday report, When it loads, Then the news column sits beside it", async ({ page }) => {
  await runMode(page, "intraday", "Run analysis");
  await expect(page.getByText("Intraday call: RELIANCE")).toBeVisible();
  await expect(newsColumn(page)).toBeVisible();
});

test("Given live monitor, When it starts, Then news follows the monitored symbol", async ({ page }) => {
  await runMode(page, "monitor", "Start monitor", "TCS");
  await expect(page.getByText("TCS Live Monitor")).toBeVisible();
  await expect(newsColumn(page).getByRole("link", { name: "TCS plant walkthrough" })).toBeVisible();
});

test("Given quick symbols, When TCS is picked, Then that chip is pressed", async ({ page }) => {
  await page.getByRole("button", { name: "TCS", exact: true }).click();
  await expect(page.getByRole("button", { name: "TCS", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByLabel(/Symbol/)).toHaveValue("TCS");
});
