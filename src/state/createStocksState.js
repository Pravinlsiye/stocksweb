import { createMemo, createSignal } from "solid-js";
import { apiRequest, getStocksApiBaseUrl } from "../api/stocksClient.js";
import { createJobActions } from "./jobActions.js";
import { addSymbolToCatalog } from "./symbolCatalog.js";
import { createGeminiSlice } from "./geminiSlice.js";
import { createMonitorSlice } from "./monitorSlice.js";
import { createScannerSlice } from "./scannerSlice.js";
import {
  DEFAULT_AGENT_PROMPT_SUFFIX,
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
  const [connected, setConnected] = createSignal(false);
  const [marketStatus, setMarketStatus] = createSignal("");
  const [apiBuildLabel, setApiBuildLabel] = createSignal("");
  const [apiScannerSchemaVersion, setApiScannerSchemaVersion] = createSignal(null);
  const [symbols, setSymbols] = createSignal([]);
  const [stockCatalog, setStockCatalog] = createSignal({});
  const [recentSymbols, setRecentSymbols] = createSignal(readJsonList(RECENT_SYMBOLS_STORAGE));
  const [symbol, setSymbol] = createSignal("");
  const [analysisType, setAnalysisType] = createSignal("intraday");
  const [newSymbol, setNewSymbol] = createSignal("");
  const [analyzing, setIsRunning] = createSignal(false);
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
    key,
    symbols,
    symbol,
    rememberSymbol,
    setRunHint,
    setRunHintTone,
  });

  const scanner = createScannerSlice({
    key,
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
    fetchNews: (newsSymbol) => apiRequest(key().trim(), `/news/${encodeURIComponent(newsSymbol)}`),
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

  function setKey(value) {
    setKeySignal(value);
    writeStoredValue(STOCKS_KEY_STORAGE, value.trim());
  }

  function setEndpoint(value) {
    setEndpointSignal(value.trim().replace(/\/+$/, ""));
  }

  function setAnalysisMode(nextMode) {
    if (nextMode === analysisType()) return;
    jobsApi.cancelAnalysis();
    if (analysisType() === "monitor") monitor.stopMonitorLoop();
    if (analysisType() === "scanner") scanner.stopScannerLoop();
    setRunHint("");
    setRunStatus("");
    setAnalysisType(nextMode);
    if (nextMode === "scanner" && connected()) {
      if (scanner.scannerData()) scanner.resume();
      else void scanner.startScannerLoop();
    }
    if (nextMode === "monitor" && connected() && monitor.monitorData()) {
      setSymbol(monitor.monitorData().symbol);
      monitor.resume();
    }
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
    key,
    symbol,
    symbols,
    analysisType,
    setAnalysisType,
    setSymbol,
    rememberSymbol,
    isRunning,
    setIsRunning,
    isRefreshing,
    setIsRefreshing,
    setRunStatus,
    setRunStatusTone,
    setRunHint,
    setRunHintTone,
    showJob,
    setJobs,
    setSettingsHint,
    setSettingsHintTone,
    refreshCatalog,
    monitor,
    scanner,
  });

  async function connect(event) {
    event?.preventDefault();
    const trimmedKey = key().trim();
    if (!trimmedKey) {
      setSettingsHint("Enter the Stocks API key.");
      setSettingsHintTone("bad");
      return false;
    }
    const draft = endpoint();
    if (!draft) {
      setSettingsHint("Enter the API endpoint.");
      setSettingsHintTone("bad");
      return false;
    }
    setSettingsHint("Checking the API endpoint...");
    setSettingsHintTone("");
    try {
      const list = await apiRequest(trimmedKey, "/symbols", { baseUrl: draft });
      writeStoredValue(STOCKS_ENDPOINT_STORAGE, draft);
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
      void jobsApi.refreshJobs(trimmedKey);
      void scanner.loadScannerPreferences();
      return true;
    } catch (error) {
      setConnected(false);
      setSettingsHint(`Could not connect: ${error.message}`);
      setSettingsHintTone("bad");
      return false;
    }
  }

  function disconnect() {
    jobsApi.cancelAnalysis();
    monitor.resetMonitorData();
    scanner.resetScannerData();
    setKey("");
    setShowKey(false);
    setSymbols([]);
    setStockCatalog({});
    setMarketStatus("");
    setApiBuildLabel("");
    setApiScannerSchemaVersion(null);
    setConnected(false);
    setJobs([]);
    setReports({});
    setRunStatus("");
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
    try {
      const result = await addSymbolToCatalog(
        { key, setSymbols, rememberSymbol, refreshCatalog },
        normalized,
      );
      const saved = result.stock?.symbol || result.symbol;
      if (result.status === "exists") rememberSymbol(normalized);
      setSymbol(saved);
      setNewSymbol("");
      setAddHint(
        result.status === "added"
          ? `Added ${result.stock.symbol}: ${result.stock.bars} bars (${result.stock.first} to ${result.stock.last}).`
          : `${normalized} is already available and selected.`,
      );
      setAddHintTone("ok");
    } catch (error) {
      setAddHint(`Could not add ${normalized}: ${error.message}`);
      setAddHintTone("bad");
    }
  }

  function openSymbolFromScanner(targetSymbol) {
    const normalized = String(targetSymbol || "").trim().toUpperCase();
    if (!normalized) return;
    scanner.stopScannerLoop();
    setSymbol(normalized);
    setAnalysisType("monitor");
    void monitor.startMonitorLoop({ overrideSymbol: normalized, allowUnlisted: true });
  }

  async function saveScannerSymbolToWatchlist(targetSymbol) {
    const normalized = String(targetSymbol || "").trim().toUpperCase();
    if (!normalized || symbols().includes(normalized)) return true;
    setRunHint(`Adding ${normalized} 5m history to watchlist...`);
    setRunHintTone("");
    try {
      const result = await addSymbolToCatalog(
        { key, setSymbols, rememberSymbol, refreshCatalog },
        normalized,
      );
      setRunHint(
        result.status === "added"
          ? `Saved ${result.stock.symbol} to CSV watchlist (${result.stock.bars} bars).`
          : `${normalized} is already in your watchlist.`,
      );
      setRunHintTone("ok");
      return true;
    } catch (error) {
      setRunHint(`Could not add ${normalized}: ${error.message}`);
      setRunHintTone("bad");
      return false;
    }
  }

  function disposeAll() {
    jobsApi.cancelAnalysis();
    monitor.dispose();
    scanner.disposeScanner();
  }

  return {
    theme, setTheme, cycleTheme,
    key, setKey, showKey, setShowKey,
    endpoint, setEndpoint,
    connected, marketStatus, apiBuildLabel, apiScannerSchemaVersion, refreshHealth,
    symbols, stockCatalog, selectedStockMeta, quickSymbols,
    symbol, setSymbol, analysisType, setAnalysisType: setAnalysisMode,
    newSymbol, setNewSymbol, isRunning, isRefreshing,
    runStatus, runStatusTone, runHint, runHintTone,
    addHint, addHintTone, settingsHint, settingsHintTone,
    jobs, jobResults, jobError, primaryReport, hasActiveOutput,
    scanner, monitor, gemini,
    openSymbolFromScanner,
    saveScannerSymbolToWatchlist,
    dispose: disposeAll,
    connect, disconnect, refreshJobs: jobsApi.refreshJobs, removeJob: jobsApi.removeJob,
    openJob: jobsApi.openJob, runAnalysis: jobsApi.runAnalysis, addStock,
    refreshMarketData: jobsApi.refreshMarketData,
  };
}
