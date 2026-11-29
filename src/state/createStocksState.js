import { createSignal } from "solid-js";
import {
  apiRequest,
  DEFAULT_GEMINI_MODEL,
  extractGeminiAnswer,
  extractGeminiSources,
  generateGeminiContent,
  getStocksApiBaseUrl,
  isGeminiModelUnavailableError,
  isSupportedGeminiModelId,
  listGeminiModels,
  markGeminiModelUnavailable,
} from "../api";

const POLL_MS = 3000;
const STOCKS_KEY_STORAGE = "stocksapi.key";
const STOCKS_ENDPOINT_STORAGE = "stocksapi.endpoint";
const GEMINI_KEY_STORAGE = "gemini.key";
const GEMINI_MODEL_STORAGE = "gemini.model";
const PROMPT_SUFFIX_STORAGE = "agent.promptSuffix";
const CHAT_HISTORY_STORAGE = "gemini.chatHistory";
const ACTIVE_CHAT_STORAGE = "gemini.activeChat";

export const DEFAULT_AGENT_PROMPT_SUFFIX = [
  "Act as a strict educational market-analysis reviewer.",
  "Verify the supplied prediction against current market news and the latest available evidence.",
  "Use only reliable recent sources. If evidence is unavailable or conflicting, say so clearly.",
  "Do not invent prices, data, filings, catalysts, news, or certainty.",
  "Keep the complete answer under 120 words.",
  "",
  "Return exactly these three numbered items:",
  "1. TRADE: Answer TRADE or NO TRADE. Add the strongest 1-2 reasons. Include key trigger levels only if needed.",
  "2. PREDICTION CHECK: Answer CORRECT, PARTLY CORRECT, WRONG, or UNVERIFIED. Compare the prediction with current market news and explain whether it is aligned.",
  "3. CRITIQUE: Give only the most important mistake or missing point in the analysis, or answer NONE.",
  "",
  "Be direct and concise. No bullets inside these items. No extra sections, disclaimers, or long explanations.",
].join("\n");

function readStoredValue(key) {
  try {
    return window.localStorage.getItem(key) || "";
  } catch {
    return "";
  }
}

function writeStoredValue(key, value) {
  try {
    if (value) {
      window.localStorage.setItem(key, value);
    } else {
      window.localStorage.removeItem(key);
    }
  } catch {
    // Storage may be unavailable in private or restricted browser contexts.
  }
}

