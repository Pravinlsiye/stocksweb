import { createMemo, createSignal } from "solid-js";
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
} from "../api.js";
import { isUrgentMonitorAction, monitorActionTone, num } from "../utils/format.js";

const POLL_MS = 2000;
const DEFAULT_MONITOR_INTERVAL_SEC = 10;
const DEFAULT_DOCUMENT_TITLE = "StocksWeb";
const STOCKS_KEY_STORAGE = "stocksapi.key";
const STOCKS_ENDPOINT_STORAGE = "stocksapi.endpoint";
const GEMINI_KEY_STORAGE = "gemini.key";
const GEMINI_MODEL_STORAGE = "gemini.model";
const PROMPT_SUFFIX_STORAGE = "agent.promptSuffix";
const CHAT_HISTORY_STORAGE = "gemini.chatHistory";
const ACTIVE_CHAT_STORAGE = "gemini.activeChat";
const THEME_STORAGE = "stocksweb.theme";
const RECENT_SYMBOLS_STORAGE = "stocksweb.recentSymbols";
const TRACKED_POSITIONS_STORAGE = "stocksweb.trackedPositions";
const MONITOR_SOUND_STORAGE = "stocksweb.monitorSound";

function playMonitorChime(alertTone) {
  try {
    const AudioCtx = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const freqs = alertTone === "down" ? [620, 440] : [540, 720];
    freqs.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + idx * 0.12);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.12);
      gain.gain.exponentialRampToValueAtTime(0.08, now + idx * 0.12 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.12 + 0.11);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.12);
      osc.stop(now + idx * 0.12 + 0.12);
    });
    globalThis.setTimeout(() => {
      void ctx.close?.();
    }, 450);
  } catch {
    // Web Audio may be blocked prior to user gesture.
  }
}

export const DEFAULT_QUICK_SYMBOLS = [
  "NIFTY 50",
  "NIFTY BANK",
  "RELIANCE",
  "TCS",
  "HDFCBANK",
  "ADANIGREEN",
];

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
    return globalThis.localStorage?.getItem(key) || "";
  } catch {
    return "";
  }
}

function writeStoredValue(key, value) {
  try {
    if (value) {
      globalThis.localStorage?.setItem(key, value);
    } else {
      globalThis.localStorage?.removeItem(key);
    }
  } catch {
    // Storage may be unavailable in private or restricted browser contexts.
  }
}

