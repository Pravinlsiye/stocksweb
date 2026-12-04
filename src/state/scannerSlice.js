import { createSignal } from "solid-js";
import { apiRequest } from "../api/stocksClient.js";
import {
  DEFAULT_SCANNER_INTERVAL_SEC,
  SCANNER_FILTERS_STORAGE,
  readJsonObject,
  writeJsonObject,
} from "./storage.js";

const VALID_CATEGORIES = new Set([
  "burst_1m",
  "gainers",
  "losers",
  "high_52w",
  "low_52w",
  "active_value",
  "active_volume",
]);

const VALID_PAGE_SIZES = new Set([10, 15, 25, 50]);

const DEFAULT_FILTERS = {
  category: "burst_1m",
  universe: "nse_all",
  minPrice: "100",
  maxPrice: "3000",
  minChgPct: "",
  maxChgPct: "",
  min1mRs: "5",
  onlyActionable: false,
  pageSize: 10,
  limit: 60,
};

function normalizeInitialFilters() {
  const saved = readJsonObject(SCANNER_FILTERS_STORAGE);
  const category = VALID_CATEGORIES.has(saved.category) ? saved.category : DEFAULT_FILTERS.category;
  const universe = saved.universe === "watchlist" ? "watchlist" : "nse_all";
  const parsedPageSize = Number(saved.pageSize);
  const parsedLimit = Number(saved.limit);
  return {
    category,
    universe,
    minPrice: saved.minPrice !== undefined ? String(saved.minPrice) : DEFAULT_FILTERS.minPrice,
    maxPrice: saved.maxPrice !== undefined ? String(saved.maxPrice) : DEFAULT_FILTERS.maxPrice,
    minChgPct: saved.minChgPct !== undefined ? String(saved.minChgPct) : DEFAULT_FILTERS.minChgPct,
    maxChgPct: saved.maxChgPct !== undefined ? String(saved.maxChgPct) : DEFAULT_FILTERS.maxChgPct,
    min1mRs: saved.min1mRs !== undefined ? String(saved.min1mRs) : DEFAULT_FILTERS.min1mRs,
    onlyActionable: Boolean(saved.onlyActionable),
    pageSize: VALID_PAGE_SIZES.has(parsedPageSize) ? parsedPageSize : DEFAULT_FILTERS.pageSize,
    limit: Number.isFinite(parsedLimit) && parsedLimit >= 50 ? Math.min(100, parsedLimit) : 60,
  };
}

