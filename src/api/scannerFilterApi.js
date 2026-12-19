import { normalizeScannerFilters } from "../state/scannerFilterUtils.js";

function optionalNumber(raw) {
  if (raw === "" || raw === null || raw === undefined) return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

export function uiFiltersToApi(ui) {
  const f = normalizeScannerFilters(ui);
  return {
    category: f.category,
    universe: f.universe,
    min_price: optionalNumber(f.minPrice) ?? 0,
    max_price: optionalNumber(f.maxPrice),
    min_chg_pct: optionalNumber(f.minChgPct),
    max_chg_pct: optionalNumber(f.maxChgPct),
    min_1m_rs: optionalNumber(f.min1mRs) ?? 0,
    lookback_min: f.lookbackMin,
    bar_min: f.barMin,
    measure: f.measure,
    direction: f.direction,
    only_actionable: Boolean(f.onlyActionable),
    limit: f.limit,
    page_size: f.pageSize,
  };
}

export function apiFiltersToUi(api) {
  if (!api || typeof api !== "object") return normalizeScannerFilters({});
  return normalizeScannerFilters({
    category: api.category,
    universe: api.universe,
    minPrice: api.min_price,
    maxPrice: api.max_price ?? "",
    minChgPct: api.min_chg_pct ?? "",
    maxChgPct: api.max_chg_pct ?? "",
    min1mRs: api.min_1m_rs ?? "",
    lookbackMin: api.lookback_min,
    barMin: api.bar_min,
    measure: api.measure,
    direction: api.direction,
    onlyActionable: api.only_actionable,
    limit: api.limit,
    pageSize: api.page_size,
  });
}