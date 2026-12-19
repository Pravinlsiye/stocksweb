import test from "node:test";
import assert from "node:assert/strict";
import { apiFiltersToUi, uiFiltersToApi } from "../src/api/scannerFilterApi.js";

test("uiFiltersToApi and apiFiltersToUi round-trip core fields", () => {
  const ui = {
    category: "burst_1m",
    universe: "nse_all",
    minPrice: "100",
    maxPrice: "3000",
    minChgPct: "",
    maxChgPct: "9.5",
    min1mRs: "5",
    lookbackMin: 3,
    barMin: 1,
    measure: "big",
    direction: "up",
    onlyActionable: true,
    pageSize: 25,
    limit: 60,
  };
  const api = uiFiltersToApi(ui);
  assert.equal(api.min_price, 100);
  assert.equal(api.max_chg_pct, 9.5);
  assert.equal(api.lookback_min, 3);
  assert.equal(api.measure, "big");
  const back = apiFiltersToUi(api);
  assert.equal(back.min1mRs, "5");
  assert.equal(back.lookbackMin, 3);
  assert.equal(back.pageSize, 25);
});