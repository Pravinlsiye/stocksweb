import assert from "node:assert/strict";
import test from "node:test";
import {
  buildGeminiContents,
  buildNewsPromptBlock,
  extractGeminiAnswer,
  extractGeminiSources,
  filterSupportedGeminiModels,
  generateGeminiContent,
  isGeminiModelUnavailableError,
  listGeminiModels,
  markGeminiModelUnavailable,
} from "../src/api/geminiClient.js";

function createMemoryStorage() {
  const store = new Map();
  return {
    getItem(key) {
      return store.has(key) ? store.get(key) : null;
    },
    setItem(key, value) {
      store.set(key, String(value));
    },
    removeItem(key) {
      store.delete(key);
    },
    clear() {
      store.clear();
    },
  };
}

test("filterSupportedGeminiModels keeps only active Gemini 3 and 4 chat models in priority order", () => {
  const rawModels = [
    { name: "models/gemini-2.5-pro", displayName: "Gemini 2.5 Pro", supportedGenerationMethods: ["generateContent"] },
    { name: "models/gemini-2.5-flash", displayName: "Gemini 2.5 Flash", supportedGenerationMethods: ["generateContent"] },
    { name: "models/gemini-2.0-flash", displayName: "Gemini 2.0 Flash", supportedGenerationMethods: ["generateContent"] },
    { name: "models/gemini-flash-lite-latest", displayName: "Gemini Flash-Lite Latest", supportedGenerationMethods: ["generateContent"] },
    { name: "models/gemini-3-pro-preview", displayName: "Gemini 3 Pro Preview", supportedGenerationMethods: ["generateContent"] },
    { name: "models/gemini-3.8-flash-tts", displayName: "Gemini 3.8 Flash TTS", supportedGenerationMethods: ["generateContent"] },
    { name: "models/gemini-3.8-live", displayName: "Gemini 3.8 Live", supportedGenerationMethods: ["generateContent"] },
    { name: "models/gemini-3.1-flash-image", displayName: "Nano Banana 2", supportedGenerationMethods: ["generateContent"] },
    { name: "models/gemini-nano-banana-2.1", displayName: "Nano Banana 2.1", supportedGenerationMethods: ["generateContent"] },
    { name: "models/gemini-robotics-er-2-preview", displayName: "Robotics", supportedGenerationMethods: ["generateContent"] },
    { name: "models/gemini-embedding-2", displayName: "Embedding 2", supportedGenerationMethods: ["embedContent"] },
    { name: "models/gemini-3.1-pro-preview", displayName: "Gemini 3.1 Pro Preview", supportedGenerationMethods: ["generateContent"] },
    { name: "models/gemini-4-hydrogen", displayName: "Gemini 4 Hydrogen", supportedGenerationMethods: ["generateContent"] },
    { name: "models/gemini-3.5-flash-lite", displayName: "Gemini 3.5 Flash-Lite", supportedGenerationMethods: ["generateContent"] },
    { name: "models/gemini-3.8-flash", displayName: "Gemini 3.8 Flash", supportedGenerationMethods: ["generateContent"] },
    { name: "models/gemini-3.9-future", displayName: "Deprecated model", description: "This model is deprecated.", supportedGenerationMethods: ["generateContent"] },
  ];

  const filtered = filterSupportedGeminiModels(rawModels);
  assert.deepEqual(
    filtered.map((model) => model.id),
    [
      "gemini-3.5-flash-lite",
      "gemini-4-hydrogen",
      "gemini-3.8-flash",
      "gemini-3.1-pro-preview",
    ],
  );
});

