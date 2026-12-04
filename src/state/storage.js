import { DEFAULT_GEMINI_MODEL, isSupportedGeminiModelId } from "../api/geminiClient.js";

export const POLL_MS = 2000;
export const DEFAULT_MONITOR_INTERVAL_SEC = 10;
export const DEFAULT_SCANNER_INTERVAL_SEC = 15;
export const DEFAULT_DOCUMENT_TITLE = "StocksWeb";

export const STOCKS_KEY_STORAGE = "stocksapi.key";
export const STOCKS_ENDPOINT_STORAGE = "stocksapi.endpoint";
export const GEMINI_KEY_STORAGE = "gemini.key";
export const GEMINI_MODEL_STORAGE = "gemini.model";
export const PROMPT_SUFFIX_STORAGE = "agent.promptSuffix";
export const CHAT_HISTORY_STORAGE = "gemini.chatHistory";
export const ACTIVE_CHAT_STORAGE = "gemini.activeChat";
export const THEME_STORAGE = "stocksweb.theme";
export const RECENT_SYMBOLS_STORAGE = "stocksweb.recentSymbols";
export const TRACKED_POSITIONS_STORAGE = "stocksweb.trackedPositions";
export const MONITOR_SOUND_STORAGE = "stocksweb.monitorSound";
export const SCANNER_FILTERS_STORAGE = "stocksweb.scannerFilters.v1";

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

export function readStoredValue(key) {
  try {
    return globalThis.localStorage?.getItem(key) || "";
  } catch {
    return "";
  }
}

export function writeStoredValue(key, value) {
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

export function readJsonList(key) {
  try {
    const value = JSON.parse(globalThis.localStorage?.getItem(key) || "[]");
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

export function writeJsonList(key, items) {
  try {
    globalThis.localStorage?.setItem(key, JSON.stringify(items));
  } catch {
    // Storage may be unavailable in private or restricted browser contexts.
  }
}

export function readJsonObject(key) {
  try {
    const value = JSON.parse(globalThis.localStorage?.getItem(key) || "{}");
    return value && typeof value === "object" && !Array.isArray(value) ? value : {};
  } catch {
    return {};
  }
}

export function writeJsonObject(key, obj) {
  try {
    globalThis.localStorage?.setItem(key, JSON.stringify(obj));
  } catch {
    // Storage may be unavailable in private or restricted browser contexts.
  }
}

export function readInitialGeminiModel() {
  const stored = readStoredValue(GEMINI_MODEL_STORAGE);
  if (stored && isSupportedGeminiModelId(stored)) {
    return stored;
  }
  if (stored) {
    writeStoredValue(GEMINI_MODEL_STORAGE, DEFAULT_GEMINI_MODEL);
  }
  return DEFAULT_GEMINI_MODEL;
}

export function readInitialTheme() {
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
