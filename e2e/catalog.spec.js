import { test, expect } from "./fixtures.js";
import { connectWorkspace, openWorkspace } from "./support/app.js";

test.beforeEach(async ({ page }) => {
  await openWorkspace(page);
});

test("Given no connection, When the catalog is visible, Then Add symbol stays disabled", async ({ page }) => {
  await expect(page.getByRole("button", { name: "Add symbol" })).toBeDisabled();
});

test("Given a connected catalog, When the ticker is empty, Then an NSE symbol is requested", async ({ page }) => {
  await connectWorkspace(page);
  await page.getByRole("button", { name: "Add symbol" }).click();
  await expect(page.getByText("Enter an NSE symbol.")).toBeVisible();
});

test("Given a new ticker, When Add symbol succeeds, Then the hint includes the bar count", async ({ page }) => {
  await connectWorkspace(page);
  await page.getByLabel("NSE ticker").fill("NYKAA");
  await page.getByRole("button", { name: "Add symbol" }).click();
  await expect(page.getByText("Added NYKAA: 1200 bars (2026-09-01 to 2026-12-14).")).toBeVisible();
  await expect(page.getByText("5 symbols (OPEN)")).toBeVisible();
});

test("Given a ticker that already exists, When Add symbol returns a conflict, Then the hint says it is already available", async ({ page }) => {
  await connectWorkspace(page);
  await page.getByLabel("NSE ticker").fill("TCS");
  await page.getByRole("button", { name: "Add symbol" }).click();
  await expect(page.getByText("TCS is already available and selected.")).toBeVisible();
});

test("Given Yahoo has no bars, When a symbol is added, Then the provider error is visible", async ({ page, api }) => {
  api.addStatus = 503;
  await connectWorkspace(page);
  await page.getByLabel("NSE ticker").fill("NYKAA");
  await page.getByRole("button", { name: "Add symbol" }).click();

  await expect(page.getByText("Could not add NYKAA: Yahoo returned no bars")).toBeVisible();
});