test("listGeminiModels paginates, live-probes working models, and caches per key", async () => {
  globalThis.localStorage = createMemoryStorage();
  const calls = [];

  const requestFn = async (_key, path) => {
    calls.push(path);
    if (path === "/models?pageSize=100") {
      return {
        models: [
          { name: "models/gemini-2.5-pro", supportedGenerationMethods: ["generateContent"] },
          { name: "models/gemini-3.5-flash-lite", supportedGenerationMethods: ["generateContent"] },
          { name: "models/gemini-3.1-pro-preview", supportedGenerationMethods: ["generateContent"] },
        ],
        nextPageToken: "page-2",
      };
    }
    if (path === "/models?pageSize=100&pageToken=page-2") {
      return {
        models: [
          { name: "models/gemini-4-hydrogen", supportedGenerationMethods: ["generateContent"] },
          { name: "models/gemini-4-neon", supportedGenerationMethods: ["generateContent"] },
        ],
      };
    }
    if (path === "/models/gemini-3.5-flash-lite:generateContent") {
      const error = new Error("This model is no longer available to new users.");
      error.status = 400;
      throw error;
    }
    if (path === "/models/gemini-4-neon:generateContent") {
      const error = new Error("Quota exceeded for metric: generate_content_free_tier_requests, limit: 0");
      error.status = 429;
      throw error;
    }
    if (path === "/models/gemini-3.1-pro-preview:generateContent") {
      const error = new Error("Resource exhausted: rate limit 15 RPM exceeded");
      error.status = 429;
      throw error;
    }
    return { candidates: [{ content: { parts: [{ text: "ok" }] } }] };
  };

  const first = await listGeminiModels("key-alpha", { requestFn });
  assert.deepEqual(
    first.map((model) => model.id),
    ["gemini-4-hydrogen", "gemini-3.1-pro-preview"],
  );

  const probeCountAfterFirst = calls.filter((path) => path.endsWith(":generateContent")).length;
  assert.equal(probeCountAfterFirst, 4);

  // Cached second call should not re-probe known models unless forceVerify is true.
  const second = await listGeminiModels("key-alpha", { requestFn });
  assert.deepEqual(
    second.map((model) => model.id),
    ["gemini-4-hydrogen", "gemini-3.1-pro-preview"],
  );
  assert.equal(
    calls.filter((path) => path.endsWith(":generateContent")).length,
    probeCountAfterFirst,
  );

  markGeminiModelUnavailable("key-alpha", "gemini-4-hydrogen");
  const afterPrune = await listGeminiModels("key-alpha", { requestFn });
  assert.deepEqual(afterPrune.map((model) => model.id), ["gemini-3.1-pro-preview"]);
});

test("generateGeminiContent omits deprecated temperature and never sends google_search", async () => {
  const bodies = [];
  const requestFn = async (_key, _path, options) => {
    bodies.push(JSON.parse(options.body));
    return {
      candidates: [
        {
          content: {
            parts: [
              { thought: true, text: "Internal reasoning step..." },
              {
                text: "1. TRADE: NO TRADE.",
                annotations: [{ url: "https://example.com/news", title: "Example News" }],
              },
            ],
          },
        },
      ],
    };
  };

  const response = await generateGeminiContent(
    "key-beta",
    "models/gemini-3.8-flash",
    "Follow-up question",
    [
      { role: "user", text: "First question" },
      { role: "user", text: "Deleted reply left consecutive user turn" },
      { role: "assistant", text: "Prior answer" },
    ],
    { requestFn },
  );

  assert.equal(bodies.length, 1);
  assert.equal("temperature" in bodies[0].generationConfig, false);
  assert.equal(bodies[0].generationConfig.maxOutputTokens, 2048);
  assert.equal("tools" in bodies[0], false);
  assert.deepEqual(
    bodies[0].contents.map((turn) => turn.role),
    ["user", "model", "user"],
  );
  assert.equal(extractGeminiAnswer(response), "1. TRADE: NO TRADE.");
  assert.deepEqual(extractGeminiSources(response), [
    { title: "Example News", uri: "https://example.com/news" },
  ]);
});

test("isGeminiModelUnavailableError distinguishes unavailable models from invalid keys", () => {
  const newUserError = Object.assign(
    new Error("This model models/gemini-2.5-pro is no longer available to new users."),
    { status: 400 },
  );
  assert.equal(isGeminiModelUnavailableError(newUserError), true);

  const badKeyError = Object.assign(
    new Error("API key not valid. Please pass a valid API key."),
    { status: 400 },
  );
  assert.equal(isGeminiModelUnavailableError(badKeyError), false);
});

test("buildGeminiContents merges consecutive same-role turns and trims empty entries", () => {
  const contents = buildGeminiContents("Latest prompt", [
    { role: "user", text: "  " },
    { role: "user", text: "Turn 1" },
    { role: "assistant", text: "Reply 1" },
    { role: "assistant", text: "Reply 2" },
  ]);
  assert.deepEqual(contents, [
    { role: "user", parts: [{ text: "Turn 1" }] },
    { role: "model", parts: [{ text: "Reply 1" }, { text: "Reply 2" }] },
    { role: "user", parts: [{ text: "Latest prompt" }] },
  ]);
});

test("buildNewsPromptBlock lists merged headlines and reports failed sources", () => {
  const block = buildNewsPromptBlock({
    items: [
      {
        title: "Minda Corp hits 52-week high",
        url: "https://example.com/minda",
        source: "Univest",
        published_at: "2026-12-14T04:54+00:00",
      },
    ],
    sources: {
      google_news: { count: 1, error: null },
      yahoo_finance: { count: 0, error: "YFDataException: currently down" },
    },
  });

  assert.equal(
    block,
    [
      "News (most recent first, merged from Google News and Yahoo Finance, duplicates removed):",
      "- 2026-12-14T04:54+00:00 | Univest | article | Minda Corp hits 52-week high | https://example.com/minda",
      "- yahoo_finance unavailable: YFDataException: currently down",
    ].join("\n"),
  );
  assert.match(
    buildNewsPromptBlock({ items: [], sources: {} }),
    /- No recent headlines found\./,
  );
});
