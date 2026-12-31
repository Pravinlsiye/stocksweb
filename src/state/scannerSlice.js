import { createLivePolling } from "./livePolling.js";
import { createSignal } from "solid-js";
import { apiFiltersToUi, uiFiltersToApi } from "../api/scannerFilterApi.js";
import { apiRequest } from "../api/stocksClient.js";
import {
  DEFAULT_SCANNER_INTERVAL_SEC,
  SCANNER_FILTERS_STORAGE,
  readJsonObject,
  writeJsonObject,
} from "./storage.js";
import {
  DEFAULT_SCANNER_FILTERS,
  SCANNER_FILTER_SCHEMA_VERSION,
  normalizeScannerFilters,
} from "./scannerFilterUtils.js";

export { effectiveLookbackMin, normalizeScannerFilters } from "./scannerFilterUtils.js";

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

const DEFAULT_FILTERS = DEFAULT_SCANNER_FILTERS;

function normalizeInitialFilters() {
  return normalizeScannerFilters(readJsonObject(SCANNER_FILTERS_STORAGE));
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
    setRunHint,
    setRunHintTone,
  } = deps;

  const [scannerData, setScannerData] = createSignal(null);
  const [scannerFilters, setScannerFiltersSignal] = createSignal(normalizeInitialFilters());
  const [sortState, setSortState] = createSignal({ field: "default", dir: "desc" });
  const [currentPage, setCurrentPage] = createSignal(1);
  const [scannerViews, setScannerViews] = createSignal([]);
  const [scannerActiveViewId, setScannerActiveViewId] = createSignal("");
  const [scannerDefaultFilters, setScannerDefaultFilters] = createSignal({ ...DEFAULT_FILTERS });
  const [scannerPreferencesHint, setScannerPreferencesHint] = createSignal("");
  const [scannerPreferencesSupported, setScannerPreferencesSupported] = createSignal(null);

  let persistLastTimerId = null;
  const poll = createLivePolling({
    seconds: DEFAULT_SCANNER_INTERVAL_SEC,
    request: (signal, filters) => apiRequest(key().trim(), "/scanner", {
      method: "POST", signal, body: JSON.stringify(filters),
    }),
    onReport: setScannerData,
  });

  function resetScannerData() {
    poll.reset();
    setScannerData(null);
    setCurrentPage(1);
    if (persistLastTimerId !== null) globalThis.clearTimeout(persistLastTimerId);
  }

  function schedulePersistLastToServer(activeViewIdOverride) {
    if (!key().trim() || scannerPreferencesSupported() === false) return;
    if (persistLastTimerId !== null) {
      globalThis.clearTimeout(persistLastTimerId);
    }
    persistLastTimerId = globalThis.setTimeout(() => {
      persistLastTimerId = null;
      void persistLastToServer(activeViewIdOverride);
    }, 800);
  }

  async function persistLastToServer(activeViewIdOverride = undefined) {
    const activeKey = key().trim();
    if (!activeKey) return false;
    const viewId = activeViewIdOverride !== undefined ? activeViewIdOverride : scannerActiveViewId() || null;
    try {
      await apiRequest(activeKey, "/scanner/preferences/last", {
        method: "PUT",
        body: JSON.stringify({
          filters: uiFiltersToApi(scannerFilters()),
          active_view_id: viewId || "",
        }),
      });
      return true;
    } catch {
      return false;
    }
  }

  function applyPreferencesSnapshot(prefs, options = {}) {
    const { applyLast = true } = options;
    if (!prefs || typeof prefs !== "object") return;
    const remoteVersion = Number(prefs.schema_version);
    if (
      Number.isFinite(remoteVersion) &&
      remoteVersion > SCANNER_FILTER_SCHEMA_VERSION
    ) {
      setScannerPreferencesHint(
        `Server filter schema v${remoteVersion} is newer than this app (v${SCANNER_FILTER_SCHEMA_VERSION}). Update stocksweb.`,
      );
    }
    if (prefs.defaults) {
      setScannerDefaultFilters(apiFiltersToUi(prefs.defaults));
    }
    if (applyLast) {
      const lastUi = apiFiltersToUi(prefs.last || prefs.defaults);
      persistFilters(lastUi, { skipServer: true });
    }
    if (prefs.views) {
      setScannerViews(Array.isArray(prefs.views) ? prefs.views : []);
    }
    if (prefs.active_view_id !== undefined) {
      setScannerActiveViewId(prefs.active_view_id ? String(prefs.active_view_id) : "");
    }
  }

  async function loadScannerPreferences() {
    const activeKey = key().trim();
    if (!activeKey) return false;
    try {
      const prefs = await apiRequest(activeKey, "/scanner/preferences");
      applyPreferencesSnapshot(prefs);
      setScannerPreferencesSupported(true);
      setScannerPreferencesHint("");
      return true;
    } catch (error) {
      if (error?.status === 404) {
        setScannerPreferencesSupported(false);
        setScannerPreferencesHint("");
        return false;
      }
      setScannerPreferencesSupported(true);
      setScannerPreferencesHint(`Saved filters unavailable: ${error.message}`);
      return false;
    }
  }

  function persistFilters(next, options = {}) {
    const { skipServer = false } = options;
    setScannerFiltersSignal(next);
    writeJsonObject(SCANNER_FILTERS_STORAGE, next);
    if (!skipServer) {
      schedulePersistLastToServer();
    }
  }

  function updateScannerFilters(patch, options = {}) {
    const { autoFetch = true, persistViewId = undefined } = options;
    const current = scannerFilters();
    const next = { ...current, ...patch };
    if (persistViewId !== undefined) {
      setScannerActiveViewId(persistViewId ? String(persistViewId) : "");
    } else if (Object.keys(patch).length > 0) {
      setScannerActiveViewId("");
    }
    persistFilters(next);
    if (persistViewId !== undefined) {
      schedulePersistLastToServer(persistViewId || null);
    }
    if (autoFetch && analysisType() === "scanner" && key().trim()) {
      void fetchScannerSnapshot();
    }
  }

  function selectScannerCategory(nextCategory) {
    if (!VALID_CATEGORIES.has(nextCategory)) return;
    const current = scannerFilters();
    const patch = { category: nextCategory };
    if (nextCategory === "burst_1m" && !current.maxPrice) {
      patch.maxPrice = "3000";
    }
    updateScannerFilters(patch, { autoFetch: true });
  }

  function resetScannerFilters() {
    const defaults = { ...scannerDefaultFilters() };
    updateScannerFilters(defaults, { autoFetch: true, persistViewId: null });
  }

  async function resetScannerFiltersOnServer() {
    const activeKey = key().trim();
    if (!activeKey) {
      resetScannerFilters();
      return false;
    }
    try {
      const prefs = await apiRequest(activeKey, "/scanner/preferences/reset", { method: "POST" });
      applyPreferencesSnapshot(prefs);
      if (analysisType() === "scanner") {
        await fetchScannerSnapshot();
      }
      setScannerPreferencesHint("Reset to default filters.");
      return true;
    } catch (error) {
      setScannerPreferencesHint(`Reset failed: ${error.message}`);
      return false;
    }
  }

  async function saveScannerView(name) {
    const activeKey = key().trim();
    const clean = String(name || "").trim();
    if (!activeKey || !clean) return false;
    try {
      const res = await apiRequest(activeKey, "/scanner/views", {
        method: "POST",
        body: JSON.stringify({
          name: clean,
          filters: uiFiltersToApi(scannerFilters()),
        }),
      });
      applyPreferencesSnapshot(res.preferences);
      setScannerPreferencesHint(`Saved view "${clean}".`);
      return true;
    } catch (error) {
      setScannerPreferencesHint(`Save view failed: ${error.message}`);
      return false;
    }
  }

  async function deleteScannerView(viewId) {
    const activeKey = key().trim();
    if (!activeKey || !viewId) return false;
    try {
      const prefs = await apiRequest(activeKey, `/scanner/views/${encodeURIComponent(viewId)}`, {
        method: "DELETE",
      });
      applyPreferencesSnapshot(prefs);
      setScannerPreferencesHint("View deleted.");
      return true;
    } catch (error) {
      setScannerPreferencesHint(`Delete view failed: ${error.message}`);
      return false;
    }
  }

  function applyScannerView(viewId) {
    const view = scannerViews().find((v) => v.id === viewId);
    if (!view?.filters) return false;
    updateScannerFilters(apiFiltersToUi(view.filters), { autoFetch: true, persistViewId: viewId });
    return true;
  }

  async function saveCurrentFiltersAsDefaults() {
    const activeKey = key().trim();
    if (!activeKey) return false;
    try {
      const prefs = await apiRequest(activeKey, "/scanner/preferences/defaults", {
        method: "PUT",
        body: JSON.stringify(uiFiltersToApi(scannerFilters())),
      });
      applyPreferencesSnapshot(prefs, { applyLast: false });
      setScannerPreferencesHint("Saved as default filters.");
      return true;
    } catch (error) {
      setScannerPreferencesHint(`Save defaults failed: ${error.message}`);
      return false;
    }
  }

  async function fetchScannerSnapshot() {
    const activeKey = key().trim();
    if (!activeKey) {
      setRunHint("Connect in Settings to scan live NSE movers.");
      setRunHintTone("bad");
      return false;
    }

    const f = scannerFilters();
    const minPrice = parseOptionalNonNeg(f.minPrice) ?? 0;
    const maxPrice = parseOptionalPositive(f.maxPrice);
    if (maxPrice !== null && maxPrice < minPrice) {
      setRunHint("Max price must be greater than or equal to Min price.");
      setRunHintTone("bad");
      return false;
    }

    setRunHint("");
    return poll.refresh({
      category: f.category,
      universe: f.universe,
      min_price: minPrice,
      max_price: maxPrice,
      min_chg_pct: parseOptionalPositive(f.minChgPct),
      max_chg_pct: parseOptionalPositive(f.maxChgPct),
      min_1m_rs: parseOptionalNonNeg(f.min1mRs) ?? 0,
      lookback_min: f.lookbackMin ?? 1,
      bar_min: f.barMin ?? 1,
      measure: f.measure ?? "net",
      direction: f.direction ?? "both",
      only_actionable: Boolean(f.onlyActionable),
      limit: f.limit || 60,
      page_size: f.pageSize || 10,
    });
  }

  function disposeScanner() {
    resetScannerData();
    poll.dispose();
  }

  return {
    sortState, setSortState, currentPage, setCurrentPage,
    scannerData,
    scannerFilters,
    scannerViews,
    scannerActiveViewId,
    scannerDefaultFilters,
    scannerPreferencesHint,
    scannerPreferencesSupported,
    loadScannerPreferences,
    updateScannerFilters,
    selectScannerCategory,
    resetScannerFilters,
    resetScannerFiltersOnServer,
    saveScannerView,
    deleteScannerView,
    applyScannerView,
    saveCurrentFiltersAsDefaults,
    scannerIntervalSec: poll.interval,
    setScannerIntervalSec: poll.setInterval,
    scannerPausedReason: poll.paused,
    scannerRefreshError: poll.error,
    lastScannerSuccessAt: poll.lastSuccess,
    running: poll.running,
    resume: poll.resume,
    startScannerLoop: fetchScannerSnapshot,
    refreshScannerNow: fetchScannerSnapshot,
    stopScannerLoop: poll.leave,
    resetScannerData,
    disposeScanner,
  };
}
