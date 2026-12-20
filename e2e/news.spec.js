import { test, expect } from "./fixtures.js";
import { connectWorkspace, newsColumn, openWorkspace, runMode } from "./support/app.js";

test.beforeEach(async ({ page }) => {
  await openWorkspace(page);
  await connectWorkspace(page);
});

async function openIntradayNews(page) {
  await runMode(page, "intraday", "Run analysis");
  await expect(newsColumn(page)).toBeVisible();
}

test("Given a video headline, When intraday news loads, Then the Video label and description are shown", async ({ page }) => {
  await openIntradayNews(page);
  const column = newsColumn(page);
  await expect(column.getByText("Video · Yahoo Finance")).toBeVisible();
  await expect(column.getByText("Plant visit covers the new furnace line.")).toBeVisible();
});

test("Given an article with no summary, When news loads, Then that row has no description", async ({ page }) => {
  await openIntradayNews(page);
  await expect(newsColumn(page).locator(".news-description")).toHaveCount(1);
});

test("Given no headlines, When news loads, Then the empty copy is shown", async ({ page, api }) => {
  api.newsItemsFor = () => [];
  api.newsSources = {
    google_news: { count: 0, error: null },
    yahoo_finance: { count: 0, error: null },
  };
  await openIntradayNews(page);
  await expect(newsColumn(page).getByText("No recent headlines.")).toBeVisible();
});

test("Given one news source failed, When headlines still arrive, Then the partial failure is named", async ({ page, api }) => {
  api.newsSources = {
    google_news: { count: 1, error: null },
    yahoo_finance: { count: 0, error: "timed out" },
  };
  await openIntradayNews(page);
  await expect(newsColumn(page).getByText("Some news sources did not respond.")).toBeVisible();
  await expect(newsColumn(page).getByRole("link", { name: "RELIANCE plant walkthrough" })).toBeVisible();
});

test("Given the news route fails, When the column loads, Then the error is shown", async ({ page, api }) => {
  api.newsStatus = 503;
  api.newsDetail = "upstream down";
  await openIntradayNews(page);
  await expect(newsColumn(page).getByText("upstream down")).toBeVisible();
});

test("Given a headline link, When it is rendered, Then it opens in a new tab", async ({ page }) => {
  await openIntradayNews(page);
  const link = newsColumn(page).getByRole("link", { name: "RELIANCE plant walkthrough" });
  await expect(link).toHaveAttribute("href", "https://finance.example/RELIANCE/video");
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(link).toHaveAttribute("rel", "noopener noreferrer");
});

test("Given open news, When Hide is clicked, Then the headlines are removed", async ({ page }) => {
  await openIntradayNews(page);
  await newsColumn(page).getByRole("button", { name: "Hide" }).click();
  await expect(newsColumn(page).getByRole("link")).toHaveCount(0);
  await expect(newsColumn(page).getByRole("button", { name: "News" })).toHaveAttribute("aria-expanded", "false");
});

test("Given collapsed news, When News is clicked, Then the headlines return", async ({ page }) => {
  await openIntradayNews(page);
  const column = newsColumn(page);
  await column.getByRole("button", { name: "Hide" }).click();
  await column.getByRole("button", { name: "News" }).click();
  await expect(column.getByRole("link", { name: "RELIANCE order win" })).toBeVisible();
  await expect(column.getByRole("button", { name: "Hide" })).toHaveAttribute("aria-expanded", "true");
});

test("Given news was hidden, When the page reloads, Then it stays collapsed", async ({ page }) => {
  await openIntradayNews(page);
  await newsColumn(page).getByRole("button", { name: "Hide" }).click();
  await page.reload();
  await runMode(page, "intraday", "Run analysis");
  await expect(newsColumn(page).getByRole("button", { name: "News" })).toBeVisible();
  await expect(newsColumn(page).getByRole("link")).toHaveCount(0);
});

test("Given RELIANCE headlines, When analysis switches to TCS, Then the old headlines are gone", async ({ page }) => {
  await openIntradayNews(page);
  await expect(newsColumn(page).getByRole("link", { name: "RELIANCE plant walkthrough" })).toBeVisible();
  await page.getByLabel(/Symbol/).fill("TCS");
  await page.getByRole("button", { name: "Run analysis" }).click();
  await expect(newsColumn(page).getByRole("link", { name: "TCS plant walkthrough" })).toBeVisible();
  await expect(newsColumn(page).getByRole("link", { name: "RELIANCE plant walkthrough" })).toHaveCount(0);
});

test("Given an intraday report, When news is open, Then the column names that symbol", async ({ page }) => {
  await openIntradayNews(page);
  await expect(newsColumn(page).getByText("RELIANCE", { exact: true })).toBeVisible();
});

test("Given collapsed news, When only the button remains, Then it can be reached by name", async ({ page }) => {
  await openIntradayNews(page);
  await newsColumn(page).getByRole("button", { name: "Hide" }).click();
  await expect(newsColumn(page).getByRole("button", { name: "News" })).toBeEnabled();
});
