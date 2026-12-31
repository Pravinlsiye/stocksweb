import { test, expect } from "./fixtures.js";
import { connectWorkspace, newsColumn, openWatchlist, openWorkspace } from "./support/app.js";
import { API_KEY, MOCK_ORIGIN } from "./support/api.js";

test.beforeEach(async ({ page, api }) => {
  void api;
  await openWorkspace(page);
});

test("Given no saved key, When the app opens, Then workspace settings are shown", async ({ page }) => {
  await expect(page.getByRole("heading", { name: "Workspace settings" })).toBeVisible();
  await expect(page.getByText("Offline")).toBeVisible();
});

test("Given an empty API key, When Save and connect is clicked, Then the key hint is shown", async ({ page }) => {
  await page.getByLabel("API endpoint").fill(MOCK_ORIGIN);
  await page.getByRole("button", { name: "Save & connect" }).click();
  await expect(page.getByText("Enter the Stocks API key.")).toBeVisible();
});

test("Given a rejected key, When Save and connect is clicked, Then the workspace stays offline", async ({ page, api }) => {
  api.rejectKey = true;
  await page.getByLabel("API endpoint").fill(MOCK_ORIGIN);
  await page.getByLabel("Stocks API key").fill("wrong-key");
  await page.getByRole("button", { name: "Save & connect" }).click();
  await expect(page.getByText("Could not connect: invalid key")).toBeVisible();
  await expect(page.getByText("Offline")).toBeVisible();
});

test("Given the settings dialog, When Show and Hide are used, Then the API key visibility toggles", async ({ page }) => {
  const dialog = page.getByRole("dialog");
  const key = dialog.getByLabel("Stocks API key");
  await key.fill(API_KEY);
  await expect(key).toHaveAttribute("type", "password");
  await dialog.locator(".secret-control").first().getByRole("button").click();
  await expect(key).toHaveAttribute("type", "text");
  await dialog.locator(".secret-control").first().getByRole("button").click();
  await expect(key).toHaveAttribute("type", "password");
});

test("Given a valid key, When Save and connect succeeds, Then the header shows the symbol count and market status", async ({ page }) => {
  await connectWorkspace(page);
  await expect(page.getByText("4 symbols (OPEN)")).toBeVisible();
});

test("Given a connected API, When health returns a build label, Then Settings shows that label", async ({ page }) => {
  await connectWorkspace(page);
  await page.getByRole("button", { name: "Settings" }).click();
  await expect(page.getByRole("dialog").getByText("API 26-12-20-13.00-v1.0.0")).toBeVisible();
  await expect(page.getByRole("dialog").getByText("filters v1")).toBeVisible();
});

test("Given a connected workspace, When Disconnect is clicked, Then the header returns to Offline", async ({ page }) => {
  await connectWorkspace(page);
  await page.getByRole("button", { name: "Settings" }).click();
  await page.getByRole("button", { name: "Disconnect" }).click();
  await expect(page.getByText("Offline")).toBeVisible();
});

test("Given focus is outside a field, When slash is pressed, Then the symbol field is focused", async ({ page }) => {
  await connectWorkspace(page);
  await page.getByRole("heading", { name: "No report loaded yet" }).click();
  await page.keyboard.press("/");
  await expect(page.getByLabel("Symbol", { exact: true })).toBeFocused();
});

test("Given a symbol that is not in the watchlist, When analysis runs, Then the hint names the missing symbol", async ({ page }) => {
  await connectWorkspace(page);
  await page.getByLabel("Symbol", { exact: true }).fill("ZZZZ");
  await page.getByRole("button", { name: "Run analysis" }).click();
  await expect(page.getByRole("main").getByText('"ZZZZ" is not in the available list.')).toBeVisible();
});

test("Given the default theme, When the theme button is clicked, Then the label changes", async ({ page }) => {
  const theme = page.getByRole("button", { name: /Theme:/ });
  await expect(theme).toHaveText("Theme: Auto");
  await theme.click();
  await expect(theme).toHaveText("Theme: Light");
});

test("Given a selected theme, When the workspace reloads, Then the theme choice persists", async ({ page }) => {
  await connectWorkspace(page);
  await page.getByRole("button", { name: "Settings" }).click();
  await page.getByRole("button", { name: /Theme:/ }).click();
  await expect(page.getByRole("button", { name: "Theme: Light" })).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "Settings" }).click();
  await expect(page.getByRole("button", { name: "Theme: Light" })).toBeVisible();
});

