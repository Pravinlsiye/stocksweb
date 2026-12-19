import test from "node:test";
import assert from "node:assert/strict";
import {
  SCANNER_FILTER_SCHEMA_VERSION,
  SCANNER_FILTER_UI_KEYS,
  effectiveLookbackMin,
  normalizeScannerFilters,
} from "../src/state/scannerFilterUtils.js";

test("scanner filter UI schema version and keys are stable", () => {
  assert.equal(SCANNER_FILTER_SCHEMA_VERSION, 1);
  const normalized = normalizeScannerFilters({});
  assert.equal(Object.keys(normalized).length, SCANNER_FILTER_UI_KEYS.length);
  for (const key of SCANNER_FILTER_UI_KEYS) {
    assert.ok(key in normalized, `missing UI filter key: ${key}`);
  }
});

test("effectiveLookbackMin rounds up to whole bars", () => {
  assert.equal(effectiveLookbackMin(3, 30), 30);
  assert.equal(effectiveLookbackMin(10, 2), 10);
  assert.equal(effectiveLookbackMin(1, 60), 60);
});

test("normalizeScannerFilters validates window fields", () => {
  const normalized = normalizeScannerFilters({
    lookbackMin: 99,
    barMin: 7,
    measure: "invalid",
    direction: "sideways",
    min1mRs: "12",
  });
  assert.equal(normalized.lookbackMin, 1);
  assert.equal(normalized.barMin, 1);
  assert.equal(normalized.measure, "net");
  assert.equal(normalized.direction, "both");
  assert.equal(normalized.min1mRs, "12");
});

test("normalizeScannerFilters keeps saved Rs threshold", () => {
  const normalized = normalizeScannerFilters({ min1mRs: "5" });
  assert.equal(normalized.min1mRs, "5");
});