import { test, expect } from "./fixtures.js";
import { connectWorkspace, openWorkspace } from "./support/app.js";

test.beforeEach(async ({ page }) => {
  await openWorkspace(page);
  await connectWorkspace(page);
});

test("Given a queued job, When cancelled, Then Activity shows Cancelled until cleared", async ({ page, api }) => {
  api.jobs = [{
    id: "job-queued",
    status: "queued",
    symbol: "TCS",
    type: "intraday",
    created_at: "2026-12-14T05:00:00Z",
    duration_seconds: null,
    results: [],
  }];
  await page.getByRole("button", { name: "Activity" }).click();
  await expect(page.getByRole("button", { name: "Queued TCS intraday" })).toBeVisible();

  await page.getByRole("button", { name: "Cancel queued job" }).click();

  const cancelled = page.getByRole("button", { name: "Cancelled TCS intraday" });
  await expect(cancelled).toBeDisabled();
  await page.getByRole("button", { name: "Refresh", exact: true }).click();
  await expect(cancelled).toBeVisible();
  await expect(page.getByRole("button", { name: /Failed TCS|Queued TCS/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Remove job" }).click();
  await expect(page.getByText("No recent jobs recorded yet.")).toBeVisible();
});

test("Given a running job, When the queue is shown, Then removal is unavailable", async ({ page, api }) => {
  api.jobs = [{
    id: "job-running",
    status: "running",
    symbol: "RELIANCE",
    type: "intraday",
    created_at: "2026-12-14T05:00:00Z",
    started_at: "2026-12-14T05:00:02Z",
    duration_seconds: null,
    progress: { completed: 2, total: 5, percent: 40 },
    results: [],
  }];
  await page.getByRole("button", { name: "Activity" }).click();
  const dialog = page.getByRole("dialog");

  await expect(dialog.getByRole("button", { name: "Running RELIANCE intraday" })).toContainText("2/5");
  await expect(dialog.getByRole("button", { name: "Remove job" })).toHaveCount(0);
  await expect(dialog.getByRole("button", { name: "Cancel queued job" })).toHaveCount(0);
});

test("Given a failed job, When it is reopened, Then its script error is visible", async ({ page, api }) => {
  api.jobs = [{
    id: "job-failed",
    status: "failed",
    symbol: "RELIANCE",
    type: "intraday",
    created_at: "2026-12-14T05:00:00Z",
    started_at: "2026-12-14T05:00:02Z",
    finished_at: "2026-12-14T05:00:05Z",
    duration_seconds: 3,
    error: "script failed: intraday_call.py",
    results: [{
      script: "intraday_call.py",
      exit_code: 1,
      data: null,
      log: "Yahoo returned no bars",
    }],
  }];
  await page.getByRole("button", { name: "Activity" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Failed RELIANCE intraday" }).click();

  await expect(page.getByText("Analysis failed: script failed: intraday_call.py")).toBeVisible();
  await page.getByText("intraday_call.py output", { exact: true }).click();
  await expect(page.getByText("Yahoo returned no bars")).toBeVisible();
});

test("Activity displays a failed refresh in the open dialog and can recover", async ({ page, api }) => {
  api.jobsStatus = 503;
  await page.getByRole("button", { name: "Activity" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("alert")).toContainText("Jobs unavailable.");
  api.jobsStatus = 200;
  await dialog.getByRole("button", { name: "Refresh" }).click();
  await expect(dialog.getByText("No recent jobs recorded yet.")).toBeVisible();
});
