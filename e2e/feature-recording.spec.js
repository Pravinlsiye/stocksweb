import { test, expect } from "./fixtures.js";
import { connectWorkspace, newsColumn, openWorkspace, runMode } from "./support/app.js";

test.use({ video: "on" });

test("Given intraday news with a video, When news and chat collapse, Then the recording keeps each step", async ({ page }, testInfo) => {
  test.setTimeout(60_000);
  await openWorkspace(page);
  await connectWorkspace(page);
  await runMode(page, "intraday", "Run analysis");

  const column = newsColumn(page);
  await expect(column.getByRole("link", { name: "RELIANCE plant walkthrough" })).toBeVisible();
  await expect(column.getByText("Plant visit covers the new furnace line.")).toBeVisible();
  await expect(column.getByText("Video · Yahoo Finance")).toBeVisible();

  await column.getByRole("button", { name: "Hide" }).click();
  await expect(column.getByRole("button", { name: "News" })).toBeVisible();
  await column.getByRole("button", { name: "News" }).click();
  await expect(column.getByText("Plant visit covers the new furnace line.")).toBeVisible();

  const chatToggle = page.getByRole("button", { name: "Hide chat" });
  await chatToggle.evaluate((element) => element.scrollIntoView({ block: "center" }));
  await chatToggle.click({ force: true });
  await expect(page.getByRole("button", { name: "Show chat" })).toBeVisible();
  await page.getByRole("button", { name: "Show chat" }).click({ force: true });
  await expect(page.getByRole("button", { name: "Send" })).toBeVisible();

  const video = page.video();
  await page.close();
  await video?.saveAs(testInfo.outputPath("news-feature.webm"));
});
