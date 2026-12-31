import { test, expect } from "./fixtures.js";
import { connectWorkspace, openWorkspace, runMode } from "./support/app.js";

test.beforeEach(async ({ page }) => {
  await openWorkspace(page);
  await connectWorkspace(page);
});

test("Given an intraday report, When it loads, Then setup, risk, and technical sections are readable", async ({ page }) => {
  await runMode(page, "intraday", "Run analysis");

  const report = page.getByRole("article").filter({
    has: page.getByText("Intraday call: RELIANCE", { exact: true }),
  });
  await expect(report.getByText("BULLISH", { exact: true })).toBeVisible();
  await expect(report.getByRole("heading", { name: "Execution plan" })).toBeVisible();
  await expect(report.getByRole("row", { name: "T1 1,520.00 +19.50 1:1.56 ₹1,950" })).toBeVisible();
  await expect(report.getByRole("row", { name: "T2 1,535.00 +34.50 1:2.76 ₹3,450" })).toBeVisible();
  await expect(report.getByText("Stop-loss impact: -₹1,250 per 100 shares")).toBeVisible();
  await expect(report.getByRole("heading", { name: "Weighted signal breakdown" })).toBeVisible();
  await expect(report.getByRole("heading", { name: "Session quote" })).toBeVisible();
  const candles = report.getByRole("table").filter({ has: page.getByRole("columnheader", { name: "Vol" }) });
  await expect(candles.getByRole("row")).toHaveCount(9);
  await expect(candles.getByRole("row", { name: "10:15 1,498.00 1,502.00 1,498.00 1,500.50 18,000" })).toBeVisible();
});

test("Given a next-session report, When it loads, Then outlook and its historical basis are shown", async ({ page }) => {
  await runMode(page, "predict", "Run analysis");

  await expect(page.getByText("Tuesday outlook")).toBeVisible();
  await expect(page.getByText("Historical pattern is a guide, not a guarantee.")).toBeVisible();
  await expect(page.getByRole("heading", { name: /Lead-in session/ })).toBeVisible();
});

test("Given a saved weekday report, When it is reopened from the queue, Then historical windows and curve render", async ({ page, api }) => {
  api.jobs = [{
    id: "job-pattern",
    status: "succeeded",
    symbol: "RELIANCE",
    type: "pattern",
    created_at: "2026-12-14T05:00:00Z",
    duration_seconds: 3,
    results: [{
      script: "weekday_pattern.py",
      exit_code: 0,
      data: {
        kind: "pattern",
        symbol: "RELIANCE",
        day: "Monday",
        historical_sessions: 42,
        stats: {
          recent_3m: { n: 12, win_pct: 58, avg_pct: 0.4, best_pct: 1.8, worst_pct: -1.1 },
          all_time: { n: 42, win_pct: 55, avg_pct: 0.3, best_pct: 2.4, worst_pct: -1.6 },
        },
        path: {
          recent_3m: { "09:15": 0, "09:30": 0.2, "09:45": 0.35 },
          all_time: { "09:15": 0, "09:30": 0.1, "09:45": 0.25 },
        },
        buy_zone_count: 2,
        sell_zone_count: 1,
        buy_windows: [],
        sell_windows: [],
      },
    }],
  }];
  await page.getByRole("button", { name: "Queue" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Succeeded RELIANCE pattern" }).click();

  await expect(page.getByRole("heading", { name: "Monday historical win rate" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Average cumulative intraday curve" })).toBeVisible();
});

test("Given analysis service failure, When analysis runs, Then an actionable error is shown", async ({ page, api }) => {
  api.analyzeStatus = 503;
  api.analyzeDetail = "Analysis service unavailable.";
  await runMode(page, "intraday", "Run analysis");

  await expect(page.getByText("Analysis service unavailable.")).toBeVisible();
});

test("Given a connected watchlist, When all CSVs sync, Then the refresh summary is shown", async ({ page }) => {
  await page.getByRole("button", { name: "Sync all CSVs" }).click();
  await expect(page.getByText("Refresh complete (1 symbols updated, 1 duplicate rows cleaned).")).toBeVisible();

  await page.getByRole("button", { name: "Queue" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Succeeded ALL refresh" }).click();
  await expect(page.getByText("Market data sync", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "CSV sync summary (ALL)" })).toBeVisible();
});
