import { createSignal } from "solid-js";
import { apiFiltersToUi, uiFiltersToApi } from "../api/scannerFilterApi.js";
import { apiRequest } from "../api/stocksClient.js";
import { createLivePolling } from "./livePolling.js";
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

const DEFAULT_FILTERS = DEFAULT_SCANNER_FILTERS;

function normalizeInitialFilters() {
  return normalizeScannerFilters(readJsonObject(SCANNER_FILTERS_STORAGE));
}

export function createScannerSlice(deps) {
  const {
    key,
    connected,
    sessionSignal,
    analysisType,
    setRunHint,
    setRunHintTone,
  } = deps;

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
    async request(signal, filters) {
      const report = await apiRequest(key().trim(), "/scanner", {
        method: "POST", signal, body: JSON.stringify({ ...filters, page_size: scannerFilters().pageSize }),
      });
      if (!Array.isArray(report?.items)) throw new Error("Invalid movers response.");
      return report;
    },
  });

  function resetScannerData() {
    poll.reset();
    setSortState({ field: "default", dir: "desc" });
    setCurrentPage(1);
    setScannerViews([]);
    setScannerActiveViewId("");
    setScannerDefaultFilters({ ...DEFAULT_FILTERS });
    setScannerPreferencesHint("");
    setScannerPreferencesSupported(null);
    if (persistLastTimerId !== null) globalThis.clearTimeout(persistLastTimerId);
    persistLastTimerId = null;
  }

  function schedulePersistLastToServer() {
    if (!connected() || scannerPreferencesSupported() === false) return;
    if (persistLastTimerId !== null) globalThis.clearTimeout(persistLastTimerId);
    persistLastTimerId = globalThis.setTimeout(() => {
      persistLastTimerId = null;
      void persistLastToServer();
    }, 800);
  }

  async function persistLastToServer() {
    const signal = sessionSignal();
    try {
      await apiRequest(key().trim(), "/scanner/preferences/last", {
        method: "PUT",
        signal,
        body: JSON.stringify({
          filters: uiFiltersToApi(scannerFilters()),
          active_view_id: scannerActiveViewId() || "",
        }),
      });
    } catch (error) {
      if (!signal.aborted && error.status !== 404) {
        setScannerPreferencesHint(`Could not save filters: ${error.message}`);
      }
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
    if (applyLast && prefs.active_view_id !== undefined) {
      setScannerActiveViewId(prefs.active_view_id ? String(prefs.active_view_id) : "");
    }
  }

  async function loadScannerPreferences() {
    const activeKey = key().trim();
    if (!activeKey) return false;
    const signal = sessionSignal();
    const initialFilters = scannerFilters();
    try {
      const prefs = await apiRequest(activeKey, "/scanner/preferences", { signal });
      if (signal.aborted) return false;
      setScannerPreferencesHint("");
      const applyLast = initialFilters === scannerFilters() && (!poll.params() || analysisType() === "scanner");
      applyPreferencesSnapshot(prefs, { applyLast });
      setScannerPreferencesSupported(true);
      if (applyLast && poll.params() && Object.keys(initialFilters).some((k) => initialFilters[k] !== scannerFilters()[k])) {
        void fetchScannerSnapshot();
      }
      return true;
    } catch (error) {
      if (signal.aborted) return false;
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
    if (!validPriceRange(next)) return false;
    if (persistViewId !== undefined) {
      setScannerActiveViewId(persistViewId ? String(persistViewId) : "");
    } else if (Object.keys(patch).length > 0) {
      setScannerActiveViewId("");
    }
    persistFilters(next);
    if (autoFetch && analysisType() === "scanner" && connected()) {
      setCurrentPage(1);
      void fetchScannerSnapshot();
    }
    return true;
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
    const signal = sessionSignal();
    try {
      const prefs = await apiRequest(activeKey, "/scanner/preferences/reset", { method: "POST", signal });
      if (signal.aborted) return false;
      applyPreferencesSnapshot(prefs);
      setCurrentPage(1);
      if (analysisType() === "scanner") {
        await fetchScannerSnapshot();
      }
      if (signal.aborted) return false;
      setScannerPreferencesHint("Reset to default filters.");
      return true;
    } catch (error) {
      if (signal.aborted) return false;
      setScannerPreferencesHint(`Reset failed: ${error.message}`);
      return false;
    }
  }

  async function saveScannerView(name) {
    const activeKey = key().trim();
    const clean = String(name || "").trim();
    if (!activeKey || !clean) return false;
    const signal = sessionSignal();
    const filters = scannerFilters();
    try {
      const res = await apiRequest(activeKey, "/scanner/views", {
        method: "POST",
        signal,
        body: JSON.stringify({
          name: clean,
          filters: uiFiltersToApi(filters),
        }),
      });
      if (signal.aborted) return false;
      applyPreferencesSnapshot(res.preferences, { applyLast: false });
      if (filters === scannerFilters()) setScannerActiveViewId(res.view.id);
      setScannerPreferencesHint(`Saved view "${clean}".`);
      return true;
    } catch (error) {
      if (signal.aborted) return false;
      setScannerPreferencesHint(`Save view failed: ${error.message}`);
      return false;
    }
  }

  async function deleteScannerView(viewId) {
    const activeKey = key().trim();
    if (!activeKey || !viewId) return false;
    const signal = sessionSignal();
    try {
      const prefs = await apiRequest(activeKey, `/scanner/views/${encodeURIComponent(viewId)}`, {
        method: "DELETE", signal,
      });
      if (signal.aborted) return false;
      applyPreferencesSnapshot(prefs, { applyLast: false });
      if (scannerActiveViewId() === viewId) setScannerActiveViewId("");
      setScannerPreferencesHint("View deleted.");
      return true;
    } catch (error) {
      if (signal.aborted) return false;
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
    const signal = sessionSignal();
    try {
      const prefs = await apiRequest(activeKey, "/scanner/preferences/defaults", {
        method: "PUT", signal,
        body: JSON.stringify(uiFiltersToApi(scannerFilters())),
      });
      if (signal.aborted) return false;
      applyPreferencesSnapshot(prefs, { applyLast: false });
      setScannerPreferencesHint("Saved as default filters.");
      return true;
    } catch (error) {
      if (signal.aborted) return false;
      setScannerPreferencesHint(`Save defaults failed: ${error.message}`);
      return false;
    }
  }

  function validPriceRange(filters) {
    const { min_price, max_price } = uiFiltersToApi(filters);
    if (max_price !== null && max_price < min_price) {
      setRunHint("Max price must be greater than or equal to Min price.");
      setRunHintTone("bad");
      return false;
    }
    return true;
  }

  async function fetchScannerSnapshot() {
    if (!connected()) {
      setRunHint("Connect in Settings to scan live NSE movers.");
      setRunHintTone("bad");
      return false;
    }
    if (!validPriceRange(scannerFilters())) return false;
    setRunHint("");
    return poll.refresh(uiFiltersToApi(scannerFilters()));
  }

  function disposeScanner() {
    resetScannerData();
    poll.dispose();
  }

  return {
    sortState, setSortState, currentPage, setCurrentPage,
    scannerData: poll.report,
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
    resume: () => poll.params() ? poll.resume() : fetchScannerSnapshot(),
    startScannerLoop: fetchScannerSnapshot,
    refreshScannerNow: fetchScannerSnapshot,
    stopScannerLoop: poll.leave,
    resetScannerData,
    disposeScanner,
  };
}
