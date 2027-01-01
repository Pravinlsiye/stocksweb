import { test, expect } from "./fixtures.js";
import { connectWorkspace, newsColumn, openWatchlist, openWorkspace, runMode } from "./support/app.js";
import { jobResult } from "./support/api.js";

test.beforeEach(async ({ page }) => {
  await openWorkspace(page);
  await connectWorkspace(page);
});

test("Given an intraday report, When it loads, Then setup, risk, and technical sections are readable", async ({ page }) => {
  await runMode(page, "intraday", "Run analysis");

  const report = page.getByRole("article").filter({
    has: page.getByText("Intraday call: RELIANCE", { exact: true }),
  });
  await expect(report.locator(".decision").getByText("BULLISH", { exact: true })).toBeVisible();
  await expect(report.getByRole("heading", { name: "Execution plan" })).toBeVisible();
  await expect(page.getByRole("article").first()).toContainText("Intraday call: RELIANCE");
  await expect(report).toContainText("+1.25% from open");
  await expect(report).toContainText("10:15 IST");
  await report.getByText("Entry distances and target P&L").click();
  await expect(report.getByRole("row", { name: "T1 1,520.00 +19.50 1:1.56 ₹1,950" })).toBeVisible();
  await expect(report.getByRole("row", { name: "T2 1,535.00 +34.50 1:2.76 ₹3,450" })).toBeVisible();
  await expect(report.getByText("Stop-loss impact: -₹1,250 per 100 shares")).toBeVisible();
  await expect(report.getByRole("heading", { name: "Weighted signal breakdown" })).toBeVisible();
  await expect(report.getByRole("heading", { name: "Session quote" })).toBeVisible();
  const candles = report.getByRole("table").filter({ has: page.getByRole("columnheader", { name: "Vol" }) });
  await expect(candles.getByRole("row")).toHaveCount(9);
  await expect(candles.getByRole("row", { name: "10:15 1,498.00 1,502.00 1,498.00 1,500.50 18,000" })).toBeVisible();
  const curve = page.getByRole("heading", { name: "Average cumulative intraday curve" });
  await expect(curve).toBeHidden();
  await page.getByText("Weekday pattern for RELIANCE (Monday)").click();
  await expect(curve).toBeVisible();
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
  await page.getByRole("button", { name: "Activity" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Succeeded RELIANCE pattern" }).click();

  await expect(page.getByRole("heading", { name: "Monday historical win rate" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Average cumulative intraday curve" })).toBeVisible();
});

test("Given analysis service failure, When analysis runs, Then an actionable error is shown", async ({ page, api }) => {
  api.analyzeStatus = 503;
  api.analyzeDetail = "Analysis service unavailable.";
  await runMode(page, "intraday", "Run analysis");

  await expect(page.getByRole("main").getByText("Analysis service unavailable.")).toBeVisible();
});

test("Given a connected watchlist, When all CSVs sync, Then the refresh summary is shown", async ({ page }) => {
  const sheet = await openWatchlist(page);
  await page.getByRole("button", { name: "Sync all CSVs" }).click();
  await expect(sheet.getByText("Refresh complete (1 symbols updated, 1 duplicate rows cleaned).")).toBeVisible();
  await sheet.getByRole("button", { name: "Close" }).click();

  await page.getByRole("button", { name: "Activity" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Succeeded ALL refresh" }).click();
  await expect(page.getByText("Market data sync", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "CSV sync summary (ALL)" })).toBeVisible();
  await expect(newsColumn(page)).toHaveCount(0);
});

test("a failed weekday script does not hide a successful primary call", async ({ page, api }) => {
  api.jobResult = (type, symbol) => {
    const job = jobResult(type, symbol);
    job.status = "failed";
    job.error = "weekday failed";
    job.results[0] = { script: "pattern_monday.py", exit_code: 1, log: "Not enough history" };
    return job;
  };
  await runMode(page, "intraday", "Run analysis");
  await expect(page.getByRole("alert")).toContainText("Partial report: weekday failed");
  await page.getByText("pattern_monday.py output").click();
  await expect(page.getByText("Not enough history")).toBeVisible();
  await expect(page.getByRole("group", { name: "Intraday price levels" })).toContainText("1,520.00");
});

test("no-trade and stale decisions show warnings without inventing levels", async ({ page, api }) => {
  api.jobResult = (type, symbol) => {
    const job = jobResult(type, symbol);
    Object.assign(job.results[1].data, {
      bias: "NEUTRAL", call: { direction: "NO TRADE", targets: [] },
      data_freshness: "STALE", warning_flags: ["DATA_STALE"],
    });
    return job;
  };
  await runMode(page, "intraday", "Run analysis");
  await expect(page.getByText("Stand aside (no trade)")).toBeVisible();
  await expect(page.getByText("STALE feed")).toBeVisible();
  await expect(page.getByText("DATA STALE")).toBeVisible();
  await expect(page.getByRole("group", { name: "Intraday price levels" })).toHaveCount(0);
});

test("insufficient history and next-bar abstention preserve probability, baseline and fallback mix", async ({ page, api }) => {
  api.jobResult = (type, symbol) => {
    const job = jobResult(type, symbol);
    const data = job.results[0].data;
    if (type === "predict") data.outlook = null;
    else Object.assign(data.latest, { prediction: "abstain", abstain_reason: "thin_bucket", probability_up: 0.51, bucket: { count: 0 } });
    return job;
  };
  await runMode(page, "predict", "Run analysis");
  await expect(page.getByText("Insufficient matching history")).toBeVisible();
  await runMode(page, "nextbar", "Run analysis");
  await expect(page.getByText("Abstain", { exact: true })).toBeVisible();
  await expect(page.getByText("51.0%", { exact: true })).toBeVisible();
  await expect(page.getByText("Not enough past bars")).toBeVisible();
  await expect(page.getByText("Majority baseline")).toBeVisible();
  await expect(page.getByText("The chart uses the recent window")).toBeVisible();
  await expect(page.getByRole("img", { name: "Bull 55.0%, Hold 5.0%, Fall 40.0%" })).toHaveCount(2);
});