function readChatHistory() {
  try {
    const value = JSON.parse(window.localStorage.getItem(CHAT_HISTORY_STORAGE) || "[]");
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

function writeChatHistory(chats) {
  try {
    window.localStorage.setItem(CHAT_HISTORY_STORAGE, JSON.stringify(chats));
  } catch {
    // Storage may be unavailable in private or restricted browser contexts.
  }
}

function readInitialGeminiModel() {
  const stored = readStoredValue(GEMINI_MODEL_STORAGE);
  if (stored && isSupportedGeminiModelId(stored)) {
    return stored;
  }
  if (stored) {
    writeStoredValue(GEMINI_MODEL_STORAGE, DEFAULT_GEMINI_MODEL);
  }
  return DEFAULT_GEMINI_MODEL;
}

export function createStocksState() {
  const [key, setKeySignal] = createSignal(readStoredValue(STOCKS_KEY_STORAGE));
  const [endpoint, setEndpointSignal] = createSignal(
    readStoredValue(STOCKS_ENDPOINT_STORAGE) || getStocksApiBaseUrl(),
  );
  const [showKey, setShowKey] = createSignal(false);
  const [connected, setConnected] = createSignal(false);
  const [symbols, setSymbols] = createSignal([]);
  const [symbol, setSymbol] = createSignal("");
  const [analysisType, setAnalysisType] = createSignal("intraday");
  const [newSymbol, setNewSymbol] = createSignal("");
  const [runStatus, setRunStatus] = createSignal("");
  const [runStatusTone, setRunStatusTone] = createSignal("");
  const [runHint, setRunHint] = createSignal("Connect in Settings to run analysis.");
  const [runHintTone, setRunHintTone] = createSignal("bad");
  const [addHint, setAddHint] = createSignal("");
  const [addHintTone, setAddHintTone] = createSignal("");
  const [settingsHint, setSettingsHint] = createSignal("");
  const [settingsHintTone, setSettingsHintTone] = createSignal("");
  const [jobs, setJobs] = createSignal([]);
  const [jobResults, setJobResults] = createSignal([]);
  const [jobError, setJobError] = createSignal("");
  const [geminiKey, setGeminiKeySignal] = createSignal(readStoredValue(GEMINI_KEY_STORAGE));
  const [showGeminiKey, setShowGeminiKey] = createSignal(false);
  const [geminiModels, setGeminiModels] = createSignal([]);
  const [geminiModel, setGeminiModelSignal] = createSignal(
    readInitialGeminiModel(),
  );
  const [geminiModelsLoading, setGeminiModelsLoading] = createSignal(false);
  const [geminiGenerating, setGeminiGenerating] = createSignal(false);
  const [geminiStatus, setGeminiStatus] = createSignal("");
  const [geminiStatusTone, setGeminiStatusTone] = createSignal("");
  const [geminiAnswer, setGeminiAnswer] = createSignal("");
  const [geminiSources, setGeminiSources] = createSignal([]);
  const [geminiUsage, setGeminiUsage] = createSignal({
    promptTokens: 0,
    responseTokens: 0,
    thoughtTokens: 0,
    cachedTokens: 0,
    totalTokens: 0,
  });
  const [geminiSessionUsage, setGeminiSessionUsage] = createSignal({
    requests: 0,
    promptTokens: 0,
    responseTokens: 0,
    thoughtTokens: 0,
    cachedTokens: 0,
    totalTokens: 0,
  });
  const [chats, setChats] = createSignal(readChatHistory());
  const [activeChatId, setActiveChatIdSignal] = createSignal(
    readStoredValue(ACTIVE_CHAT_STORAGE),
  );
  const [chatInput, setChatInput] = createSignal("");
  const [promptSuffix, setPromptSuffixSignal] = createSignal(
    readStoredValue(PROMPT_SUFFIX_STORAGE) || DEFAULT_AGENT_PROMPT_SUFFIX,
  );

  function setKey(value) {
    setKeySignal(value);
    writeStoredValue(STOCKS_KEY_STORAGE, value.trim());
  }

  function setEndpoint(value) {
    const normalized = value.trim().replace(/\/+$/, "");
    setEndpointSignal(normalized);
    writeStoredValue(STOCKS_ENDPOINT_STORAGE, normalized);
  }

  function setGeminiKey(value) {
    setGeminiKeySignal(value);
    writeStoredValue(GEMINI_KEY_STORAGE, value.trim());
  }

  function setGeminiModel(value) {
    setGeminiModelSignal(value);
    writeStoredValue(GEMINI_MODEL_STORAGE, value);
  }

  function setPromptSuffix(value) {
    const normalized = value.trim();
    if (!normalized) return false;
    setPromptSuffixSignal(normalized);
    writeStoredValue(PROMPT_SUFFIX_STORAGE, normalized);
    return true;
  }

  function resetPromptSuffix() {
    setPromptSuffixSignal(DEFAULT_AGENT_PROMPT_SUFFIX);
    writeStoredValue(PROMPT_SUFFIX_STORAGE, DEFAULT_AGENT_PROMPT_SUFFIX);
  }

  function persistChats(nextChats) {
    setChats(nextChats);
    writeChatHistory(nextChats);
  }

  function setActiveChatId(chatId) {
    setActiveChatIdSignal(chatId);
    if (chatId) {
      writeStoredValue(ACTIVE_CHAT_STORAGE, chatId);
    } else {
      writeStoredValue(ACTIVE_CHAT_STORAGE, "");
    }
  }

  function activeChat() {
    return chats().find((chat) => chat.id === activeChatId()) || null;
  }

  function newChat() {
    const now = new Date().toISOString();
    const chat = {
      id: globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`,
      title: "New chat",
      createdAt: now,
      updatedAt: now,
      messages: [],
    };
    persistChats([chat, ...chats()].slice(0, 20));
    setActiveChatId(chat.id);
    setChatInput("");
    setGeminiAnswer("");
    setGeminiSources([]);
    setGeminiStatus("New chat started.");
    setGeminiStatusTone("ok");
  }

  function deleteChat(chatId) {
    const next = chats().filter((chat) => chat.id !== chatId);
    persistChats(next);
    if (activeChatId() === chatId) {
      setActiveChatId(next[0]?.id || "");
    }
  }

  function deleteMessage(chatId, messageId) {
    const next = chats().map((chat) =>
      chat.id === chatId
        ? {
            ...chat,
            messages: chat.messages.filter((message) => message.id !== messageId),
            updatedAt: new Date().toISOString(),
          }
        : chat,
    );
    persistChats(next);
  }

  function buildStockPrompt(suffixOverride) {
    return [
      "Stock-analysis response:",
      JSON.stringify({
        symbol: symbol(),
        analysis_type: analysisType(),
        results: jobResults(),
      }, null, 2).slice(0, 16000),
      "",
      "Prompt instructions:",
      suffixOverride || promptSuffix(),
    ].join("\n");
  }

  async function connect(event) {
    event?.preventDefault();
    if (!key().trim()) {
      setSettingsHint("Enter the Stocks API key.");
      setSettingsHintTone("bad");
      return false;
    }
    setSettingsHint("Checking the API endpoint...");
    setSettingsHintTone("");
    try {
      const list = await apiRequest(key().trim(), "/symbols");
      setSymbols(list);
      setConnected(true);
      setRunHint("");
      setSettingsHint("Connected.");
      setSettingsHintTone("ok");
      return true;
    } catch (error) {
      setConnected(false);
      setSettingsHint(`Could not connect: ${error.message}`);
      setSettingsHintTone("bad");
      return false;
    }
  }

  function disconnect() {
    setKey("");
    setShowKey(false);
    setSymbols([]);
    setConnected(false);
    setJobs([]);
    setJobResults([]);
    setJobError("");
    setRunStatus("");
    setRunHint("Connect in Settings to run analysis.");
    setRunHintTone("bad");
    setSettingsHint("Disconnected.");
    setSettingsHintTone("");
    setGeminiKey("");
    setShowGeminiKey(false);
    setGeminiModels([]);
    setGeminiModel(DEFAULT_GEMINI_MODEL);
    setGeminiAnswer("");
    setGeminiSources([]);
    setGeminiStatus("");
    setGeminiStatusTone("");
    setGeminiUsage({
      promptTokens: 0,
      responseTokens: 0,
      thoughtTokens: 0,
      cachedTokens: 0,
      totalTokens: 0,
    });
    setGeminiSessionUsage({
      requests: 0,
      promptTokens: 0,
      responseTokens: 0,
      thoughtTokens: 0,
      cachedTokens: 0,
      totalTokens: 0,
    });
  }

  async function loadGeminiModels(options = {}) {
    const forceVerify = Boolean(
      options
      && typeof options === "object"
      && !("currentTarget" in options)
      && options.forceVerify,
    );
    const normalizedKey = geminiKey().trim();
    if (!normalizedKey) {
      setGeminiStatus("Enter a Gemini API key.");
      setGeminiStatusTone("bad");
      return false;
    }

    setGeminiModelsLoading(true);
    setGeminiStatus(
      forceVerify
        ? "Checking which Gemini models work with your key..."
        : "Loading supported Gemini models...",
    );
    setGeminiStatusTone("");
    try {
      const models = await listGeminiModels(normalizedKey, {
        verify: true,
        forceVerify,
      });
      setGeminiModels(models);

      if (!models.length) {
        setGeminiStatus(
          "No supported Gemini 3/4 chat models responded for this key. Check your AI Studio key or quota.",
        );
        setGeminiStatusTone("bad");
        return false;
      }

      const availableIds = models.map((model) => model.id);
      let activeId = geminiModel();
      if (!availableIds.includes(activeId)) {
        activeId = availableIds[0];
        setGeminiModel(activeId);
      }

      setGeminiStatus(
        `Verified ${models.length} supported model${models.length === 1 ? "" : "s"} · ${activeId}`,
      );
      setGeminiStatusTone("ok");
      return true;
    } catch (error) {
      setGeminiModels([]);
      setGeminiStatus(`Could not load Gemini models: ${error.message}`);
      setGeminiStatusTone("bad");
      return false;
    } finally {
      setGeminiModelsLoading(false);
    }
  }

  async function runGeminiPrompt(prompt, history = []) {
    const normalizedKey = geminiKey().trim();
    if (!jobResults().length) {
      setGeminiStatus("Run a stock analysis before asking Gemini.");
      setGeminiStatusTone("bad");
      return false;
    }
    if (!normalizedKey) {
      setGeminiStatus("Enter a Gemini API key in Settings.");
      setGeminiStatusTone("bad");
      return false;
    }
    if (!prompt.trim()) {
      setGeminiStatus("Enter a prompt.");
      setGeminiStatusTone("bad");
      return false;
    }

    let activeModel = geminiModel();
    if (!activeModel || !isSupportedGeminiModelId(activeModel)) {
      activeModel = geminiModels()[0]?.id || DEFAULT_GEMINI_MODEL;
      setGeminiModel(activeModel);
    }

    setGeminiGenerating(true);
    setGeminiAnswer("");
    setGeminiSources([]);
    setGeminiStatus(`Generating with ${activeModel}...`);
    setGeminiStatusTone("");
    try {
      let response;
      try {
        response = await generateGeminiContent(
          normalizedKey,
          activeModel,
          prompt,
          history,
        );
      } catch (firstError) {
        if (!isGeminiModelUnavailableError(firstError)) {
          throw firstError;
        }

        markGeminiModelUnavailable(normalizedKey, activeModel);
        let remaining = geminiModels().filter((model) => model.id !== activeModel);
        setGeminiModels(remaining);

        if (!remaining.length) {
          const verified = await listGeminiModels(normalizedKey, {
            verify: true,
            forceVerify: true,
          });
          remaining = verified.filter((model) => model.id !== activeModel);
          setGeminiModels(remaining);
        }

        const fallbackModel = remaining[0]?.id;
        if (!fallbackModel) {
          throw firstError;
        }

        const unavailableModel = activeModel;
        activeModel = fallbackModel;
        setGeminiModel(activeModel);
        setGeminiStatus(
          `${unavailableModel} is unavailable for this key · retrying with ${activeModel}...`,
        );
        response = await generateGeminiContent(
          normalizedKey,
          activeModel,
          prompt,
          history,
        );
      }

      const answer = extractGeminiAnswer(response);
      if (!answer) {
        throw new Error("The selected model returned no text.");
      }

      const sources = extractGeminiSources(response);
      setGeminiAnswer(answer);
      setGeminiSources(sources);

      const usage = response.usageMetadata || {};
      const lastUsage = {
        promptTokens: Number(usage.promptTokenCount || 0),
        responseTokens: Number(usage.candidatesTokenCount || 0),
        thoughtTokens: Number(usage.thoughtsTokenCount || 0),
        cachedTokens: Number(usage.cachedContentTokenCount || 0),
        totalTokens: Number(
          usage.totalTokenCount
          || ((usage.promptTokenCount || 0) + (usage.candidatesTokenCount || 0) + (usage.thoughtsTokenCount || 0)),
        ),
      };
      setGeminiUsage(lastUsage);
      setGeminiSessionUsage((current) => ({
        requests: current.requests + 1,
        promptTokens: current.promptTokens + lastUsage.promptTokens,
        responseTokens: current.responseTokens + lastUsage.responseTokens,
        thoughtTokens: current.thoughtTokens + lastUsage.thoughtTokens,
        cachedTokens: current.cachedTokens + lastUsage.cachedTokens,
        totalTokens: current.totalTokens + lastUsage.totalTokens,
      }));
      setGeminiStatus(
        response.groundingFallback
          ? `Response ready · ${activeModel} (without live web search)`
          : `Response ready · ${activeModel}`,
      );
      setGeminiStatusTone("ok");
      return {
        answer,
        sources,
        usage: lastUsage,
      };
    } catch (error) {
      setGeminiStatus(`Gemini request failed: ${error.message}`);
      setGeminiStatusTone("bad");
      return false;
    } finally {
      setGeminiGenerating(false);
    }
  }

  function resetGeminiSessionUsage() {
    setGeminiUsage({
      promptTokens: 0,
      responseTokens: 0,
      thoughtTokens: 0,
      cachedTokens: 0,
      totalTokens: 0,
    });
    setGeminiSessionUsage({
      requests: 0,
      promptTokens: 0,
      responseTokens: 0,
      thoughtTokens: 0,
      cachedTokens: 0,
      totalTokens: 0,
    });
  }

  async function sendChatMessage() {
    const message = chatInput().trim();
    if (!message) {
      setGeminiStatus("Enter a message.");
      setGeminiStatusTone("bad");
      return false;
    }
    if (!geminiKey().trim()) {
      setGeminiStatus("Enter a Gemini API key in Settings.");
      setGeminiStatusTone("bad");
      return false;
    }

    let chat = activeChat();
    if (!chat) {
      newChat();
      chat = activeChat();
    }

    const snapshotsBeforeSend = chats();
    const hasAssistantReply = chat.messages.some((item) => item.role === "assistant");
    const now = new Date().toISOString();
    const userMessage = {
      id: globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`,
      role: "user",
      text: message,
      createdAt: now,
    };
    const withUser = chats().map((item) =>
      item.id === chat.id
        ? {
            ...item,
            title: item.messages.length === 0 ? message.slice(0, 48) : item.title,
            updatedAt: now,
            messages: [...item.messages, userMessage],
          }
        : item,
    );
    persistChats(withUser);

    const history = chat.messages.map((item) => ({
      role: item.role,
      text: item.text,
    }));
    const prompt = !hasAssistantReply
      ? `${buildStockPrompt()}\n\nUser question:\n${message}`
      : message;

    const result = await runGeminiPrompt(prompt, history);
    if (!result) {
      persistChats(snapshotsBeforeSend);
      return false;
    }

    const assistantMessage = {
      id: globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`,
      role: "assistant",
      text: result.answer,
      sources: result.sources,
      usage: result.usage,
      createdAt: new Date().toISOString(),
    };
    const withAssistant = chats().map((item) =>
      item.id === chat.id
        ? {
            ...item,
            updatedAt: assistantMessage.createdAt,
            messages: [...item.messages, assistantMessage],
          }
        : item,
    );
    persistChats(withAssistant);
    setChatInput("");
    return true;
  }

  async function refreshJobs() {
    if (!connected()) return [];
    try {
      const list = await apiRequest(key().trim(), "/jobs?limit=5");
      setJobs(list);
      return list;
    } catch (error) {
      setJobs([]);
      setSettingsHint(`Could not load jobs: ${error.message}`);
      setSettingsHintTone("bad");
      return [];
    }
  }

  async function openJob(jobId) {
    try {
      const job = await apiRequest(key().trim(), `/jobs/${jobId}`);
      setSymbol(job.symbol);
      setAnalysisType(job.type);
      setRunStatus(job.status);
      setRunStatusTone(job.status === "succeeded" ? "up" : job.status === "failed" ? "down" : "run");
      setJobError(job.error || "");
      setJobResults(job.results || []);
      return true;
    } catch (error) {
      setRunHint(`Could not load job: ${error.message}`);
      setRunHintTone("bad");
      return false;
    }
  }

  async function waitForJob(jobId, startedAt) {
    for (;;) {
      const job = await apiRequest(key().trim(), `/jobs/${jobId}`);
      if (job.status === "succeeded" || job.status === "failed") return job;
      const seconds = Math.round((Date.now() - startedAt) / 1000);
      setRunStatus(`${job.status} · ${seconds}s`);
      setRunStatusTone("run");
      await new Promise((resolve) => setTimeout(resolve, POLL_MS));
    }
  }

  async function runAnalysis(event) {
    event?.preventDefault();
    const normalized = symbol().trim().toUpperCase();
    if (!symbols().includes(normalized)) {
      setRunHint(`"${normalized || "Symbol"}" is not in the available list.`);
      setRunHintTone("bad");
      return;
    }
    setRunHint("");
    setJobResults([]);
    setJobError("");
    setRunStatus("queued");
    setRunStatusTone("run");
    const startedAt = Date.now();
    try {
      const accepted = await apiRequest(key().trim(), "/jobs", {
        method: "POST",
        body: JSON.stringify({ type: analysisType(), symbol: normalized }),
      });
      const job = await waitForJob(accepted.id, startedAt);
      const seconds = Math.round((Date.now() - startedAt) / 1000);
      setRunStatus(job.status === "succeeded" ? `done in ${seconds}s` : `failed after ${seconds}s`);
      setRunStatusTone(job.status === "succeeded" ? "up" : "down");
      setJobError(job.error || "");
      setJobResults(job.results || []);
    } catch (error) {
      setRunStatus("error");
      setRunStatusTone("down");
      setRunHint(error.message);
      setRunHintTone("bad");
    }
  }

  async function addStock(event) {
    event?.preventDefault();
    const normalized = newSymbol().trim().toUpperCase();
    if (!normalized) {
      setAddHint("Enter an NSE symbol.");
      setAddHintTone("bad");
      return;
    }
    setAddHint(`Fetching ${normalized} from Yahoo Finance...`);
    setAddHintTone("");
    try {
      const stock = await apiRequest(key().trim(), "/stocks", {
        method: "POST",
        body: JSON.stringify({ symbol: normalized }),
      });
      setSymbols((current) => [...new Set([...current, stock.symbol])].sort());
      setSymbol(stock.symbol);
      setNewSymbol("");
      setAddHint(`Added ${stock.symbol}: ${stock.bars} bars, ${stock.first} to ${stock.last}.`);
      setAddHintTone("ok");
    } catch (error) {
      if (error.status === 409) {
        setSymbols((current) => [...new Set([...current, normalized])].sort());
        setSymbol(normalized);
        setAddHint(`${normalized} is already available and selected.`);
        setAddHintTone("ok");
      } else {
        setAddHint(error.message);
        setAddHintTone("bad");
      }
    }
  }

  async function refreshMarketData() {
    setRunHint("Starting market data refresh...");
    setRunHintTone("");
    try {
      const accepted = await apiRequest(key().trim(), "/refresh", { method: "POST" });
      const job = await waitForJob(accepted.id, Date.now());
      if (job.status === "succeeded") {
        const result = job.results?.[0]?.data;
        const updated = result?.updated?.length ?? 0;
        setRunHint(`Refresh complete · ${updated} symbols updated.`);
        setRunHintTone("ok");
      } else {
        setRunHint(`Refresh failed: ${job.error || "Unknown error"}`);
        setRunHintTone("bad");
      }
    } catch (error) {
      setRunHint(`Refresh failed: ${error.message}`);
      setRunHintTone("bad");
    }
  }


  return {
    key, setKey, showKey, setShowKey,
    endpoint, setEndpoint,
    connected, symbols, symbol, setSymbol, analysisType, setAnalysisType,
    newSymbol, setNewSymbol, runStatus, runStatusTone, runHint, runHintTone,
    addHint, addHintTone, settingsHint, settingsHintTone,
    jobs, jobResults, jobError,
    geminiKey, setGeminiKey, showGeminiKey, setShowGeminiKey,
    geminiModels, geminiModel, setGeminiModel, geminiModelsLoading,
    geminiGenerating, geminiStatus, geminiStatusTone, geminiAnswer, geminiSources,
    geminiUsage, geminiSessionUsage, resetGeminiSessionUsage,
    promptSuffix, setPromptSuffix, resetPromptSuffix,
    chats, activeChatId, activeChat, setActiveChatId,
    chatInput, setChatInput, newChat, deleteChat, deleteMessage, sendChatMessage,
    connect, disconnect, refreshJobs, openJob, runAnalysis, addStock,
    refreshMarketData, openActivityPlaceholder: true,
    loadGeminiModels, runGeminiPrompt,
  };
}
