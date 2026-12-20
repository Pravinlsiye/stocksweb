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
  await page.getByLabel("Mode", { exact: true }).selectOption(mode);
  const field = page.getByRole("combobox", { name: "Symbol" });
  if (symbol && await field.count()) {
    await field.fill(symbol);
  }
  await page.getByRole("button", { name: buttonName }).click();
}

export function newsColumn(page) {
  return page.getByRole("complementary", { name: "Stock news" });
}
