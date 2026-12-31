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
    scanner: "Movers",
    intraday: "Intraday",
    monitor: "Monitor",
    predict: "Next session",
    nextbar: "Next bar beta",
  }[mode];
  await expect(page.getByRole("button", { name: "Activity" })).toBeEnabled();
  await page.getByRole("tab", { name: modeLabel, exact: true }).click();
  if (mode === "scanner") {
    await expect(page.getByRole("button", { name: buttonName })).toBeEnabled();
    return;
  }
  if (symbol) await page.getByLabel("Symbol", { exact: true }).fill(symbol);
  await page.getByRole("button", { name: buttonName, exact: true }).click();
}

export function newsColumn(page) {
  return page.getByRole("complementary", { name: "Stock news" });
}

export async function openWatchlist(page) {
  await page.getByRole("button", { name: "Watchlist", exact: true }).click();
  const sheet = page.getByRole("dialog", { name: /Watchlist/ });
  await expect(sheet).toBeVisible();
  return sheet;
}

export async function openChat(page) {
  const panel = page.getByRole("region", { name: "Gemini review" });
  await panel.getByRole("button", { name: "Show chat" }).click();
  return panel;
}
