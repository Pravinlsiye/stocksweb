import { createMemo, createSignal } from "solid-js";
import { apiRequest, getStocksApiBaseUrl } from "../api/stocksClient.js";
import { createJobActions } from "./jobActions.js";
import { addSymbolToCatalog } from "./symbolCatalog.js";
import { createGeminiSlice } from "./geminiSlice.js";
import { createMonitorSlice } from "./monitorSlice.js";
import { createScannerSlice } from "./scannerSlice.js";
import {
  DEFAULT_QUICK_SYMBOLS,
  RECENT_SYMBOLS_STORAGE,
  STOCKS_ENDPOINT_STORAGE,
  STOCKS_KEY_STORAGE,
  THEME_STORAGE,
  applyDocumentTheme,
  readInitialTheme,
  readJsonList,
  readStoredValue,
  writeJsonList,
  writeStoredValue,
} from "./storage.js";

export function createStocksState() {
  const initialTheme = readInitialTheme();
  applyDocumentTheme(initialTheme);

  const [theme, setThemeSignal] = createSignal(initialTheme);
  const [key, setKeySignal] = createSignal(readStoredValue(STOCKS_KEY_STORAGE));
  const [endpoint, setEndpointSignal] = createSignal(
    readStoredValue(STOCKS_ENDPOINT_STORAGE) || getStocksApiBaseUrl(),
  );
  const [showKey, setShowKey] = createSignal(false);
  const [connectedKey, setConnectedKey] = createSignal("");
  const connected = () => Boolean(connectedKey());
  const apiKey = () => connectedKey() || key().trim();
  let connection;
  let session = new AbortController();
  const sessionSignal = () => session.signal;
  const [marketStatus, setMarketStatus] = createSignal("");
  const [apiBuildLabel, setApiBuildLabel] = createSignal("");
  const [apiScannerSchemaVersion, setApiScannerSchemaVersion] = createSignal(null);
  const [symbols, setSymbols] = createSignal([]);
  const [stockCatalog, setStockCatalog] = createSignal({});
  const [recentSymbols, setRecentSymbols] = createSignal(readJsonList(RECENT_SYMBOLS_STORAGE));
  const [symbol, setSymbol] = createSignal("");
  const [analysisType, setAnalysisType] = createSignal("intraday");
  const [newSymbol, setNewSymbol] = createSignal("");
  const [analyzing, setAnalyzing] = createSignal(false);
  const [isRefreshing, setIsRefreshing] = createSignal(false);
  const [syncNotice, setSyncNotice] = createSignal(null);
  const [runStatus, setRunStatus] = createSignal("");
  const [runStatusTone, setRunStatusTone] = createSignal("");
  const [runHint, setRunHint] = createSignal("Connect in Settings to run analysis.");
  const [runHintTone, setRunHintTone] = createSignal("bad");
  const [addHint, setAddHint] = createSignal("");
  const [addHintTone, setAddHintTone] = createSignal("");
  const [settingsHint, setSettingsHint] = createSignal("");
  const [settingsHintTone, setSettingsHintTone] = createSignal("");
  const [jobs, setJobs] = createSignal([]);
  const [jobsError, setJobsError] = createSignal("");
  const [reports, setReports] = createSignal({});
  const jobResults = () => reports()[analysisType()]?.results || [];
  const jobError = () => reports()[analysisType()]?.error || "";
  const primaryReport = () => jobResults().find((result) => result.exit_code === 0 && result.data)?.data;
  function showJob(job) {
    const results = [...(job.results || [])].sort((a, b) =>
      Number(b.data?.kind === job.type) - Number(a.data?.kind === job.type));
    setReports((prev) => ({ ...prev, [analysisType()]: { results, error: job.error } }));
  }

  function rememberSymbol(sym) {
    const clean = String(sym || "").trim().toUpperCase();
    if (!clean) return;
    const next = [clean, ...recentSymbols().filter((item) => item !== clean)].slice(0, 6);
    setRecentSymbols(next);
    writeJsonList(RECENT_SYMBOLS_STORAGE, next);
  }

  const monitor = createMonitorSlice({
    key: apiKey,
    symbols,
    symbol,
    rememberSymbol,
    setRunHint,
    setRunHintTone,
  });

  const scanner = createScannerSlice({
    key: apiKey,
    connected,
    sessionSignal,
    analysisType,
    setRunHint,
    setRunHintTone,
  });

  const isRunning = () => analysisType() === "monitor" ? monitor.running()
    : analysisType() === "scanner" ? scanner.running() : analyzing();
  const hasActiveOutput = () => {
    if (analysisType() === "monitor") return Boolean(monitor.monitorData());
    if (analysisType() === "scanner") return Boolean(scanner.scannerData());
    return Boolean(primaryReport());
  };

  const gemini = createGeminiSlice({
    analysisType,
    jobResults,
    primaryReport,
    monitorData: monitor.monitorData,
    scannerData: scanner.scannerData,
    hasActiveOutput,
    fetchNews: (newsSymbol) => apiRequest(apiKey(), `/news/${encodeURIComponent(newsSymbol)}`, { signal: sessionSignal() }),
  });

  const selectedStockMeta = createMemo(() => {
    const current = symbol().trim().toUpperCase();
    return current ? stockCatalog()[current] || null : null;
  });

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

  function setAnalysisMode(nextMode, monitorSymbol) {
    if (nextMode === analysisType()) return;
    jobsApi.cancelAnalysis();
    if (analysisType() === "monitor") monitor.stopMonitorLoop();
    if (analysisType() === "scanner") scanner.stopScannerLoop();
    if (!isRefreshing()) setSyncNotice(null);
    setRunHint("");
    setRunStatus("");
    setAnalysisType(nextMode);
    if (!connected()) return;
    if (nextMode === "scanner") void scanner.resume();
    if (nextMode === "monitor") {
      if (monitorSymbol) {
        setSymbol(monitorSymbol);
        void monitor.startMonitorLoop({ overrideSymbol: monitorSymbol, allowUnlisted: true });
      } else if (monitor.activeSymbol()) {
        setSymbol(monitor.activeSymbol());
        monitor.resume();
      }
    }
  }

  async function refreshCatalog() {
    if (!connected()) return;
    const signal = sessionSignal();
    try {
      const entries = await apiRequest(apiKey(), "/stocks", { signal });
      if (signal.aborted) return;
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
    const signal = sessionSignal();
    try {
      const response = await fetch(`${getStocksApiBaseUrl()}/health`, { cache: "no-store", signal });
      if (!response.ok) return;
      const info = await response.json();
      if (signal.aborted) return;
      if (info?.market_status) setMarketStatus(info.market_status);
      if (info?.api_build_label) {
        setApiBuildLabel(String(info.api_build_label));
      } else if (info?.api_version) {
        setApiBuildLabel(`v${info.api_version}`);
      }
      const schemaVer = Number(info?.scanner_schema_version);
      setApiScannerSchemaVersion(Number.isFinite(schemaVer) ? schemaVer : null);
    } catch {
      // Ignore transient health check errors.
    }
  }

  const jobsApi = createJobActions({
    key: apiKey,
    sessionSignal,
    symbol,
    symbols,
    analysisType,
    setAnalysisType,
    setSymbol,
    rememberSymbol,
    analyzing,
    setAnalyzing,
    isRefreshing,
    setIsRefreshing,
    setSyncNotice,
    setRunStatus,
    setRunStatusTone,
    setRunHint,
    setRunHintTone,
    showJob,
    setJobs,
    setJobsError,
    refreshCatalog,
    monitor,
    scanner,
  });

  async function connect(event) {
    event?.preventDefault();
    connection?.abort();
    const trimmedKey = key().trim();
    if (!trimmedKey) {
      setSettingsHint("Enter the Stocks API key.");
      setSettingsHintTone("bad");
      return false;
    }
    const draft = endpoint().trim().replace(/\/+$/, "");
    if (!draft) {
      setSettingsHint("Enter the API endpoint.");
      setSettingsHintTone("bad");
      return false;
    }
    setSettingsHint("Checking the API endpoint...");
    setSettingsHintTone("");
    connection = new AbortController();
    const { signal } = connection;
    try {
      const list = await apiRequest(trimmedKey, "/symbols", { baseUrl: draft, signal });
      if (signal.aborted) return false;
      if (!Array.isArray(list)) throw new Error("Expected a list of symbols.");
      const changed = trimmedKey !== connectedKey() || draft !== getStocksApiBaseUrl();
      if (changed) clearSession();
      setKeySignal(trimmedKey);
      setEndpointSignal(draft);
      writeStoredValue(STOCKS_KEY_STORAGE, trimmedKey);
      writeStoredValue(STOCKS_ENDPOINT_STORAGE, draft);
      setSymbols(list);
      setConnectedKey(trimmedKey);
      if (!list.includes(symbol()) && list.length) {
        const preferred = recentSymbols().find((item) => list.includes(item))
          || DEFAULT_QUICK_SYMBOLS.find((item) => list.includes(item))
          || list[0];
        setSymbol(preferred);
      }
      setRunHint("");
      setSettingsHint("Connected.");
      setSettingsHintTone("ok");
      void refreshCatalog();
      void refreshHealth();
      void jobsApi.refreshJobs();
      if (changed) {
        void scanner.loadScannerPreferences();
        if (analysisType() === "scanner") void scanner.resume();
      }
      return true;
    } catch (error) {
      if (signal.aborted) return false;
      clearSession();
      setSettingsHint(`Could not connect: ${error.message}`);
      setSettingsHintTone("bad");
      return false;
    }
  }

  function clearSession() {
    session.abort();
    session = new AbortController();
    setConnectedKey("");
    jobsApi.cancelAnalysis();
    monitor.resetMonitorData();
    scanner.resetScannerData();
    setIsRefreshing(false);
    setSyncNotice(null);
    setSymbols([]);
    setStockCatalog({});
    setMarketStatus("");
    setApiBuildLabel("");
    setApiScannerSchemaVersion(null);
    setJobs([]);
    setJobsError("");
    setReports({});
    setRunStatus("");
    setAddHint("");
  }

  function disconnect() {
    connection?.abort();
    clearSession();
    setKeySignal("");
    writeStoredValue(STOCKS_KEY_STORAGE, "");
    setShowKey(false);
    setSymbol("");
    setRunHint("Connect in Settings to run analysis.");
    setRunHintTone("bad");
    setSettingsHint("Disconnected.");
    setSettingsHintTone("");
    gemini.resetGeminiOnDisconnect();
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
    const signal = sessionSignal();
    try {
      const result = await addSymbolToCatalog(
        { key: apiKey, setSymbols, rememberSymbol, refreshCatalog, signal },
        normalized,
      );
      if (signal.aborted) return;
      const saved = result.stock?.symbol || result.symbol;
      if (result.status === "exists") rememberSymbol(normalized);
      setSymbol(saved);
      if (analysisType() === "monitor") void monitor.startMonitorLoop();
      setNewSymbol("");
      setAddHint(
        result.status === "added"
          ? `Added ${result.stock.symbol}: ${result.stock.bars} bars (${result.stock.first} to ${result.stock.last}).`
          : `${normalized} is already available and selected.`,
      );
      setAddHintTone("ok");
    } catch (error) {
      if (signal.aborted) return;
      setAddHint(`Could not add ${normalized}: ${error.message}`);
      setAddHintTone("bad");
    }
  }

  function openSymbolFromScanner(targetSymbol) {
    const normalized = String(targetSymbol || "").trim().toUpperCase();
    if (!normalized) return;
    setAnalysisMode("monitor", normalized);
  }

  async function saveScannerSymbolToWatchlist(targetSymbol) {
    const normalized = String(targetSymbol || "").trim().toUpperCase();
    if (!normalized || symbols().includes(normalized)) return true;
    setRunHint(`Adding ${normalized} 5m history to watchlist...`);
    setRunHintTone("");
    const signal = sessionSignal();
    try {
      const result = await addSymbolToCatalog(
        { key: apiKey, setSymbols, rememberSymbol, refreshCatalog, signal },
        normalized,
      );
      if (signal.aborted) return false;
      setRunHint(
        result.status === "added"
          ? `Saved ${result.stock.symbol} to CSV watchlist (${result.stock.bars} bars).`
          : `${normalized} is already in your watchlist.`,
      );
      setRunHintTone("ok");
      return true;
    } catch (error) {
      if (signal.aborted) return false;
      setRunHint(`Could not add ${normalized}: ${error.message}`);
      setRunHintTone("bad");
      return false;
    }
  }

  function disposeAll() {
    connection?.abort();
    session.abort();
    jobsApi.cancelAnalysis();
    monitor.dispose();
    scanner.disposeScanner();
  }

  return {
    theme, setTheme, cycleTheme,
    key, setKey: setKeySignal, apiKey, showKey, setShowKey,
    endpoint, setEndpoint: setEndpointSignal,
    connected, marketStatus, apiBuildLabel, apiScannerSchemaVersion, refreshHealth,
    symbols, stockCatalog, selectedStockMeta, quickSymbols,
    symbol, setSymbol, analysisType, setAnalysisType: setAnalysisMode,
    newSymbol, setNewSymbol, isRunning, isRefreshing, syncNotice,
    runStatus, runStatusTone, runHint, runHintTone,
    addHint, addHintTone, settingsHint, settingsHintTone,
    jobs, jobsError, jobResults, jobError, primaryReport, hasActiveOutput,
    scanner, monitor, gemini,
    openSymbolFromScanner,
    saveScannerSymbolToWatchlist,
    dispose: disposeAll,
    connect, disconnect, refreshJobs: jobsApi.refreshJobs, removeJob: jobsApi.removeJob,
    openJob: jobsApi.openJob, runAnalysis: jobsApi.runAnalysis, addStock,
    refreshMarketData: jobsApi.refreshMarketData,
  };
}