function parseOptionalPositive(raw) {
  if (raw === "" || raw === null || raw === undefined) return null;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function parseOptionalNonNeg(raw) {
  if (raw === "" || raw === null || raw === undefined) return null;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

export function createScannerSlice(deps) {
  const {
    key,
    analysisType,
    setAnalysisType,
    setIsRunning,
    setRunStatus,
    setRunStatusTone,
    setRunHint,
    setRunHintTone,
    setJobError,
  } = deps;

  const [scannerData, setScannerData] = createSignal(null);
  const [scannerFilters, setScannerFiltersSignal] = createSignal(normalizeInitialFilters());
  const [scannerIntervalSec, setScannerIntervalSecSignal] = createSignal(DEFAULT_SCANNER_INTERVAL_SEC);
  const [scannerPausedReason, setScannerPausedReason] = createSignal("");
  const [scannerRefreshError, setScannerRefreshError] = createSignal("");
  const [lastScannerSuccessAt, setLastScannerSuccessAt] = createSignal("");

  let scannerTimerId = null;
  let scannerLoopActive = false;
  let scannerAbortController = null;
  let scannerRequestSeq = 0;

  function clearScannerTimer() {
    if (scannerTimerId !== null) {
      globalThis.clearTimeout(scannerTimerId);
      scannerTimerId = null;
    }
  }

  function abortScannerRequest() {
    if (scannerAbortController) {
      scannerAbortController.abort();
      scannerAbortController = null;
    }
  }

  function stopScannerLoop() {
    scannerLoopActive = false;
    scannerRequestSeq += 1;
    clearScannerTimer();
    abortScannerRequest();
    setScannerPausedReason("");
  }

  function resetScannerData() {
    stopScannerLoop();
    setScannerData(null);
    setScannerRefreshError("");
    setLastScannerSuccessAt("");
  }

  function persistFilters(next) {
    setScannerFiltersSignal(next);
    writeJsonObject(SCANNER_FILTERS_STORAGE, next);
  }

  function updateScannerFilters(patch, options = {}) {
    const { autoFetch = true } = options;
    const current = scannerFilters();
    const next = { ...current, ...patch };
    persistFilters(next);
    if (autoFetch && analysisType() === "scanner" && key().trim()) {
      void fetchScannerSnapshot();
    }
  }

  function selectScannerCategory(nextCategory) {
    if (!VALID_CATEGORIES.has(nextCategory)) return;
    const current = scannerFilters();
    const patch = { category: nextCategory };
    // Auto-manage the 1m Rs 5+ filter default when switching between 1m Surge and Market Movers tabs
    if (nextCategory === "burst_1m" && (!current.min1mRs || Number(current.min1mRs) === 0)) {
      patch.min1mRs = "5";
      if (!current.maxPrice) patch.maxPrice = "3000";
    } else if (nextCategory !== "burst_1m" && current.category === "burst_1m" && current.min1mRs === "5") {
      patch.min1mRs = "";
      if (current.maxPrice === "3000") patch.maxPrice = "";
    }
    updateScannerFilters(patch, { autoFetch: true });
  }

  function resetScannerFilters() {
    const cat = scannerFilters().category;
    const pageSize = scannerFilters().pageSize || DEFAULT_FILTERS.pageSize;
    const reset = {
      ...DEFAULT_FILTERS,
      category: cat,
      pageSize,
      min1mRs: cat === "burst_1m" ? "5" : "",
      maxPrice: cat === "burst_1m" ? "3000" : "",
    };
    updateScannerFilters(reset, { autoFetch: true });
  }

  function scheduleNextScannerTick() {
    clearScannerTimer();
    if (!scannerLoopActive || analysisType() !== "scanner") return;
    const sec = scannerIntervalSec();
    if (sec <= 0) {
      setScannerPausedReason("manual");
      return;
    }
    if (typeof document !== "undefined" && document.hidden) {
      setScannerPausedReason("tab-hidden");
      return;
    }
    const latest = scannerData();
    if (latest && !latest.market_open && !scannerRefreshError()) {
      setScannerPausedReason("market-closed");
      return;
    }
    setScannerPausedReason("");
    scannerTimerId = globalThis.setTimeout(() => {
      void fetchScannerSnapshot();
    }, sec * 1000);
  }

  async function fetchScannerSnapshot() {
    const activeKey = key().trim();
    if (!activeKey) {
      setRunHint("Connect in Settings to scan live NSE movers.");
      setRunHintTone("bad");
      return false;
    }

    clearScannerTimer();
    abortScannerRequest();
    const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    scannerAbortController = controller;
    const reqSeq = ++scannerRequestSeq;

    const f = scannerFilters();
    const minPrice = parseOptionalNonNeg(f.minPrice) ?? 0;
    const maxPrice = parseOptionalPositive(f.maxPrice);
    if (maxPrice !== null && maxPrice < minPrice) {
      setRunHint("Max price must be greater than or equal to Min price.");
      setRunHintTone("bad");
      return false;
    }

    setRunHint("");
    setJobError("");
    setIsRunning(true);
    setRunStatus(scannerData() ? "scanning" : "loading movers");
    setRunStatusTone("run");

    const startedAt = Date.now();
    try {
      const report = await apiRequest(activeKey, "/scanner", {
        method: "POST",
        signal: controller?.signal,
        body: JSON.stringify({
          category: f.category,
          universe: f.universe,
          min_price: minPrice,
          max_price: maxPrice,
          min_chg_pct: parseOptionalPositive(f.minChgPct),
          max_chg_pct: parseOptionalPositive(f.maxChgPct),
          min_1m_rs: parseOptionalNonNeg(f.min1mRs),
          only_actionable: Boolean(f.onlyActionable),
          limit: f.limit || 60,
        }),
      });
      if (reqSeq !== scannerRequestSeq || analysisType() !== "scanner") {
        return false;
      }
      setScannerData(report);
      setScannerRefreshError("");
      setLastScannerSuccessAt(
        new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }),
      );
      const elapsedSec = ((Date.now() - startedAt) / 1000).toFixed(1);
      setRunStatus(report.market_open ? `Live scan (${elapsedSec}s)` : `Session movers (${elapsedSec}s)`);
      setRunStatusTone("up");
      scannerLoopActive = true;
      scheduleNextScannerTick();
      return true;
    } catch (error) {
      if (error?.name === "AbortError" || reqSeq !== scannerRequestSeq) {
        return false;
      }
      const msg = error?.message || "Network error";
      setScannerRefreshError(msg);
      setRunStatus("scan error");
      setRunStatusTone("down");
      setRunHint(`Market scan failed: ${msg}`);
      setRunHintTone("bad");
      if (scannerLoopActive && analysisType() === "scanner") {
        scheduleNextScannerTick();
      }
      return false;
    } finally {
      if (reqSeq === scannerRequestSeq) {
        scannerAbortController = null;
        setIsRunning(false);
      }
    }
  }

  function startScannerLoop() {
    scannerLoopActive = true;
    return fetchScannerSnapshot();
  }

  function refreshScannerNow() {
    if (analysisType() !== "scanner") setAnalysisType("scanner");
    scannerLoopActive = true;
    return fetchScannerSnapshot();
  }

  function setScannerIntervalSec(nextSec) {
    const clean = Number.isFinite(nextSec) && nextSec >= 0 ? nextSec : DEFAULT_SCANNER_INTERVAL_SEC;
    setScannerIntervalSecSignal(clean);
    if (scannerLoopActive && analysisType() === "scanner") {
      if (clean > 0 && scannerPausedReason() === "manual") {
        void fetchScannerSnapshot();
      } else {
        scheduleNextScannerTick();
      }
    }
  }

  function handleVisibilityChange() {
    if (typeof document === "undefined") return;
    if (document.hidden) {
      if (scannerTimerId !== null) {
        clearScannerTimer();
        setScannerPausedReason("tab-hidden");
      }
    } else if (scannerLoopActive && analysisType() === "scanner" && scannerIntervalSec() > 0) {
      setScannerPausedReason("");
      void fetchScannerSnapshot();
    }
  }

  if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", handleVisibilityChange);
  }

  function disposeScanner() {
    stopScannerLoop();
    if (typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    }
  }

  return {
    scannerData,
    scannerFilters,
    updateScannerFilters,
    selectScannerCategory,
    resetScannerFilters,
    scannerIntervalSec,
    setScannerIntervalSec,
    scannerPausedReason,
    scannerRefreshError,
    lastScannerSuccessAt,
    startScannerLoop,
    refreshScannerNow,
    stopScannerLoop,
    resetScannerData,
    disposeScanner,
  };
}
