import { createMemo, createSignal } from "solid-js";
import { apiRequest, getStocksApiBaseUrl } from "../api/stocksClient.js";
import { createGeminiSlice } from "./geminiSlice.js";
import { createMonitorSlice } from "./monitorSlice.js";
import { createScannerSlice } from "./scannerSlice.js";
import {
  DEFAULT_AGENT_PROMPT_SUFFIX,
  DEFAULT_QUICK_SYMBOLS,
  POLL_MS,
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
    analysisType,
    setAnalysisType,
    rememberSymbol,
    setIsRunning,
    setRunStatus,
    setRunStatusTone,
    setRunHint,
    setRunHintTone,
    setJobError,
  });

  const scanner = createScannerSlice({
    key,
    analysisType,
    setAnalysisType,
    setIsRunning,
    setRunStatus,
    setRunStatusTone,
    setRunHint,
    setRunHintTone,
    setJobError,
  });

  const hasActiveOutput = createMemo(() => {
    if (analysisType() === "monitor") return Boolean(monitor.monitorData());
    if (analysisType() === "scanner") return Boolean(scanner.scannerData());
    return jobResults().length > 0;
  });

  const gemini = createGeminiSlice({
    symbol,
    analysisType,
    jobResults,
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
    if (nextMode !== "monitor") {
      monitor.stopMonitorLoop();
    }
    if (nextMode !== "scanner") {
      scanner.stopScannerLoop();
    }
    setAnalysisType(nextMode);
    if (nextMode === "scanner" && connected() && !scanner.scannerData()) {
      void scanner.startScannerLoop();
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
    const previousEndpoint = getStocksApiBaseUrl();
    writeStoredValue(STOCKS_ENDPOINT_STORAGE, draft);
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
      void scanner.loadScannerPreferences();
      return true;
    } catch (error) {
      writeStoredValue(STOCKS_ENDPOINT_STORAGE, previousEndpoint);
      setConnected(false);
      setSettingsHint(`Could not connect: ${error.message}`);
      setSettingsHintTone("bad");
      return false;
    }
  }

  function disconnect() {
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
    setJobResults([]);
    setJobError("");
    setRunStatus("");
    setRunHint("Connect in Settings to run analysis.");
    setRunHintTone("bad");
    setSettingsHint("Disconnected.");
    setSettingsHintTone("");
    gemini.resetGeminiOnDisconnect();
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
      monitor.stopMonitorLoop();
      scanner.stopScannerLoop();
      if (job.symbol && job.symbol !== "ALL") setSymbol(job.symbol);
      if (job.type === "intraday" || job.type === "predict" || job.type === "nextbar") {
        setAnalysisType(job.type);
      } else if (analysisType() === "scanner" || analysisType() === "monitor") {
        setAnalysisType("intraday");
      }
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

  async function waitForJob(jobId, startedAt, options = {}) {
    const { onProgress } = options;
    for (;;) {
      const job = await apiRequest(key().trim(), `/jobs/${jobId}`);
      if (job.status === "succeeded" || job.status === "failed") return job;
      const seconds = Math.round((Date.now() - startedAt) / 1000);
      const prog = job.progress;
      if (prog && typeof prog.completed === "number" && prog.total > 0) {
        setRunStatus(`${job.status} ${prog.completed}/${prog.total} (${prog.percent ?? 0}%)`);
        onProgress?.(prog, seconds);
      } else {
        setRunStatus(`${job.status} (${seconds}s)`);
      }
      setRunStatusTone("run");
      await new Promise((resolve) => setTimeout(resolve, POLL_MS));
    }
  }

  async function runAnalysis(event) {
    event?.preventDefault();
    if (analysisType() === "scanner") {
      monitor.stopMonitorLoop();
      await scanner.startScannerLoop();
      return;
    }
    if (analysisType() === "monitor") {
      scanner.stopScannerLoop();
      await monitor.startMonitorLoop();
      return;
    }
    if (isRunning()) return;
    monitor.stopMonitorLoop();
    scanner.stopScannerLoop();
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
        job = await waitForJob(accepted.id, Date.now(), {
          onProgress: (prog, seconds) => {
            const cur = prog.current_symbol ? ` (${prog.current_symbol})` : "";
            setRunHint(
              `Refreshing all NSE symbols: ${prog.completed}/${prog.total}${cur} - ${prog.updated ?? 0} updated (${seconds}s)...`,
            );
          },
        });
      }
      if (job.status === "succeeded") {
        const result = job.results?.[0]?.data;
        const updated = result?.updated?.length ?? 0;
        const healed = result?.duplicates_healed ?? 0;
        const healedSuffix = healed > 0 ? `, ${healed} duplicate rows cleaned` : "";
        if (scoped) {
          const bars = result?.updated?.[0]?.new_bars ?? 0;
          setRunHint(
            bars > 0
              ? `Updated ${scoped} (+${bars} new bars${healedSuffix}).`
              : `${scoped} is already up to date${healedSuffix}.`,
          );
        } else {
          setRunHint(`Refresh complete (${updated} symbols updated${healedSuffix}).`);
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
      const stock = await apiRequest(key().trim(), "/stocks", {
        method: "POST",
        body: JSON.stringify({ symbol: normalized }),
      });
      setSymbols((current) => [...new Set([...current, stock.symbol])].sort());
      rememberSymbol(stock.symbol);
      setRunHint(`Saved ${stock.symbol} to CSV watchlist (${stock.bars} bars).`);
      setRunHintTone("ok");
      void refreshCatalog();
      return true;
    } catch (error) {
      if (error?.status === 409) {
        setSymbols((current) => [...new Set([...current, normalized])].sort());
        setRunHint(`${normalized} is already in your watchlist.`);
        setRunHintTone("ok");
        return true;
      }
      setRunHint(`Could not add ${normalized}: ${error.message}`);
      setRunHintTone("bad");
      return false;
    }
  }

  function disposeAll() {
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
    jobs, jobResults, jobError, hasActiveOutput,
    buildStockPrompt: gemini.buildStockPrompt,
    monitorData: monitor.monitorData,
    monitorIntervalSec: monitor.monitorIntervalSec,
    setMonitorIntervalSec: monitor.setMonitorIntervalSec,
    monitorPausedReason: monitor.monitorPausedReason,
    monitorEvents: monitor.monitorEvents,
    monitorRefreshError: monitor.monitorRefreshError,
    lastMonitorSuccessAt: monitor.lastMonitorSuccessAt,
    urgentMonitorAlert: monitor.urgentMonitorAlert,
    monitorSoundEnabled: monitor.monitorSoundEnabled,
    setMonitorSoundEnabled: monitor.setMonitorSoundEnabled,
    activeTrackedPosition: monitor.activeTrackedPosition,
    trackPosition: monitor.trackPosition,
    clearTrackedPosition: monitor.clearTrackedPosition,
    refreshMonitorNow: monitor.refreshMonitorNow,
    stopMonitorLoop: monitor.stopMonitorLoop,
    scannerData: scanner.scannerData,
    scannerFilters: scanner.scannerFilters,
    scannerViews: scanner.scannerViews,
    scannerActiveViewId: scanner.scannerActiveViewId,
    scannerDefaultFilters: scanner.scannerDefaultFilters,
    scannerPreferencesHint: scanner.scannerPreferencesHint,
    scannerPreferencesSupported: scanner.scannerPreferencesSupported,
    loadScannerPreferences: scanner.loadScannerPreferences,
    updateScannerFilters: scanner.updateScannerFilters,
    selectScannerCategory: scanner.selectScannerCategory,
    resetScannerFilters: scanner.resetScannerFilters,
    resetScannerFiltersOnServer: scanner.resetScannerFiltersOnServer,
    saveScannerView: scanner.saveScannerView,
    deleteScannerView: scanner.deleteScannerView,
    applyScannerView: scanner.applyScannerView,
    saveCurrentFiltersAsDefaults: scanner.saveCurrentFiltersAsDefaults,
    scannerIntervalSec: scanner.scannerIntervalSec,
    setScannerIntervalSec: scanner.setScannerIntervalSec,
    scannerPausedReason: scanner.scannerPausedReason,
    scannerRefreshError: scanner.scannerRefreshError,
    lastScannerSuccessAt: scanner.lastScannerSuccessAt,
    startScannerLoop: scanner.startScannerLoop,
    refreshScannerNow: scanner.refreshScannerNow,
    stopScannerLoop: scanner.stopScannerLoop,
    openSymbolFromScanner,
    saveScannerSymbolToWatchlist,
    dispose: disposeAll,
    geminiKey: gemini.geminiKey,
    setGeminiKey: gemini.setGeminiKey,
    showGeminiKey: gemini.showGeminiKey,
    setShowGeminiKey: gemini.setShowGeminiKey,
    geminiModels: gemini.geminiModels,
    geminiModel: gemini.geminiModel,
    setGeminiModel: gemini.setGeminiModel,
    geminiModelsLoading: gemini.geminiModelsLoading,
    geminiGenerating: gemini.geminiGenerating,
    geminiStatus: gemini.geminiStatus,
    geminiStatusTone: gemini.geminiStatusTone,
    geminiAnswer: gemini.geminiAnswer,
    geminiSources: gemini.geminiSources,
    geminiUsage: gemini.geminiUsage,
    geminiSessionUsage: gemini.geminiSessionUsage,
    resetGeminiSessionUsage: gemini.resetGeminiSessionUsage,
    promptSuffix: gemini.promptSuffix,
    setPromptSuffix: gemini.setPromptSuffix,
    resetPromptSuffix: gemini.resetPromptSuffix,
    chats: gemini.chats,
    activeChatId: gemini.activeChatId,
    activeChat: gemini.activeChat,
    setActiveChatId: gemini.setActiveChatId,
    chatInput: gemini.chatInput,
    setChatInput: gemini.setChatInput,
    newChat: gemini.newChat,
    deleteChat: gemini.deleteChat,
    deleteMessage: gemini.deleteMessage,
    sendChatMessage: gemini.sendChatMessage,
    connect, disconnect, refreshJobs, removeJob, openJob, runAnalysis, addStock,
    refreshMarketData,
    loadGeminiModels: gemini.loadGeminiModels,
    runGeminiPrompt: gemini.runGeminiPrompt,
  };
}
