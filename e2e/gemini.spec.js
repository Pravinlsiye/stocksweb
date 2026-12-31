import { test, expect } from "./fixtures.js";
import { connectWorkspace, openChat, openWorkspace, runMode } from "./support/app.js";
import { jobResult } from "./support/api.js";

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

  const chat = await openChat(page);
  await chat.getByRole("button", { name: "Verify" }).click();
  await expect(chat.getByText(/Verified 1 supported model/)).toBeVisible();
  await chat.getByRole("textbox", { name: "Message Gemini" }).fill("Check the risk against the report.");
  await chat.getByRole("button", { name: "Send" }).click();

  await expect(chat.getByText("The active report is internally consistent.")).toBeVisible();
  await expect(chat.getByLabel("Gemini token usage")).toContainText("72");
  expect(api.geminiCalls.some((call) => call.body.contents?.length)).toBe(true);
  await chat.getByRole("button", { name: "Reset usage" }).click();
  await expect(chat.getByLabel("Gemini token usage")).toContainText("0 requests");
  await chat.getByRole("button", { name: "New", exact: true }).click();
  await expect(chat.getByRole("log")).toContainText("Ask for a second opinion");
  await chat.getByRole("button", { name: /Check the risk/ }).click();
  await expect(chat.getByRole("log")).toContainText(api.geminiAnswer);
  await chat.getByRole("button", { name: "Delete message" }).last().click();
  await expect(chat.getByRole("log")).not.toContainText(api.geminiAnswer);
  await chat.getByRole("button", { name: "Delete thread" }).click();
  await expect(chat.getByRole("button", { name: /Check the risk/ })).toHaveCount(0);
});

test("Given an active conversation, When a follow-up is sent, Then prior turns are included", async ({ page, api }) => {
  await setGeminiKey(page);
  await runMode(page, "intraday", "Run analysis");
  const chat = await openChat(page);
  const composer = chat.getByRole("textbox", { name: "Message Gemini" });

  await composer.fill("Review the current setup.");
  await chat.getByRole("button", { name: "Send" }).click();
  await expect(chat.getByText("The active report is internally consistent.")).toBeVisible();
  const lookups = api.newsRequests.length;

  await composer.fill("What would invalidate it?");
  await chat.getByRole("button", { name: "Send" }).click();
  await expect(chat.getByText("What would invalidate it?")).toBeVisible();
  await expect.poll(() => api.geminiCalls.at(-1).body.contents.length).toBe(3);
  expect(api.newsRequests.length).toBe(lookups);
});

test("Given Gemini is unavailable, When a question is sent, Then the error is shown inline", async ({ page, api }) => {
  api.geminiStatus = 429;
  api.geminiDetail = "Daily quota exceeded.";
  await setGeminiKey(page);
  await runMode(page, "intraday", "Run analysis");

  const chat = await openChat(page);
  await chat.getByRole("textbox", { name: "Message Gemini" }).fill("Explain this result.");
  await chat.getByRole("button", { name: "Send" }).click();

  await expect(chat.getByText("Gemini request failed: Daily quota exceeded.")).toBeVisible();
  await expect(chat.getByLabel("Message Gemini")).toHaveValue("Explain this result.");
});

test("Given another ticker is selected, When Gemini reviews the loaded report, Then it keeps the report context", async ({ page, api }) => {
  await runMode(page, "intraday", "Run analysis", "RELIANCE");
  await page.getByLabel("Symbol", { exact: true }).fill("TCS");
  await expect(page.getByText(
    "Showing Intraday report for RELIANCE; TCS is selected. Run Intraday to update it.",
  )).toBeVisible();
  await setGeminiKey(page);

  const chat = await openChat(page);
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

test("the first turn snapshots the primary decision before news, even with a very long weekday result", async ({ page, api }) => {
  api.jobResult = (type, symbol) => {
    const job = jobResult(type, symbol);
    job.results[0].data.note = "Historical notes. ".repeat(1100);
    return job;
  };
  await setGeminiKey(page);
  await runMode(page, "intraday", "Run analysis");
  await expect(page.getByRole("link", { name: "RELIANCE order win" })).toBeVisible();
  const chat = await openChat(page);
  await expect(chat).toContainText("Reviews RELIANCE intraday");
  const gate = Promise.withResolvers();
  api.newsGate = gate.promise;
  try {
    await chat.getByLabel("Message Gemini").fill("Check the plan");
    await chat.getByRole("button", { name: "Send" }).click();
    await expect.poll(() => api.newsRequests.length).toBe(2);
    await page.getByRole("tab", { name: "Next bar beta" }).click();
  } finally {
    gate.resolve();
  }
  await expect(chat.getByRole("log")).toContainText(api.geminiAnswer);
  const prompt = api.geminiCalls.at(-1).body.contents[0].parts[0].text;
  for (const value of ['"analysis_type": "intraday"', '"reference_entry": 1500.5', '"stop_loss": 1488', '"price": 1520', '"price": 1535', '"data_freshness": "LIVE"', "RELIANCE order win"]) {
    expect(prompt).toContain(value);
  }
});
