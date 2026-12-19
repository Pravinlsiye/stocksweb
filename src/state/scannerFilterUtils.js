/** Must match stockapi CURRENT_SCANNER_PREFERENCES_VERSION. Bump when filter fields change. */
export const SCANNER_FILTER_SCHEMA_VERSION = 1;

export const SCANNER_FILTER_UI_KEYS = [
  "category",
  "universe",
  "minPrice",
  "maxPrice",
  "minChgPct",
  "maxChgPct",
  "min1mRs",
  "lookbackMin",
  "barMin",
  "measure",
  "direction",
  "onlyActionable",
  "pageSize",
  "limit",
];

export const VALID_LOOKBACK_MIN = new Set([1, 3, 5, 10, 15]);
export const VALID_BAR_MIN = new Set([1, 2, 5, 15, 30, 60]);
export const VALID_MEASURE = new Set(["net", "big"]);
export const VALID_DIRECTION = new Set(["both", "up", "down"]);

export const DEFAULT_SCANNER_FILTERS = {
  category: "burst_1m",
  universe: "nse_all",
  minPrice: "100",
  maxPrice: "3000",
  minChgPct: "",
  maxChgPct: "",
  min1mRs: "5",
  lookbackMin: 1,
  barMin: 1,
  measure: "net",
  direction: "both",
  onlyActionable: false,
  pageSize: 10,
  limit: 60,
};

export function effectiveLookbackMin(lookbackMin, barMin) {
  const lb = VALID_LOOKBACK_MIN.has(Number(lookbackMin)) ? Number(lookbackMin) : 1;
  const bar = VALID_BAR_MIN.has(Number(barMin)) ? Number(barMin) : 1;
  const barsNeeded = Math.max(1, Math.ceil(lb / bar));
  return barsNeeded * bar;
}

export function normalizeScannerFilters(saved = {}) {
  const VALID_CATEGORIES = new Set([
    "burst_1m",
    "gainers",
    "losers",
    "high_52w",
    "low_52w",
    "active_value",
    "active_volume",
  ]);
  const category = VALID_CATEGORIES.has(saved.category) ? saved.category : DEFAULT_SCANNER_FILTERS.category;
  const universe = saved.universe === "watchlist" ? "watchlist" : "nse_all";
  const parsedPageSize = Number(saved.pageSize);
  const parsedLimit = Number(saved.limit);
  const parsedLookback = Number(saved.lookbackMin);
  const parsedBar = Number(saved.barMin);
  return {
    category,
    universe,
    minPrice: saved.minPrice !== undefined ? String(saved.minPrice) : DEFAULT_SCANNER_FILTERS.minPrice,
    maxPrice: saved.maxPrice !== undefined ? String(saved.maxPrice) : DEFAULT_SCANNER_FILTERS.maxPrice,
    minChgPct: saved.minChgPct !== undefined ? String(saved.minChgPct) : DEFAULT_SCANNER_FILTERS.minChgPct,
    maxChgPct: saved.maxChgPct !== undefined ? String(saved.maxChgPct) : DEFAULT_SCANNER_FILTERS.maxChgPct,
    min1mRs: saved.min1mRs !== undefined ? String(saved.min1mRs) : DEFAULT_SCANNER_FILTERS.min1mRs,
    lookbackMin: VALID_LOOKBACK_MIN.has(parsedLookback) ? parsedLookback : DEFAULT_SCANNER_FILTERS.lookbackMin,
    barMin: VALID_BAR_MIN.has(parsedBar) ? parsedBar : DEFAULT_SCANNER_FILTERS.barMin,
    measure: VALID_MEASURE.has(saved.measure) ? saved.measure : DEFAULT_SCANNER_FILTERS.measure,
    direction: VALID_DIRECTION.has(saved.direction) ? saved.direction : DEFAULT_SCANNER_FILTERS.direction,
    onlyActionable: Boolean(saved.onlyActionable),
    pageSize: new Set([10, 15, 25, 50]).has(parsedPageSize) ? parsedPageSize : DEFAULT_SCANNER_FILTERS.pageSize,
    limit: Number.isFinite(parsedLimit) && parsedLimit >= 50 ? Math.min(100, parsedLimit) : 60,
  };
}