import { test, expect } from "./fixtures.js";
import { connectWorkspace, openWorkspace, runMode } from "./support/app.js";
import { jobResult, monitorReport } from "./support/api.js";

test.beforeEach(async ({ page }) => {
  await openWorkspace(page);
  await connectWorkspace(page);
});

test("mode arrows, Home and End move focus; Enter and Space activate without an accidental scan", async ({ page, api }) => {
  const intraday = page.getByRole("tab", { name: "Intraday", exact: true });
  const movers = page.getByRole("tab", { name: "Movers", exact: true });
  const monitor = page.getByRole("tab", { name: "Monitor", exact: true });

  await intraday.focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab", { name: "Next session" })).toBeFocused();
  await page.keyboard.press("End");
  await expect(monitor).toBeFocused();
  await page.keyboard.press("Home");
  await expect(movers).toBeFocused();
  await expect(intraday).toHaveAttribute("aria-selected", "true");
  await expect(movers).toHaveAttribute("tabindex", "0");
  await expect(intraday).toHaveAttribute("tabindex", "-1");
  expect(api.scannerRequests).toHaveLength(0);
  await page.keyboard.press("Enter");
  await expect(movers).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("tabpanel")).toHaveAttribute("aria-labelledby", "mode-scanner");
  await page.keyboard.press("ArrowLeft");
  await expect(monitor).toBeFocused();
  await page.keyboard.press("Space");
  await expect(page.getByRole("tabpanel")).toHaveAttribute("aria-labelledby", "mode-monitor");
});

test("Given an intraday report, When viewport changes, Then the workspace has no page overflow", async ({ page }) => {
  await runMode(page, "intraday", "Run analysis");

  await expect(page.getByRole("group", { name: "Intraday price levels" })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  for (const width of [320, 390, 768, 960, 1024, 1280, 1440]) {
    await page.setViewportSize({ width, height: width <= 390 ? 844 : 720 });
    await expect.poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth),
    ).toBe(true);
    await expect(page.getByText("Intraday call: RELIANCE", { exact: true })).toBeVisible();
    const layout = await page.evaluate(() => {
      const rect = (selector) => document.querySelector(selector).getBoundingClientRect();
      const sheet = rect(".report");
      const news = rect(".news-column");
      const clipped = [...document.querySelectorAll(".ladder-tag, .decision, .analysis-controls, .report-pane:not(:has(> table))")]
        .filter((element) => element.scrollWidth > element.clientWidth + 1).map((element) => element.className);
      return {
        clipped, newsBeside: news.left >= sheet.right, planEnd: rect(".price-ladder").bottom,
        height: innerHeight, header: rect(".app-header").height, command: rect(".analysis-controls").height,
      };
    });
    expect(layout.clipped, `${width}px`).toEqual([]);
    expect(layout.newsBeside, `${width}px`).toBe(width >= 1180);
    if (width === 1280 || width === 390) expect(layout.planEnd).toBeLessThanOrEqual(layout.height);
    if (width >= 1280) {
      expect(layout.header).toBeLessThanOrEqual(52);
      expect(layout.command).toBeLessThanOrEqual(60);
    }
  }
});

test("Given a phone viewport, When each mode is opened, Then its main workflow stays in view", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const modes = [
    ["intraday", "Run analysis", "Intraday call: RELIANCE"],
    ["scanner", "Scan now", "Market movers"],
    ["monitor", "Start monitor", "RELIANCE Live Monitor"],
    ["predict", "Run analysis", "Next-session prediction: RELIANCE"],
    ["nextbar", "Run analysis", "Next 5-min bar (beta): RELIANCE"],
  ];

  for (const [mode, button, heading] of modes) {
    await runMode(page, mode, button);
    await expect(page.getByRole("heading", { name: heading, exact: true })).toBeVisible();
    await expect.poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth),
    ).toBe(true);
  }
});

test("Movers shows the first result and its column labels above the fold", async ({ page, api }) => {
  api.scannerData.top_picks = api.scannerData.items.slice(0, 4);
  await page.setViewportSize({ width: 1280, height: 720 });
  await runMode(page, "scanner", "Scan now");
  const table = page.getByRole("table", { name: "Market movers" });
  await expect(table.getByRole("columnheader", { name: /vs prev close/ })).toBeInViewport({ ratio: 1 });
  await expect(table.getByRole("row").nth(1)).toBeInViewport({ ratio: 1 });
  await expect(table.getByRole("columnheader", { name: "Action" })).toBeInViewport({ ratio: 1 });
});

