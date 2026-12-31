import { test, expect } from "./fixtures.js";
import { connectWorkspace, newsColumn, openWorkspace, runMode } from "./support/app.js";

function pane(page, title) {
  return page.locator(".report-pane").filter({
    has: page.getByRole("heading", { name: title, exact: true }),
  });
}

function cell(section, label) {
  return section.locator(`xpath=.//dt[normalize-space()="${label}"]/following-sibling::dd[1]`);
}

test.beforeEach(async ({ page }) => {
  await openWorkspace(page);
  await connectWorkspace(page);
});

test("Given intraday mode, When the form is shown, Then the symbol field is visible", async ({ page }) => {
  await expect(page.getByLabel("Symbol", { exact: true })).toBeVisible();
  await expect(page.getByLabel("Where to scan")).toHaveCount(0);
});

test("Given no report, When a recent symbol is chosen, Then analysis runs in one action", async ({ page }) => {
  await page.getByRole("button", { name: "Analyze RELIANCE" }).click();

  await expect(page.getByText("Intraday call: RELIANCE", { exact: true })).toBeVisible();
});

test("Given Market movers, When the mode changes, Then Where to scan replaces the symbol field", async ({ page }) => {
  await page.getByRole("tab", { name: "Market movers", exact: true }).click();
  await expect(page.getByLabel("Where to scan")).toBeVisible();
  await expect(page.getByRole("button", { name: "Scan now" })).toBeVisible();
});

test("Given Market movers, When the scanner is idle, Then the news column stays hidden", async ({ page }) => {
  await page.getByRole("tab", { name: "Market movers", exact: true }).click();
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

test("Given a next-bar report, When it loads, Then bull, hold, and fall are shown", async ({ page }) => {
  await runMode(page, "nextbar", "Run analysis");

  const pattern = pane(page, "This pattern");
  const recent = pane(page, "Recent bars");
  const scored = pane(page, "Recent walk-forward");

  await expect(page.getByText("Pattern bucket: 26 scored bars.")).toBeVisible();
  await expect(cell(pattern, "Bull")).toHaveText("61.5%");
  await expect(cell(pattern, "Hold")).toHaveText("3.9%");
  await expect(cell(pattern, "Fall")).toHaveText("34.6%");
  await expect(pattern.getByText("typical bull +0.2%, typical fall -0.2%")).toBeVisible();
  await expect(pattern.getByRole("img", { name: "Bull 61.5%, Hold 3.9%, Fall 34.6%" })).toBeVisible();
  await expect(pattern.locator(".nextbar-share .nextbar-bar-bull")).toHaveCount(1);
  await expect(pattern.locator(".nextbar-share .nextbar-bar-hold")).toHaveCount(1);
  await expect(pattern.locator(".nextbar-share .nextbar-bar-fall")).toHaveCount(1);

  await expect(cell(recent, "Bull")).toHaveText("55.0%");
  await expect(cell(recent, "Hold")).toHaveText("5.0%");
  await expect(cell(recent, "Fall")).toHaveText("40.0%");
  await expect(recent.getByText("typical bull +0.2%, typical fall -0.2%")).toBeVisible();
  await expect(recent.getByRole("img", { name: "Bull 55.0%, Hold 5.0%, Fall 40.0%" })).toBeVisible();
  await expect(recent.locator(".nextbar-moves .nextbar-bar-bull")).toHaveCount(1);
  await expect(recent.locator(".nextbar-moves .nextbar-tick-hold")).toHaveCount(1);
  await expect(recent.locator(".nextbar-moves .nextbar-bar-fall")).toHaveCount(1);

  await expect(cell(scored, "Bars scored")).toHaveText("40");
  await expect(cell(scored, "Calls made")).toHaveText("12");
  await expect(cell(scored, "Coverage")).toHaveText("30.0%");
  await expect(cell(scored, "Accuracy")).toHaveText("50.0%");
  await expect(cell(scored, "Majority baseline")).toHaveText("50.0%");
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

test("Given the watchlist, When TCS is picked, Then its symbol becomes active", async ({ page }) => {
  await page.getByRole("button", { name: /^TCS/ }).click();
  await expect(page.getByRole("button", { name: /^TCS/ })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByLabel("Symbol", { exact: true })).toHaveValue("TCS");
});