test("Given no connection, When the header is visible, Then Activity stays disabled", async ({ page }) => {
  await page.getByRole("button", { name: "Close settings" }).click();
  await expect(page.getByRole("button", { name: "Activity" })).toBeDisabled();
});

test("Given a finished job, When Activity is opened, Then the job is listed", async ({ page, api }) => {
  api.jobs = [{
    id: "job-1",
    status: "succeeded",
    symbol: "RELIANCE",
    type: "intraday",
    created_at: "2026-12-14T05:00:00Z",
    duration_seconds: 4,
    results: [],
  }];
  await connectWorkspace(page);
  await page.getByRole("button", { name: "Activity" }).click();
  await expect(page.getByRole("heading", { name: "Recent jobs & queue" })).toBeVisible();
  await expect(page.getByRole("dialog").getByRole("button", { name: "Succeeded RELIANCE intraday" })).toBeVisible();
});

test("Given a finished intraday job, When it is opened from the queue, Then the report and news column appear", async ({ page, api }) => {
  api.jobs = [{
    id: "job-1",
    status: "succeeded",
    symbol: "RELIANCE",
    type: "intraday",
    created_at: "2026-12-14T05:00:00Z",
    duration_seconds: 4,
    results: [{
      script: "intraday.py",
      exit_code: 0,
      data: {
        kind: "intraday",
        symbol: "RELIANCE",
        bias: "BULLISH",
        call: { direction: "LONG" },
        score: { bull: 3, bear: 1, bull_count: 3, bear_count: 1 },
        quote: { ltp: 1500, chg_pct: 1 },
      },
    }],
  }];
  await connectWorkspace(page);
  await page.getByRole("tab", { name: "Movers", exact: true }).click();
  await page.getByRole("button", { name: "Activity" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Succeeded RELIANCE intraday" }).click();
  await expect(page.getByText("Intraday call: RELIANCE")).toBeVisible();
  await expect(newsColumn(page)).toBeVisible();
});

test("Given a listed job, When Clear is clicked, Then the queue is empty", async ({ page, api }) => {
  api.jobs = [{
    id: "job-1",
    status: "succeeded",
    symbol: "TCS",
    type: "intraday",
    created_at: "2026-12-14T05:00:00Z",
    duration_seconds: 2,
    results: [],
  }];
  await connectWorkspace(page);
  await page.getByRole("button", { name: "Activity" }).click();
  await page.getByRole("button", { name: "Remove job" }).click();
  await expect(page.getByText("No recent jobs recorded yet.")).toBeVisible();
});

test("Given a connected workspace, When Sync all CSVs finishes, Then the hint reports the refresh", async ({ page }) => {
  await connectWorkspace(page);
  const sheet = await openWatchlist(page);
  await page.getByRole("button", { name: "Sync all CSVs" }).click();
  await expect(sheet.getByText("Refresh complete (1 symbols updated, 1 duplicate rows cleaned).")).toBeVisible();
});

test("Given RELIANCE is selected, When its CSV sync finishes, Then the hint counts the new bars", async ({ page }) => {
  await connectWorkspace(page);
  await page.getByLabel("Symbol", { exact: true }).fill("RELIANCE");
  await page.getByRole("button", { name: "Sync RELIANCE" }).click();
  await expect(page.getByRole("main").getByText("Updated RELIANCE (+3 new bars).")).toBeVisible();
});

test("Given preferences are missing, When Market movers opens, Then the saved-filters error stays hidden", async ({ page }) => {
  await connectWorkspace(page);
  await page.getByRole("tab", { name: "Movers", exact: true }).click();
  await expect(page.getByRole("table", { name: "Market movers" })).toBeVisible();
  await expect(page.getByLabel("Saved filter view")).toHaveCount(0);
  await expect(page.getByText("Saved filters unavailable")).toHaveCount(0);
});

test("a preferences outage keeps the filter controls and displays the error", async ({ page, api }) => {
  api.scannerPreferencesStatus = 500;
  api.scannerPreferencesDetail = "temporarily unavailable";
  await connectWorkspace(page);
  await page.getByRole("tab", { name: "Movers" }).click();
  await expect(page.getByText("Saved filters unavailable: temporarily unavailable")).toBeVisible();
  await expect(page.getByLabel("Saved filter view")).toBeVisible();
});