function readJsonList(key) {
  try {
    const value = JSON.parse(globalThis.localStorage?.getItem(key) || "[]");
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

function writeJsonList(key, items) {
  try {
    globalThis.localStorage?.setItem(key, JSON.stringify(items));
  } catch {
    // Storage may be unavailable in private or restricted browser contexts.
  }
}

function readJsonObject(key) {
  try {
    const value = JSON.parse(globalThis.localStorage?.getItem(key) || "{}");
    return value && typeof value === "object" && !Array.isArray(value) ? value : {};
  } catch {
    return {};
  }
}

function writeJsonObject(key, obj) {
  try {
    globalThis.localStorage?.setItem(key, JSON.stringify(obj));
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

function readInitialTheme() {
  const stored = readStoredValue(THEME_STORAGE);
  return stored === "light" || stored === "dark" ? stored : "auto";
}

export function applyDocumentTheme(theme) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  if (theme === "light" || theme === "dark") {
    root.setAttribute("data-theme", theme);
  } else {
    root.removeAttribute("data-theme");
  }
}

export function createStocksState() {
  const initialTheme = readInitialTheme();
  applyDocumentTheme(initialTheme);

  const [theme, setThemeSignal] = createSignal(initialTheme);
  const [key, setKeySignal] = createSignal(readStoredValue(STOCKS_KEY_STORAGE));
  const [endpoint, setEndpointSignal] = createSignal(
    readStoredValue(STOCKS_ENDPOINT_STORAGE) || getStocksApiBaseUrl(),
  );
  const [showKey, setShowKey] = createSignal(false);
  const [connected, setConnected] = createSignal(false);
  const [marketStatus, setMarketStatus] = createSignal("");
  const [symbols, setSymbols] = createSignal([]);
  const [stockCatalog, setStockCatalog] = createSignal({});
  const [recentSymbols, setRecentSymbols] = createSignal(readJsonList(RECENT_SYMBOLS_STORAGE));
  const [symbol, setSymbol] = createSignal("");
  const [analysisType, setAnalysisType] = createSignal("intraday");
  const [newSymbol, setNewSymbol] = createSignal("");
  const [isRunning, setIsRunning] = createSignal(false);
  const [isRefreshing, setIsRefreshing] = createSignal(false);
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
  const [monitorData, setMonitorData] = createSignal(null);
  const [monitorIntervalSec, setMonitorIntervalSecSignal] = createSignal(DEFAULT_MONITOR_INTERVAL_SEC);
  const [monitorPausedReason, setMonitorPausedReason] = createSignal("");
  const [monitorEvents, setMonitorEvents] = createSignal([]);
  const [monitorRefreshError, setMonitorRefreshError] = createSignal("");
  const [lastMonitorSuccessAt, setLastMonitorSuccessAt] = createSignal("");
  const [urgentMonitorAlert, setUrgentMonitorAlert] = createSignal(null);
  const [monitorSoundEnabled, setMonitorSoundEnabledSignal] = createSignal(
    readStoredValue(MONITOR_SOUND_STORAGE) === "1",
  );
  const [trackedPositions, setTrackedPositions] = createSignal(readJsonObject(TRACKED_POSITIONS_STORAGE));
  let monitorTimerId = null;
  let monitorLoopActive = false;
  let monitorAbortController = null;
  let monitorRequestSeq = 0;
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
  const [activeChatId, setActiveChatIdSignal] = createSignal(
    readStoredValue(ACTIVE_CHAT_STORAGE),
  );
  const [chatInput, setChatInput] = createSignal("");
  const [promptSuffix, setPromptSuffixSignal] = createSignal(
    readStoredValue(PROMPT_SUFFIX_STORAGE) || DEFAULT_AGENT_PROMPT_SUFFIX,
  );

  const selectedStockMeta = createMemo(() => {
    const current = symbol().trim().toUpperCase();
    return current ? stockCatalog()[current] || null : null;
  });

  const activeTrackedPosition = createMemo(() => {
    const current = (monitorData()?.symbol || symbol()).trim().toUpperCase();
    return current ? trackedPositions()[current] || null : null;
  });

  const hasActiveOutput = createMemo(() =>
    analysisType() === "monitor"
      ? Boolean(monitorData())
      : jobResults().length > 0,
  );

  const quickSymbols = createMemo(() => {
    const available = new Set(symbols());
    if (!available.size) return [];
    const ordered = [...recentSymbols(), ...DEFAULT_QUICK_SYMBOLS, ...symbols()];
    const picked = [];
    for (const candidate of ordered) {
      if (available.has(candidate) && !picked.includes(candidate)) {
        picked.push(candidate);
      }
      if (picked.length >= 7) break;
    }
    return picked;
  });

  function setTheme(nextTheme) {
    const normalized = nextTheme === "light" || nextTheme === "dark" ? nextTheme : "auto";
    setThemeSignal(normalized);
    writeStoredValue(THEME_STORAGE, normalized === "auto" ? "" : normalized);
    applyDocumentTheme(normalized);
  }

  function cycleTheme() {
    const order = ["auto", "light", "dark"];
    const next = order[(order.indexOf(theme()) + 1) % order.length];
    setTheme(next);
  }

  function rememberSymbol(sym) {
    const clean = String(sym || "").trim().toUpperCase();
    if (!clean) return;
    const next = [clean, ...recentSymbols().filter((item) => item !== clean)].slice(0, 6);
    setRecentSymbols(next);
    writeJsonList(RECENT_SYMBOLS_STORAGE, next);
  }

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
    writeJsonList(CHAT_HISTORY_STORAGE, nextChats);
  }

  function setActiveChatId(chatId) {
    setActiveChatIdSignal(chatId);
    writeStoredValue(ACTIVE_CHAT_STORAGE, chatId || "");
  }

  function activeChat() {
    return chats().find((chat) => chat.id === activeChatId()) || null;
  }

  function newChat() {
    const now = new Date().toISOString();
    const chat = {
      id: globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`,
      title: symbol() ? `${symbol()} review` : "New chat",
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
        : {
            symbol: symbol(),
            analysis_type: analysisType(),
            results: jobResults(),
          };
    return [
      "Stock-analysis response:",
      JSON.stringify(payload, null, 2).slice(0, 16000),
      "",
      "Prompt instructions:",
      suffixOverride || promptSuffix(),
    ].join("\n");
  }

  async function refreshCatalog(apiKey = key().trim()) {
    if (!apiKey) return;
    try {
      const entries = await apiRequest(apiKey, "/stocks");
      if (Array.isArray(entries)) {
        const map = {};
        for (const item of entries) {
          if (item?.symbol) map[item.symbol] = item;
        }
        setStockCatalog(map);
      }
    } catch {
      // Older API deployments may not expose GET /stocks yet.
    }
  }

  async function refreshHealth() {
    try {
      const response = await fetch(`${getStocksApiBaseUrl()}/health`, { cache: "no-store" });
      if (!response.ok) return;
      const info = await response.json();
      if (info?.market_status) setMarketStatus(info.market_status);
    } catch {
      // Ignore transient health check errors.
    }
  }

  async function connect(event) {
    event?.preventDefault();
    const trimmedKey = key().trim();
    if (!trimmedKey) {
      setSettingsHint("Enter the Stocks API key.");
      setSettingsHintTone("bad");
      return false;
    }
    setSettingsHint("Checking the API endpoint...");
    setSettingsHintTone("");
    try {
      const list = await apiRequest(trimmedKey, "/symbols");
      setSymbols(list);
      setConnected(true);
      if (!symbol() && list.length) {
        const preferred = recentSymbols().find((item) => list.includes(item))
          || DEFAULT_QUICK_SYMBOLS.find((item) => list.includes(item))
          || list[0];
        setSymbol(preferred);
      }
      setRunHint("");
      setSettingsHint("Connected.");
      setSettingsHintTone("ok");
      void refreshCatalog(trimmedKey);
      void refreshHealth();
      void refreshJobs(trimmedKey);
      return true;
    } catch (error) {
      setConnected(false);
      setSettingsHint(`Could not connect: ${error.message}`);
      setSettingsHintTone("bad");
      return false;
    }
  }

  function clearMonitorTimer() {
    if (monitorTimerId !== null) {
      globalThis.clearTimeout(monitorTimerId);
      monitorTimerId = null;
    }
  }

  function abortMonitorRequest() {
    if (monitorAbortController) {
      try {
        monitorAbortController.abort();
      } catch {
        // Ignore abort errors on already-settled controllers.
      }
      monitorAbortController = null;
    }
  }

  function resetDocumentTitle() {
    if (typeof document !== "undefined") {
      document.title = DEFAULT_DOCUMENT_TITLE;
    }
  }

  function updateMonitorDocumentTitle(rep) {
    if (typeof document === "undefined" || !rep) return;
    const call = rep.position_advisor?.exit_action || rep.entry_radar?.action || "";
    const ltpStr = rep.micro?.ltp ? `₹${num(rep.micro.ltp)}` : "";
    if (isUrgentMonitorAction(call)) {
      document.title = `[${call}] ${rep.symbol} ${ltpStr} - ${DEFAULT_DOCUMENT_TITLE}`;
    } else {
      document.title = `${rep.symbol} ${ltpStr} (${call || "Monitor"}) - ${DEFAULT_DOCUMENT_TITLE}`;
    }
  }

  function stopMonitorLoop() {
    monitorLoopActive = false;
    monitorRequestSeq += 1;
    abortMonitorRequest();
    clearMonitorTimer();
    setMonitorPausedReason("");
    setMonitorRefreshError("");
    setUrgentMonitorAlert(null);
    resetDocumentTitle();
  }

  function setMonitorSoundEnabled(enabled) {
    const clean = Boolean(enabled);
    setMonitorSoundEnabledSignal(clean);
    writeStoredValue(MONITOR_SOUND_STORAGE, clean ? "1" : "0");
    if (clean) {
      playMonitorChime("up");
    }
  }

  function setAnalysisMode(nextMode) {
    if (nextMode !== "monitor") {
      stopMonitorLoop();
    }
    setAnalysisType(nextMode);
  }

  function emitUrgentTransition(tag, message, alertTone, stamp) {
    setUrgentMonitorAlert({
      tag,
      text: message,
      tone: alertTone || "warn",
      time: stamp,
    });
    if (monitorSoundEnabled()) {
      playMonitorChime(alertTone);
    }
  }

  function recordMonitorTransitions(prev, next) {
    if (!next) return;
    const stamp = next.last_bar_time || new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    const additions = [];
    updateMonitorDocumentTitle(next);

    if (!prev || prev.symbol !== next.symbol) {
      const initialCall = next.position_advisor?.exit_action || next.entry_radar?.action || "SNAPSHOT";
      additions.push({
        time: stamp,
        tag: initialCall,
        tone: monitorActionTone(initialCall) || "neutral",
        text: `Monitoring ${next.symbol} at ₹${num(next.micro?.ltp)} (${next.granularity} bars).`,
      });
      setMonitorEvents(additions);
      if (isUrgentMonitorAction(initialCall)) {
        setUrgentMonitorAlert({
          tag: initialCall,
          text: `${next.symbol}: ${initialCall} at ₹${num(next.micro?.ltp)}`,
          tone: monitorActionTone(initialCall) || "warn",
          time: stamp,
        });
      } else {
        setUrgentMonitorAlert(null);
      }
      return;
    }

    if (prev.entry_radar?.action !== next.entry_radar?.action) {
      const nextAct = next.entry_radar?.action;
      const actTone = monitorActionTone(nextAct) || "neutral";
      const msg = `Entry Radar shifted from ${prev.entry_radar?.action} to ${nextAct} (@ ₹${num(next.micro?.ltp)}).`;
      additions.push({
        time: stamp,
        tag: nextAct,
        tone: actTone,
        text: msg,
      });
      if (!next.position_advisor && isUrgentMonitorAction(nextAct)) {
        emitUrgentTransition(nextAct, `${next.symbol}: ${msg}`, actTone, stamp);
      }
    }

    if (prev.micro?.supertrend_1m !== next.micro?.supertrend_1m) {
      const bull = next.micro?.supertrend_1m === "BULL";
      additions.push({
        time: stamp,
        tag: `1M ${next.micro?.supertrend_1m}`,
        tone: bull ? "up" : "down",
        text: `Closed-bar 1m Supertrend flipped ${next.micro?.supertrend_1m} at ₹${num(next.micro?.ltp)}.`,
      });
    }

    if (next.micro?.vwap && prev.micro?.vwap) {
      const wasAbove = prev.micro.ltp >= prev.micro.vwap;
      const isAbove = next.micro.ltp >= next.micro.vwap;
      if (wasAbove !== isAbove) {
        additions.push({
          time: stamp,
          tag: isAbove ? "VWAP RECLAIM" : "VWAP LOST",
          tone: isAbove ? "up" : "down",
          text: `Price ${isAbove ? "reclaimed" : "dropped below"} session VWAP (₹${num(next.micro.vwap)}).`,
        });
      }
    }

    const prevExit = prev.position_advisor?.exit_action;
    const nextExit = next.position_advisor?.exit_action;
    if (nextExit && prevExit !== nextExit) {
      const exitTone = monitorActionTone(nextExit) || "neutral";
      const msg = prevExit
        ? `Position call changed from ${prevExit} to ${nextExit} (Trail SL ₹${num(next.position_advisor?.trailing_sl)}).`
        : `Position active: ${nextExit} (Trail SL ₹${num(next.position_advisor?.trailing_sl)}).`;
      additions.push({
        time: stamp,
        tag: nextExit,
        tone: exitTone,
        text: msg,
      });
      if (isUrgentMonitorAction(nextExit)) {
        emitUrgentTransition(nextExit, `${next.symbol}: ${msg}`, exitTone, stamp);
      }
    }

    if (additions.length) {
      setMonitorEvents((current) => [...additions, ...current].slice(0, 12));
    }
  }

  function scheduleNextMonitorTick() {
    clearMonitorTimer();
    if (!monitorLoopActive || analysisType() !== "monitor") return;
    const sec = monitorIntervalSec();
    if (sec <= 0) {
      setMonitorPausedReason("manual");
      return;
    }
    if (typeof document !== "undefined" && document.hidden) {
      setMonitorPausedReason("tab-hidden");
      return;
    }
    const latest = monitorData();
    if (latest && !latest.market_open && !monitorRefreshError()) {
      setMonitorPausedReason("market-closed");
      return;
    }
    setMonitorPausedReason("");
    monitorTimerId = globalThis.setTimeout(() => {
      void fetchMonitorSnapshot();
    }, sec * 1000);
  }

  async function fetchMonitorSnapshot(options = {}) {
    const { overrideSymbol, overridePosition } = options;
    const normalized = (overrideSymbol || symbol()).trim().toUpperCase();
    if (!symbols().includes(normalized)) {
      setRunHint(`"${normalized || "Symbol"}" is not in the available list.`);
      setRunHintTone("bad");
      return false;
    }

    clearMonitorTimer();
    abortMonitorRequest();
    const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    monitorAbortController = controller;
    const reqSeq = ++monitorRequestSeq;

    rememberSymbol(normalized);
    setRunHint("");
    setJobError("");
    setIsRunning(true);
    setRunStatus(monitorData()?.symbol === normalized ? "updating" : "monitoring");
    setRunStatusTone("run");

    const pos =
      overridePosition !== undefined
        ? overridePosition
        : trackedPositions()[normalized] || null;

    const startedAt = Date.now();
    try {
      const report = await apiRequest(key().trim(), "/monitor", {
        method: "POST",
        signal: controller?.signal,
        body: JSON.stringify({
          symbol: normalized,
          quantity: pos?.quantity || 100,
          position: pos
            ? {
                side: pos.side,
                entry_price: pos.entry_price,
                quantity: pos.quantity || 100,
                tracked_at: pos.tracked_at || null,
                initial_sl: pos.initial_sl || null,
              }
            : null,
        }),
      });
      if (
        reqSeq !== monitorRequestSeq
        || analysisType() !== "monitor"
        || symbol().trim().toUpperCase() !== normalized
      ) {
        return false;
      }
      const prev = monitorData();
      setMonitorData(report);
      setMonitorRefreshError("");
      setLastMonitorSuccessAt(
        new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }),
      );
      recordMonitorTransitions(prev, report);
      const elapsedSec = ((Date.now() - startedAt) / 1000).toFixed(1);
      setRunStatus(report.market_open ? `Live (${elapsedSec}s)` : `Snapshot (${elapsedSec}s)`);
      setRunStatusTone("up");
      monitorLoopActive = true;
      scheduleNextMonitorTick();
      return true;
    } catch (error) {
      if (error?.name === "AbortError" || reqSeq !== monitorRequestSeq) {
        return false;
      }
      const msg = error?.message || "Network error";
      setMonitorRefreshError(msg);
      setRunStatus("stale");
      setRunStatusTone("down");
      setRunHint(`Live refresh failed: ${msg}`);
      setRunHintTone("bad");
      if (typeof document !== "undefined" && monitorData()) {
        document.title = `[STALE FEED] ${normalized} - ${DEFAULT_DOCUMENT_TITLE}`;
      }
      if (monitorLoopActive && analysisType() === "monitor") {
        scheduleNextMonitorTick();
      }
      return false;
    } finally {
      if (reqSeq === monitorRequestSeq) {
        monitorAbortController = null;
        setIsRunning(false);
      }
    }
  }

  function setMonitorIntervalSec(nextSec) {
    const clean = Number.isFinite(nextSec) && nextSec >= 0 ? nextSec : DEFAULT_MONITOR_INTERVAL_SEC;
    setMonitorIntervalSecSignal(clean);
    if (monitorLoopActive && analysisType() === "monitor") {
      if (clean > 0 && monitorPausedReason() === "manual") {
        void fetchMonitorSnapshot();
      } else {
        scheduleNextMonitorTick();
      }
    }
  }

  function refreshMonitorNow() {
    if (analysisType() !== "monitor") setAnalysisType("monitor");
    monitorLoopActive = true;
    return fetchMonitorSnapshot();
  }

  async function trackPosition(side, entryPrice, quantity = 100, initialSl = null) {
    const sym = (monitorData()?.symbol || symbol()).trim().toUpperCase();
    if (!sym) return false;
    const cleanSide = side === "SHORT" ? "SHORT" : "LONG";
    const radar = monitorData()?.symbol === sym ? monitorData()?.entry_radar : null;
    const resolvedSl =
      Number.isFinite(Number(initialSl)) && Number(initialSl) > 0
        ? Number(initialSl)
        : (radar && radar.side === cleanSide && Number.isFinite(Number(radar.stop_loss)) ? Number(radar.stop_loss) : null);
    const record = {
      side: cleanSide,
      entry_price: Number(entryPrice),
      quantity: Math.max(1, Math.round(Number(quantity) || 100)),
      tracked_at: new Date().toISOString(),
      initial_sl: resolvedSl,
    };
    const nextMap = { ...trackedPositions(), [sym]: record };
    setTrackedPositions(nextMap);
    writeJsonObject(TRACKED_POSITIONS_STORAGE, nextMap);
    return fetchMonitorSnapshot({ overrideSymbol: sym, overridePosition: record });
  }

  async function clearTrackedPosition() {
    const sym = (monitorData()?.symbol || symbol()).trim().toUpperCase();
    if (!sym) return false;
    const nextMap = { ...trackedPositions() };
    delete nextMap[sym];
    setTrackedPositions(nextMap);
    writeJsonObject(TRACKED_POSITIONS_STORAGE, nextMap);
    return fetchMonitorSnapshot({ overrideSymbol: sym, overridePosition: null });
  }

  function handleVisibilityChange() {
    if (typeof document === "undefined") return;
    if (document.hidden) {
      if (monitorTimerId !== null) {
        clearMonitorTimer();
        setMonitorPausedReason("tab-hidden");
      }
    } else if (monitorLoopActive && analysisType() === "monitor" && monitorIntervalSec() > 0) {
      setMonitorPausedReason("");
      void fetchMonitorSnapshot({ forceFresh: false });
    }
  }

  if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", handleVisibilityChange);
  }

  function dispose() {
    stopMonitorLoop();
    if (typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    }
  }

  function disconnect() {
    stopMonitorLoop();
    setLastMonitorSuccessAt("");
    setKey("");
    setShowKey(false);
    setSymbols([]);
    setStockCatalog({});
    setMarketStatus("");
    setConnected(false);
    setJobs([]);
    setJobResults([]);
    setMonitorData(null);
    setMonitorEvents([]);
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

  async function runGeminiPrompt(prompt, history = []) {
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
      setGeminiStatus(
        response.groundingFallback
          ? `Response ready via ${activeModel} (without live web search)`
          : `Response ready via ${activeModel}`,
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

  async function refreshJobs(apiKeyOverride) {
    const activeKey = typeof apiKeyOverride === "string" ? apiKeyOverride : key().trim();
    if (!activeKey) return [];
    try {
      const list = await apiRequest(activeKey, "/jobs?limit=15");
      setJobs(list);
      return list;
    } catch {
      try {
        const fallback = await apiRequest(activeKey, "/jobs?limit=5");
        setJobs(fallback);
        return fallback;
      } catch (error) {
        setJobs([]);
        setSettingsHint(`Could not load jobs: ${error.message}`);
        setSettingsHintTone("bad");
        return [];
      }
    }
  }

  async function removeJob(jobId) {
    try {
      await apiRequest(key().trim(), `/jobs/${jobId}`, { method: "DELETE" });
      setJobs((current) => current.filter((item) => item.id !== jobId));
      return true;
    } catch (error) {
      setRunHint(`Could not remove job: ${error.message}`);
      setRunHintTone("bad");
      return false;
    }
  }

  async function openJob(jobId) {
    try {
      const job = await apiRequest(key().trim(), `/jobs/${jobId}`);
      stopMonitorLoop();
      if (job.symbol && job.symbol !== "ALL") setSymbol(job.symbol);
      if (job.type === "intraday" || job.type === "predict") setAnalysisType(job.type);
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
      setRunStatus(`${job.status} (${seconds}s)`);
      setRunStatusTone("run");
      await new Promise((resolve) => setTimeout(resolve, POLL_MS));
    }
  }

  async function runAnalysis(event) {
    event?.preventDefault();
    if (analysisType() === "monitor") {
      monitorLoopActive = true;
      await fetchMonitorSnapshot();
      return;
    }
    if (isRunning()) return;
    stopMonitorLoop();
    const normalized = symbol().trim().toUpperCase();
    if (!symbols().includes(normalized)) {
      setRunHint(`"${normalized || "Symbol"}" is not in the available list.`);
      setRunHintTone("bad");
      return;
    }
    rememberSymbol(normalized);
    setRunHint("");
    setJobError("");
    setIsRunning(true);
    setRunStatus("analyzing");
    setRunStatusTone("run");
    const startedAt = Date.now();
    try {
      let job;
      try {
        job = await apiRequest(key().trim(), "/analyze", {
          method: "POST",
          body: JSON.stringify({ type: analysisType(), symbol: normalized }),
        });
      } catch (directError) {
        if (directError?.status !== 404 && directError?.status !== 405) {
          throw directError;
        }
        setRunStatus("queued");
        const accepted = await apiRequest(key().trim(), "/jobs", {
          method: "POST",
          body: JSON.stringify({ type: analysisType(), symbol: normalized }),
        });
        job = await waitForJob(accepted.id, startedAt);
      }
      const elapsedSec = ((Date.now() - startedAt) / 1000).toFixed(1);
      setRunStatus(
        job.status === "succeeded"
          ? `Completed in ${elapsedSec}s`
          : `Failed after ${elapsedSec}s`,
      );
      setRunStatusTone(job.status === "succeeded" ? "up" : "down");
      setJobError(job.error || "");
      setJobResults(job.results || []);
      void refreshJobs();
    } catch (error) {
      setRunStatus("error");
      setRunStatusTone("down");
      setRunHint(error.message);
      setRunHintTone("bad");
    } finally {
      setIsRunning(false);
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
      rememberSymbol(stock.symbol);
      setNewSymbol("");
      setAddHint(`Added ${stock.symbol}: ${stock.bars} bars (${stock.first} to ${stock.last}).`);
      setAddHintTone("ok");
      void refreshCatalog();
    } catch (error) {
      if (error.status === 409) {
        setSymbols((current) => [...new Set([...current, normalized])].sort());
        setSymbol(normalized);
        rememberSymbol(normalized);
        setAddHint(`${normalized} is already available and selected.`);
        setAddHintTone("ok");
      } else {
        setAddHint(error.message);
        setAddHintTone("bad");
      }
    }
  }

  async function refreshMarketData(targetSymbol) {
    if (isRefreshing()) return;
    const scoped = typeof targetSymbol === "string" && targetSymbol.trim()
      ? targetSymbol.trim().toUpperCase()
      : null;
    setIsRefreshing(true);
    setRunHint(scoped ? `Refreshing ${scoped} 5m bars...` : "Refreshing all NSE symbols in background...");
    setRunHintTone("");
    try {
      let job;
      if (scoped) {
        try {
          job = await apiRequest(
            key().trim(),
            `/stocks/${encodeURIComponent(scoped)}/refresh`,
            { method: "POST" },
          );
        } catch (directError) {
          if (directError?.status !== 404 && directError?.status !== 405) {
            throw directError;
          }
          const accepted = await apiRequest(key().trim(), "/refresh", {
            method: "POST",
            body: JSON.stringify({ symbol: scoped }),
          });
          job = await waitForJob(accepted.id, Date.now());
        }
      } else {
        const accepted = await apiRequest(key().trim(), "/refresh", {
          method: "POST",
        });
        job = await waitForJob(accepted.id, Date.now());
      }
      if (job.status === "succeeded") {
        const result = job.results?.[0]?.data;
        const updated = result?.updated?.length ?? 0;
        if (scoped) {
          const bars = result?.updated?.[0]?.new_bars ?? 0;
          setRunHint(bars > 0 ? `Updated ${scoped} (+${bars} new bars).` : `${scoped} is already up to date.`);
        } else {
          setRunHint(`Refresh complete (${updated} symbols updated).`);
        }
        setRunHintTone("ok");
        void refreshCatalog();
        void refreshJobs();
      } else {
        setRunHint(`Refresh failed: ${job.error || "Unknown error"}`);
        setRunHintTone("bad");
      }
    } catch (error) {
      setRunHint(`Refresh failed: ${error.message}`);
      setRunHintTone("bad");
    } finally {
      setIsRefreshing(false);
    }
  }

  return {
    theme, setTheme, cycleTheme,
    key, setKey, showKey, setShowKey,
    endpoint, setEndpoint,
    connected, marketStatus, symbols, stockCatalog, selectedStockMeta, quickSymbols,
    symbol, setSymbol, analysisType, setAnalysisType: setAnalysisMode,
    newSymbol, setNewSymbol, isRunning, isRefreshing,
    runStatus, runStatusTone, runHint, runHintTone,
    addHint, addHintTone, settingsHint, settingsHintTone,
    jobs, jobResults, jobError, hasActiveOutput, buildStockPrompt,
    monitorData, monitorIntervalSec, setMonitorIntervalSec, monitorPausedReason,
    monitorEvents, monitorRefreshError, lastMonitorSuccessAt, urgentMonitorAlert,
    monitorSoundEnabled, setMonitorSoundEnabled,
    activeTrackedPosition, trackPosition, clearTrackedPosition,
    refreshMonitorNow, stopMonitorLoop, dispose,
    geminiKey, setGeminiKey, showGeminiKey, setShowGeminiKey,
    geminiModels, geminiModel, setGeminiModel, geminiModelsLoading,
    geminiGenerating, geminiStatus, geminiStatusTone, geminiAnswer, geminiSources,
    geminiUsage, geminiSessionUsage, resetGeminiSessionUsage,
    promptSuffix, setPromptSuffix, resetPromptSuffix,
    chats, activeChatId, activeChat, setActiveChatId,
    chatInput, setChatInput, newChat, deleteChat, deleteMessage, sendChatMessage,
    connect, disconnect, refreshJobs, removeJob, openJob, runAnalysis, addStock,
    refreshMarketData, loadGeminiModels, runGeminiPrompt,
  };
}
