import { expect } from "@playwright/test";
import { API_KEY, MOCK_ORIGIN } from "./api.js";

export async function openWorkspace(page) {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Workspace settings" })).toBeVisible();
}

export async function connectWorkspace(page) {
  await page.getByLabel("API endpoint").fill(MOCK_ORIGIN);
  await page.getByLabel("Stocks API key").fill(API_KEY);
  await page.getByRole("button", { name: "Save & connect" }).click();
  await expect(page.getByText("4 symbols (OPEN)")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Workspace settings" })).toBeHidden();
}

export async function runMode(page, mode, buttonName, symbol = "RELIANCE") {
  const modeLabel = {
    scanner: "Market movers",
    intraday: "Intraday",
    monitor: "Live monitor",
    predict: "Next session",
    nextbar: "Next bar",
  }[mode];
  await page.getByRole("tab", { name: modeLabel, exact: true }).click();
  const field = mode === "scanner"
    ? page.getByLabel("Where to scan", { exact: true })
    : page.getByLabel("Symbol", { exact: true });
  if (symbol && mode !== "scanner" && await field.count()) {
    await field.fill(symbol);
  }
  await page.getByRole("button", { name: buttonName }).click();
}

export function newsColumn(page) {
  return page.getByRole("complementary", { name: "Stock news" });
}
