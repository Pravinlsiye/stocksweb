import { test, expect } from "./fixtures.js";
import { connectWorkspace, openChat, openWorkspace, runMode } from "./support/app.js";

function chat(page) {
  return page.getByRole("region", { name: "Gemini review" });
}

test.beforeEach(async ({ page }) => {
  await openWorkspace(page);
  await connectWorkspace(page);
  await expect(chat(page).getByRole("button", { name: "Show chat" })).toHaveAttribute("aria-expanded", "false");
  await openChat(page);
});

test("Given an expanded chat, When Hide chat is clicked, Then the composer is hidden", async ({ page }) => {
  await chat(page).getByRole("button", { name: "Hide chat" }).click();
  await expect(page.getByRole("button", { name: "Send" })).toHaveCount(0);
  await expect(page.getByText("Ask for a second opinion")).toHaveCount(0);
});

test("Given a collapsed chat, When Show chat is clicked, Then the composer returns", async ({ page }) => {
  const panel = chat(page);
  await panel.getByRole("button", { name: "Hide chat" }).click();
  await panel.getByRole("button", { name: "Show chat" }).click();
  await expect(page.getByRole("button", { name: "Send" })).toBeVisible();
  await expect(panel.getByRole("button", { name: "Hide chat" })).toHaveAttribute("aria-expanded", "true");
});

test("Given the chat was hidden, When the page reloads, Then it stays collapsed", async ({ page }) => {
  await chat(page).getByRole("button", { name: "Hide chat" }).click();
  await page.reload();
  await expect(chat(page).getByRole("button", { name: "Show chat" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Send" })).toHaveCount(0);
});

test("Given a collapsed chat, When the head is visible, Then Copy prompt JSON is hidden", async ({ page }) => {
  await chat(page).getByRole("button", { name: "Hide chat" }).click();
  await expect(page.getByRole("button", { name: "Copy prompt JSON" })).toHaveCount(0);
});

test("Given a collapsed chat, When the page is shown, Then the evidence heading remains", async ({ page }) => {
  await chat(page).getByRole("button", { name: "Hide chat" }).click();
  await expect(page.getByRole("heading", { name: "Gemini review" })).toBeVisible();
});

test("Given an expanded chat, When the panel is shown, Then the token usage strip is visible", async ({ page }) => {
  await expect(page.getByLabel("Gemini token usage")).toBeVisible();
  await chat(page).getByRole("button", { name: "Hide chat" }).click();
  await expect(page.getByLabel("Gemini token usage")).toHaveCount(0);
});

test("the expanded review preference is independent of collapsed news", async ({ page }) => {
  await runMode(page, "intraday", "Run analysis");
  await page.getByRole("complementary", { name: "Stock news" }).getByRole("button", { name: "Hide" }).click();
  await page.reload();
  await runMode(page, "intraday", "Run analysis");
  await expect(chat(page).getByRole("button", { name: "Hide chat" })).toBeVisible();
  await expect(page.getByRole("button", { name: "News", exact: true })).toHaveAttribute("aria-expanded", "false");
});
