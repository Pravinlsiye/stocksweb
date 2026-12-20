import { test, expect } from "./fixtures.js";
import { connectWorkspace, openWorkspace } from "./support/app.js";

function chat(page) {
  return page.getByRole("region", { name: "Evidence review chat" });
}

test.beforeEach(async ({ page }) => {
  await openWorkspace(page);
  await connectWorkspace(page);
});

test("Given an expanded chat, When Hide chat is clicked, Then the composer is hidden", async ({ page }) => {
  await chat(page).getByRole("button", { name: "Hide chat" }).click();
  await expect(page.getByRole("button", { name: "Send" })).toHaveCount(0);
  await expect(page.getByText("Ask Gemini to review the active report")).toHaveCount(0);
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
  await expect(page.getByRole("heading", { name: "Evidence review chat" })).toBeVisible();
});

test("Given an expanded chat, When the panel is shown, Then the token usage strip is visible", async ({ page }) => {
  await expect(page.getByLabel("Gemini token usage")).toBeVisible();
  await chat(page).getByRole("button", { name: "Hide chat" }).click();
  await expect(page.getByLabel("Gemini token usage")).toHaveCount(0);
});