for (const mode of ["intraday", "monitor"]) {
  for (const side of ["LONG", "SHORT"]) {
    test(`${mode} ${side}: SL and targets use the right price, side and color`, async ({ page, api }) => {
      const short = side === "SHORT";
      const stop = short ? 1510 : 1490;
      const t1 = short ? 1480 : 1520;
      const t2 = short ? 1470 : 1530;
      api.jobResult = (type, symbol) => {
        const job = jobResult(type, symbol);
        Object.assign(job.results[1].data.call, {
          direction: short ? "SHORT (or AVOID LONG)" : side, reference_entry: 1500,
          entry_low: short ? 1500 : 1498, entry_high: short ? 1502 : 1500, stop_loss: stop,
          targets: [{ price: t1 }, { price: t2 }, { price: null }, { price: 0 }],
        });
        return job;
      };
      api.monitorReport = (body) => {
        const report = monitorReport(body);
        Object.assign(report.entry_radar, { side, trigger_price: 1500, stop_loss: stop, scalp_target_1: t1, runner_target_2: t2 });
        return report;
      };
      await page.emulateMedia({ colorScheme: short ? "dark" : "light", reducedMotion: "reduce" });
      await runMode(page, mode, mode === "intraday" ? "Run analysis" : "Start monitor");
      const ladder = page.getByRole("group", { name: /price levels/ });
      await expect(ladder).toContainText("1,500.00");
      await expect(ladder.locator(".ladder-tag.sl")).toContainText(`SL${stop.toLocaleString("en-IN")}.00`);
      await expect(ladder.locator(".ladder-tag.tp")).toHaveCount(2);
      await expect(ladder.locator(".ladder-tag.tp").nth(0)).toContainText(`T1${t1.toLocaleString("en-IN")}.00`);
      await expect(ladder.locator(".ladder-tag.tp").nth(1)).toContainText(`T2${t2.toLocaleString("en-IN")}.00`);
      const colors = await ladder.evaluate((el) => {
        const canvas = document.createElement("canvas").getContext("2d");
        const rgb = (selector) => {
          canvas.fillStyle = getComputedStyle(el.querySelector(selector)).backgroundColor;
          canvas.fillRect(0, 0, 1, 1);
          return Array.from(canvas.getImageData(0, 0, 1, 1).data);
        };
        const center = (selector) => {
          const rect = el.querySelector(selector).getBoundingClientRect();
          return rect.left + rect.width / 2;
        };
        const entry = center(".ladder-dot.entry");
        return ["SL", "T1", "T2"].map((level) => {
          const dot = `.ladder-dot[data-level="${level}"]`;
          const line = `.ladder-segment[data-level="${level}"]`;
          return { dot: rgb(dot), line: rgb(line), delta: center(dot) - entry, segmentDelta: center(line) - entry };
        });
      });
      for (const [index, color] of colors.entries()) {
        const risk = index === 0;
        expect(color.dot).toEqual(color.line);
        expect(Math.sign(color.delta)).toBe(risk === short ? 1 : -1);
        expect(Math.sign(color.segmentDelta)).toBe(Math.sign(color.delta));
        expect(color.dot[risk ? 0 : 1]).toBeGreaterThan(color.dot[risk ? 1 : 0]);
      }
    });
  }
}

test("Given a wide live monitor with news, When the position editor renders, Then its controls fit their pane", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await runMode(page, "monitor", "Start monitor", "RELIANCE");
  await expect(page.getByRole("complementary", { name: "Stock news" })).toBeVisible();

  const fits = await page.locator(".position-form").evaluate((form) => {
    const pane = form.closest(".position-editor");
    const formRect = form.getBoundingClientRect();
    const paneRect = pane.getBoundingClientRect();
    return formRect.left >= paneRect.left
      && formRect.right <= paneRect.right
      && form.scrollWidth <= form.clientWidth;
  });
  expect(fits).toBe(true);
});
