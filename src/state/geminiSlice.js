import { createSignal } from "solid-js";
import {
  buildNewsPromptBlock,
  DEFAULT_GEMINI_MODEL,
  extractGeminiAnswer,
  extractGeminiSources,
  generateGeminiContent,
  isGeminiModelUnavailableError,
  isSupportedGeminiModelId,
  listGeminiModels,
  markGeminiModelUnavailable,
} from "../api/geminiClient.js";
import {
  ACTIVE_CHAT_STORAGE,
  CHAT_HISTORY_STORAGE,
  DEFAULT_AGENT_PROMPT_SUFFIX,
  GEMINI_KEY_STORAGE,
  GEMINI_MODEL_STORAGE,
  PROMPT_SUFFIX_STORAGE,
  readInitialGeminiModel,
  readJsonList,
  readStoredValue,
  writeJsonList,
  writeStoredValue,
} from "./storage.js";

export function createGeminiSlice(deps) {
  const {
    primaryReport,
    analysisType,
    jobResults,
    monitorData,
    scannerData,
    hasActiveOutput,
    fetchNews,
  } = deps;

  const [geminiKey, setGeminiKeySignal] = createSignal(readStoredValue(GEMINI_KEY_STORAGE));
  const [showGeminiKey, setShowGeminiKey] = createSignal(false);
  const [geminiModels, setGeminiModels] = createSignal([]);
  const [geminiModel, setGeminiModelSignal] = createSignal(readInitialGeminiModel());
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
  const [chats, setChats] = createSignal(readJsonList(CHAT_HISTORY_STORAGE));
  const [activeChatId, setActiveChatIdSignal] = createSignal(readStoredValue(ACTIVE_CHAT_STORAGE));
  const [chatInput, setChatInput] = createSignal("");
  const [promptSuffix, setPromptSuffixSignal] = createSignal(
    readStoredValue(PROMPT_SUFFIX_STORAGE) || DEFAULT_AGENT_PROMPT_SUFFIX,
  );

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
    writeJsonList(CHAT_HISTORY_STORAGE, nextChats);
  }

  function setActiveChatId(chatId) {
    setActiveChatIdSignal(chatId);
    writeStoredValue(ACTIVE_CHAT_STORAGE, chatId || "");
  }

  function activeChat() {
    return chats().find((chat) => chat.id === activeChatId()) || null;
  }

  function contextSymbol() {
    if (analysisType() === "monitor") return monitorData()?.symbol || "";
    if (analysisType() === "scanner" || primaryReport()?.kind === "refresh") return "";
    return primaryReport()?.symbol || "";
  }

  function contextType() {
    return primaryReport()?.kind || analysisType();
  }

  function newChat() {
    const now = new Date().toISOString();
    const chat = {
      id: globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`,
      title: contextSymbol() ? `${contextSymbol()} review` : "New chat",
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
    const payload =
      analysisType() === "monitor" && monitorData()
        ? {
            symbol: monitorData().symbol,
            analysis_type: "monitor",
            monitor: {
              generated_at: monitorData().generated_at,
              feed_status: monitorData().feed_status,
              lag_seconds: monitorData().lag_seconds,
              data_source: monitorData().data_source,
              degraded_reasons: monitorData().degraded_reasons,
              session_date: monitorData().session_date,
              last_bar_time: monitorData().last_bar_time,
              granularity: monitorData().granularity,
              micro: monitorData().micro,
              levels: monitorData().levels,
              forecast: monitorData().forecast,
              entry_radar: monitorData().entry_radar,
              position_advisor: monitorData().position_advisor,
            },
          }
        : analysisType() === "scanner" && scannerData?.()
          ? {
              analysis_type: "scanner",
              category: scannerData().category,
              generated_at: scannerData().generated_at,
              market_open: scannerData().market_open,
              filters: scannerData().filters,
              top_picks: scannerData().top_picks,
              movers: (scannerData().items || []).slice(0, 12),
            }
          : {
              symbol: contextSymbol(),
              analysis_type: contextType(),
              results: jobResults(),
            };
    let json = JSON.stringify(payload, null, 2);
    if (json.length > 16000 && payload.results && primaryReport()) {
      const { pattern, candles, path, ...decision } = primaryReport();
      json = JSON.stringify({
        symbol: payload.symbol,
        analysis_type: payload.analysis_type,
        report: decision,
        omitted: "Secondary scripts, historical paths and candles",
      }, null, 2);
    }
    return [
      "Stock-analysis response:",
      json,
      "",
      "Prompt instructions:",
      suffixOverride || promptSuffix(),
    ].join("\n");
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

  function resetGeminiOnDisconnect() {
    setGeminiKey("");
    setShowGeminiKey(false);
    setGeminiModels([]);
    setGeminiModel(DEFAULT_GEMINI_MODEL);
    setGeminiAnswer("");
    setGeminiSources([]);
    setGeminiStatus("");
    setGeminiStatusTone("");
    resetGeminiSessionUsage();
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
        `Verified ${models.length} supported model${models.length === 1 ? "" : "s"} (${activeId})`,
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

  async function runGeminiPrompt(prompt, history = [], newsSymbol = "") {
    const normalizedKey = geminiKey().trim();
    if (!hasActiveOutput()) {
      setGeminiStatus("Run a stock analysis or live monitor before asking Gemini.");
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
      if (newsSymbol) {
        try {
          const news = await fetchNews(newsSymbol);
          prompt = `${prompt}\n\n${buildNewsPromptBlock(news)}`;
        } catch (error) {
          if (error.name === "AbortError") return false;
          setGeminiStatus(`News lookup failed: ${error.message}`);
          setGeminiStatusTone("bad");
          return false;
        }
      }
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
          `${unavailableModel} unavailable for this key; retrying with ${activeModel}...`,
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
      setGeminiStatus(`Response ready via ${activeModel}`);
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

  async function sendChatMessage() {
    if (geminiGenerating()) return false;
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

    const context = `${contextType()}:${contextSymbol()}`;
    const history = chat.messages.filter((item) => (item.context || chat.context) === context);
    const hasAssistantReply = history.some((item) => item.role === "assistant");
    const newsSymbol = hasAssistantReply ? "" : contextSymbol();
    const prompt = `${buildStockPrompt()}\n\nUser question:\n${message}`;
    const now = new Date().toISOString();
    const userMessage = {
      id: globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`,
      role: "user",
      context,
      text: message,
      createdAt: now,
    };
    const withUser = chats().map((item) =>
      item.id === chat.id
        ? {
            ...item,
            context,
            title: item.messages.length === 0 ? message.slice(0, 48) : item.title,
            updatedAt: now,
            messages: [...item.messages, userMessage],
          }
        : item,
    );
    persistChats(withUser);

    const result = await runGeminiPrompt(prompt, history, newsSymbol);
    if (!result) {
      deleteMessage(chat.id, userMessage.id);
      if (activeChatId() === chat.id && !chatInput()) setChatInput(message);
      return false;
    }

    const assistantMessage = {
      id: globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`,
      role: "assistant",
      context,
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
    if (activeChatId() === chat.id && chatInput().trim() === message) setChatInput("");
    return true;
  }

  return {
    geminiKey,
    setGeminiKey,
    showGeminiKey,
    setShowGeminiKey,
    geminiModels,
    geminiModel,
    setGeminiModel,
    geminiModelsLoading,
    geminiGenerating,
    geminiStatus,
    geminiStatusTone,
    geminiAnswer,
    geminiSources,
    geminiUsage,
    geminiSessionUsage,
    resetGeminiSessionUsage,
    resetGeminiOnDisconnect,
    promptSuffix,
    setPromptSuffix,
    resetPromptSuffix,
    chats,
    activeChatId,
    activeChat,
    setActiveChatId,
    chatInput,
    setChatInput,
    newChat,
    deleteChat,
    deleteMessage,
    contextSymbol,
    contextType,
    buildStockPrompt,
    loadGeminiModels,
    runGeminiPrompt,
    sendChatMessage,
  };
}
