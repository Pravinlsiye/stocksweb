import { test, expect } from "./fixtures.js";
import { connectWorkspace, openWorkspace, runMode } from "./support/app.js";

test.beforeEach(async ({ page }) => {
  await openWorkspace(page);
  await connectWorkspace(page);
});

test("Given analysis modes, When ArrowRight is pressed, Then focus and selection move together", async ({ page }) => {
  const intraday = page.getByRole("tab", { name: "Intraday", exact: true });
  const movers = page.getByRole("tab", { name: "Market movers", exact: true });

  await intraday.focus();
  await page.keyboard.press("ArrowRight");

  await expect(movers).toBeFocused();
  await expect(movers).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("tabpanel")).toHaveAttribute("aria-labelledby", "mode-scanner");
});

test("Given an intraday report, When viewport changes, Then the workspace has no page overflow", async ({ page }) => {
  await runMode(page, "intraday", "Run analysis");

  for (const width of [390, 768, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await expect.poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth),
    ).toBe(true);
    await expect(page.getByText("Intraday call: RELIANCE", { exact: true })).toBeVisible();
  }
});

test("Given a phone viewport, When each mode is opened, Then its main workflow stays in view", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const modes = [
    ["intraday", "Run analysis", "Intraday call: RELIANCE"],
    ["scanner", "Scan now", "NSE market movers & intraday calls"],
    ["monitor", "Start monitor", "RELIANCE Live Monitor"],
    ["predict", "Run analysis", "Next-session prediction: RELIANCE"],
    ["nextbar", "Run analysis", "Next 5-min bar (beta): RELIANCE"],
  ];

  for (const [mode, button, heading] of modes) {
    await runMode(page, mode, button);
    await expect(page.getByText(heading, { exact: true })).toBeVisible();
    await expect.poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth),
    ).toBe(true);
  }
});

test("Given a wide live monitor with news, When the position editor renders, Then its controls fit their pane", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await runMode(page, "monitor", "Start monitor", "RELIANCE");
  await expect(page.getByRole("complementary", { name: "Stock news" })).toBeVisible();

  const fits = await page.locator(".position-form").evaluate((form) => {
    const pane = form.closest(".report-pane");
    const formRect = form.getBoundingClientRect();
    const paneRect = pane.getBoundingClientRect();
    return formRect.left >= paneRect.left
      && formRect.right <= paneRect.right
      && form.scrollWidth <= form.clientWidth;
  });
  expect(fits).toBe(true);
});
