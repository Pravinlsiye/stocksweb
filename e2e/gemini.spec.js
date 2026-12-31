import { test, expect } from "./fixtures.js";
import { connectWorkspace, openWorkspace, runMode } from "./support/app.js";

test.beforeEach(async ({ page }) => {
  await openWorkspace(page);
  await connectWorkspace(page);
});

async function setGeminiKey(page) {
  await page.getByRole("button", { name: "Settings" }).click();
  const settings = page.getByRole("dialog");
  await settings.getByLabel("Gemini API key").fill("gemini-test-key");
  await settings.getByRole("button", { name: "Close settings" }).click();
}

test("Given a report and Gemini key, When a question is sent, Then the answer and token use appear", async ({ page, api }) => {
  await setGeminiKey(page);
  await runMode(page, "intraday", "Run analysis");

  const chat = page.getByRole("region", { name: "Evidence review chat" });
  await chat.getByRole("button", { name: "Verify" }).click();
  await expect(chat.getByText(/Verified 1 supported model/)).toBeVisible();
  await chat.getByRole("textbox", { name: "Message Gemini" }).fill("Check the risk against the report.");
  await chat.getByRole("button", { name: "Send" }).click();

  await expect(chat.getByText("The active report is internally consistent.")).toBeVisible();
  await expect(chat.getByLabel("Gemini token usage")).toContainText("72");
  expect(api.geminiCalls.some((call) => call.body.contents?.length)).toBe(true);
});

test("Given an active conversation, When a follow-up is sent, Then prior turns are included", async ({ page, api }) => {
  await setGeminiKey(page);
  await runMode(page, "intraday", "Run analysis");
  const chat = page.getByRole("region", { name: "Evidence review chat" });
  const composer = chat.getByRole("textbox", { name: "Message Gemini" });

  await composer.fill("Review the current setup.");
  await chat.getByRole("button", { name: "Send" }).click();
  await expect(chat.getByText("The active report is internally consistent.")).toBeVisible();

  await composer.fill("What would invalidate it?");
  await chat.getByRole("button", { name: "Send" }).click();
  await expect(chat.getByText("What would invalidate it?")).toBeVisible();
  expect(api.geminiCalls.at(-1).body.contents).toHaveLength(3);
});

test("Given Gemini is unavailable, When a question is sent, Then the error is shown inline", async ({ page, api }) => {
  api.geminiStatus = 429;
  api.geminiDetail = "Daily quota exceeded.";
  await setGeminiKey(page);
  await runMode(page, "intraday", "Run analysis");

  const chat = page.getByRole("region", { name: "Evidence review chat" });
  await chat.getByRole("textbox", { name: "Message Gemini" }).fill("Explain this result.");
  await chat.getByRole("button", { name: "Send" }).click();

  await expect(chat.getByText("Gemini request failed: Daily quota exceeded.")).toBeVisible();
});

test("Given another ticker is selected, When Gemini reviews the loaded report, Then it keeps the report context", async ({ page, api }) => {
  await runMode(page, "intraday", "Run analysis", "RELIANCE");
  await page.getByLabel("Symbol", { exact: true }).fill("TCS");
  await expect(page.getByText(
    "Showing Intraday report for RELIANCE; TCS is selected. Run Intraday to update it.",
  )).toBeVisible();
  await setGeminiKey(page);

  const chat = page.getByRole("region", { name: "Evidence review chat" });
  await chat.getByRole("textbox", { name: "Message Gemini" }).fill("Review this report.");
  await chat.getByRole("button", { name: "Send" }).click();
  await expect(chat.getByText("The active report is internally consistent.")).toBeVisible();

  const request = api.geminiCalls.filter((call) => call.body.contents?.length).at(-1);
  const prompt = request.body.contents
    .flatMap((turn) => turn.parts.map((part) => part.text))
    .join("\n");
  expect(prompt).toContain('"symbol": "RELIANCE"');
  expect(prompt).toContain("RELIANCE plant walkthrough");
  expect(prompt).not.toContain("TCS plant walkthrough");
});
