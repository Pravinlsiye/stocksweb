import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { setImmediate } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { createRoot } from "solid-js";
import { getStocksApiBaseUrl } from "../src/api/stocksClient.js";
import { formatNewsTime } from "../src/components/newsFormat.js";
import { createStocksState } from "../src/state/createStocksState.js";
import {
  directionTone,
  formatBarTimestamp,
  formatDuration,
  isUrgentMonitorAction,
  monitorActionTone,
  num,
  pct,
  rupees,
  warningTone,
} from "../src/utils/format.js";

test("formatNewsTime shows a short India timestamp", () => {
  assert.equal(formatNewsTime(""), "");
  assert.equal(formatNewsTime("not-a-date"), "not-a-date");
  assert.match(formatNewsTime("2026-12-14T05:00:00Z"), /14/);
});

test("formatting helpers avoid em-dash and en-dash characters", () => {
  assert.equal(num(null), "-");
  assert.equal(pct(undefined), "-");
  assert.equal(rupees(NaN), "-");
  assert.equal(pct(1.25), "+1.25%");
  assert.equal(pct(-0.5), "-0.50%");
  assert.equal(rupees(-1250), "-₹1,250");
});

test("warningTone classifies positive, neutral, caution, and danger flags accurately", () => {
  assert.equal(warningTone("STRONG_VOLUME"), "up");
  assert.equal(warningTone("MARKET_CLOSED"), "neutral");
  assert.equal(warningTone("DATA_STALE"), "warn");
  assert.equal(warningTone("LOW_CONFIDENCE"), "warn");
  assert.equal(warningTone("RSI_OVERBOUGHT"), "down");
});

test("directionTone and duration/bar formatters handle edge cases", () => {
  assert.equal(directionTone("BULLISH"), "up");
  assert.equal(directionTone("SHORT (or AVOID LONG)"), "down");
  assert.equal(directionTone("NEUTRAL"), "");
  assert.equal(formatDuration(42), "42s");
  assert.equal(formatDuration(125), "2m 5s");
  assert.equal(formatBarTimestamp(""), "No local CSV bar");
});

test("monitorActionTone and isUrgentMonitorAction cover all NSE microstructure states", () => {
  assert.equal(monitorActionTone("ENTER LONG"), "up");
  assert.equal(monitorActionTone("HOLD"), "up");
  assert.equal(monitorActionTone("HOLD (TRAILING)"), "up");
  assert.equal(monitorActionTone("TRAIL SL TO COST"), "up");

  assert.equal(monitorActionTone("ENTER SHORT"), "down");
  assert.equal(monitorActionTone("EXIT NOW"), "down");
  assert.equal(monitorActionTone("EXIT NOW (MIS CUTOFF)"), "down");
  assert.equal(monitorActionTone("FEED DELAYED - HOLD OFF"), "down");
  assert.equal(monitorActionTone("FEED DELAYED - VERIFY ON BROKER"), "down");

  assert.equal(monitorActionTone("BOOK PARTIAL"), "warn");
  assert.equal(monitorActionTone("SQUARE OFF SOON (MIS CUTOFF)"), "warn");
  assert.equal(monitorActionTone("STALK PULLBACK"), "warn");
  assert.equal(monitorActionTone("ARMED BREAKOUT"), "warn");
  assert.equal(monitorActionTone("OPENING DISCOVERY - WAIT"), "warn");
  assert.equal(monitorActionTone("LATE SESSION - NO NEW MIS ENTRY"), "warn");
  assert.equal(monitorActionTone("HIGH COST RATIO - SKIP"), "warn");
  assert.equal(monitorActionTone("WAIT / CHOP"), "");

  assert.equal(isUrgentMonitorAction("EXIT NOW (MIS CUTOFF)"), true);
  assert.equal(isUrgentMonitorAction("SQUARE OFF SOON (MIS CUTOFF)"), true);
  assert.equal(isUrgentMonitorAction("ENTER LONG"), true);
  assert.equal(isUrgentMonitorAction("FEED DELAYED - VERIFY ON BROKER"), true);
  assert.equal(isUrgentMonitorAction("WAIT / CHOP"), false);
  assert.equal(isUrgentMonitorAction("OPENING DISCOVERY - WAIT"), false);
});

test("createStocksState aborts in-flight symbol request on rapid switch, forwards tracked_at/initial_sl, and flags refresh errors", async () => {
  const realFetch = globalThis.fetch;
  let abortedReliance = false;
  let resolveReliance;
  const postedBodies = [];
  let shouldFailNext = false;

  globalThis.fetch = async (url, opts = {}) => {
    const u = String(url);
    if (u.endsWith("/symbols")) {
      return new Response(JSON.stringify(["RELIANCE", "NIFTY 50"]), { status: 200 });
    }
    if (u.endsWith("/stocks")) {
      return new Response(JSON.stringify([]), { status: 200 });
    }
    if (u.endsWith("/health")) {
      return new Response(JSON.stringify({ status: "ok", market_status: "CLOSED" }), { status: 200 });
    }
    if (u.includes("/jobs")) {
      return new Response(JSON.stringify([]), { status: 200 });
    }
    if (u.endsWith("/monitor")) {
      if (shouldFailNext) {
        throw new Error("Gateway timeout");
      }
      const parsed = JSON.parse(opts.body || "{}");
      postedBodies.push(parsed);
      if (parsed.symbol === "RELIANCE") {
        opts.signal?.addEventListener("abort", () => {
          abortedReliance = true;
        });
        return await new Promise((resolve, reject) => {
          resolveReliance = () =>
            resolve(
              new Response(
                JSON.stringify({
                  kind: "monitor",
                  symbol: "RELIANCE",
                  market_open: false,
                  granularity: "1m",
                  micro: { ltp: 1285.0 },
                  entry_radar: { action: "WAIT / CHOP", stop_loss: 1278.0, side: "LONG" },
                }),
                { status: 200 },
              ),
            );
          opts.signal?.addEventListener("abort", () => {
            const err = new Error("Aborted");
            err.name = "AbortError";
            reject(err);
          });
        });
      }
      return new Response(
        JSON.stringify({
          kind: "monitor",
          symbol: "NIFTY 50",
          market_open: false,
          granularity: "1m",
          micro: { ltp: 24150.0 },
          entry_radar: { action: "ENTER LONG", stop_loss: 24110.0, side: "LONG" },
          position_advisor: parsed.position || null,
        }),
        { status: 200 },
      );
    }
    return new Response("{}", { status: 200 });
  };

  try {
    await createRoot(async (dispose) => {
      const state = createStocksState();
      state.monitor.setMonitorIntervalSec(0); // Pause timer in unit test
      state.setKey("test-key");
      const ok = await state.connect();
      assert.equal(ok, true);

      state.setAnalysisType("monitor");
      state.setSymbol("RELIANCE");
      const pReliance = state.runAnalysis();

      // Immediately switch to NIFTY 50 while RELIANCE is still in flight
      state.setSymbol("NIFTY 50");
      await state.runAnalysis();
      if (resolveReliance) resolveReliance();
      await pReliance;

      assert.equal(abortedReliance, true);
      assert.equal(state.monitor.monitorData()?.symbol, "NIFTY 50");
      assert.equal(state.monitor.monitorRefreshError(), "");

      // Track position and verify tracked_at + initial_sl (from entry_radar.stop_loss) are sent
      await state.monitor.trackPosition("LONG", 24150.0, 75);
      const lastBody = postedBodies[postedBodies.length - 1];
      assert.equal(lastBody.symbol, "NIFTY 50");
      assert.equal(lastBody.position.quantity, 75);
      assert.equal(lastBody.position.initial_sl, 24110.0);
      assert.equal(typeof lastBody.position.tracked_at, "string");

      // Simulate transient poll failure: stale snapshot remains visible WITH explicit monitorRefreshError
      shouldFailNext = true;
      const retryOk = await state.monitor.refreshMonitorNow();
      assert.equal(retryOk, false);
      assert.equal(state.monitor.monitorData()?.symbol, "NIFTY 50");
      assert.match(state.monitor.monitorRefreshError(), /Gateway timeout/);

      state.dispose();
      dispose();
    });
  } finally {
    globalThis.fetch = realFetch;
  }
});

test("scanner mode runs without a stock symbol, aborts stale tab scans, and hands off unlisted NSE movers to 1m monitor", async () => {
  const realFetch = globalThis.fetch;
  let abortedBurstScan = false;
  let resolveBurstScan;
  const scannerBodies = [];
  const monitorBodies = [];

  globalThis.fetch = async (url, opts = {}) => {
    const u = String(url);
    if (u.endsWith("/symbols")) {
      return new Response(JSON.stringify(["RELIANCE"]), { status: 200 });
    }
    if (u.endsWith("/stocks")) {
      return new Response(JSON.stringify([]), { status: 200 });
    }
    if (u.endsWith("/health")) {
      return new Response(JSON.stringify({ status: "ok", market_status: "OPEN" }), { status: 200 });
    }
    if (u.includes("/jobs")) {
      return new Response(JSON.stringify([]), { status: 200 });
    }
    if (u.endsWith("/scanner")) {
      const parsed = JSON.parse(opts.body || "{}");
      scannerBodies.push(parsed);
      if (parsed.category === "burst_1m") {
        opts.signal?.addEventListener("abort", () => {
          abortedBurstScan = true;
        });
        return await new Promise((resolve, reject) => {
          resolveBurstScan = () =>
            resolve(
              new Response(
                JSON.stringify({
                  kind: "scanner",
                  category: "burst_1m",
                  market_open: false,
                  candidate_count: 1,
                  top_picks: [],
                  items: [{ symbol: "PARAS", ltp: 1546.3, chg_1m_rs: 8.4 }],
                }),
                { status: 200 },
              ),
            );
          opts.signal?.addEventListener("abort", () => {
            const err = new Error("Aborted");
            err.name = "AbortError";
            reject(err);
          });
        });
      }
      return new Response(
        JSON.stringify({
          kind: "scanner",
          category: parsed.category,
          market_open: false,
          candidate_count: 2,
          top_picks: [{ symbol: "KSHINTL", ltp: 1123.2, call: { action: "SELL SHORT", confidence: 76 } }],
          items: [{ symbol: "KSHINTL", ltp: 1123.2, chg_1m_rs: -6.5 }],
        }),
        { status: 200 },
      );
    }
    if (u.endsWith("/monitor")) {
      const parsed = JSON.parse(opts.body || "{}");
      monitorBodies.push(parsed);
      return new Response(
        JSON.stringify({
          kind: "monitor",
          symbol: parsed.symbol,
          market_open: false,
          granularity: "1m",
          micro: { ltp: 1123.2 },
          entry_radar: { action: "ENTER SHORT", stop_loss: 1132.0, side: "SHORT" },
        }),
        { status: 200 },
      );
    }
    return new Response("{}", { status: 200 });
  };

  try {
    await createRoot(async (dispose) => {
      const state = createStocksState();
      assert.equal(typeof state.scanner.scannerPreferencesSupported, "function");
      state.scanner.setScannerIntervalSec(0);
      state.monitor.setMonitorIntervalSec(0);
      state.setKey("test-key");
      await state.connect();

      // Clear symbol completely - scanner mode must NOT require a stock name
      state.setSymbol("");
      state.setAnalysisType("scanner");
      // Switching to scanner auto-starts burst_1m with min_1m_rs = 5
      assert.equal(scannerBodies.length, 1);
      assert.equal(scannerBodies[0].category, "burst_1m");
      assert.equal(scannerBodies[0].min_1m_rs, 5);
      assert.equal(scannerBodies[0].lookback_min, 1);
      assert.equal(scannerBodies[0].bar_min, 1);
      assert.equal(scannerBodies[0].measure, "net");
      assert.equal(scannerBodies[0].direction, "both");
      assert.equal(scannerBodies[0].limit, 60);
      assert.equal(state.scanner.scannerFilters().pageSize, 10);

      state.scanner.updateScannerFilters({ pageSize: 25 }, { autoFetch: false });
      assert.equal(state.scanner.scannerFilters().pageSize, 25);

      // Rapidly switch category to losers while burst_1m is still in flight
      state.scanner.selectScannerCategory("losers");
      if (resolveBurstScan) resolveBurstScan();
      await setImmediate();

      assert.equal(abortedBurstScan, true);
      assert.equal(state.scanner.scannerData()?.category, "losers");
      assert.equal(scannerBodies[1].min_1m_rs, 5);
      assert.equal(scannerBodies[1].category, "losers");

      // 1-click handoff of unlisted NSE stock (KSHINTL) into 1-minute monitor
      state.openSymbolFromScanner("KSHINTL");
      await setImmediate();

      assert.equal(state.analysisType(), "monitor");
      assert.equal(state.symbol(), "KSHINTL");
      assert.equal(monitorBodies.length, 1);
      assert.equal(monitorBodies[0].symbol, "KSHINTL");
      assert.equal(monitorBodies[0].allow_unlisted, true);
      assert.equal(state.monitor.monitorData()?.symbol, "KSHINTL");

      state.dispose();
      dispose();
    });
  } finally {
    globalThis.fetch = realFetch;
  }
});

test("a new API address is used only after Save and connect", async () => {
  const realFetch = globalThis.fetch;
  const realStorage = globalThis.localStorage;
  const saved = new Map([["stocksapi.endpoint", "https://old.example"]]);
  globalThis.localStorage = {
    getItem: (key) => (saved.has(key) ? saved.get(key) : null),
    setItem: (key, value) => saved.set(key, String(value)),
    removeItem: (key) => saved.delete(key),
  };
  const seen = [];
  globalThis.fetch = async (url) => {
    const u = String(url);
    seen.push(u);
    if (u.endsWith("/symbols")) return new Response(JSON.stringify(["RELIANCE"]), { status: 200 });
    if (u.endsWith("/stocks")) return new Response(JSON.stringify([]), { status: 200 });
    if (u.endsWith("/health")) return new Response(JSON.stringify({ status: "ok" }), { status: 200 });
    if (u.includes("/jobs")) return new Response(JSON.stringify([]), { status: 200 });
    if (u.includes("/scanner/preferences")) return new Response("missing", { status: 404 });
    return new Response("{}", { status: 200 });
  };
  try {
    await createRoot(async (dispose) => {
      const state = createStocksState();
      state.setKey("test-key");
      state.setEndpoint("https://new.example");
      assert.equal(getStocksApiBaseUrl(), "https://old.example");
      assert.equal(state.connected(), false);
      assert.equal(await state.connect(), true);
      assert.equal(getStocksApiBaseUrl(), "https://new.example");
      assert.ok(seen.some((url) => url.startsWith("https://new.example/symbols")));
      state.dispose();
      dispose();
    });
  } finally {
    globalThis.fetch = realFetch;
    globalThis.localStorage = realStorage;
  }
});

test("a saved-views error other than 404 keeps the bar", async () => {
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.endsWith("/symbols")) return new Response(JSON.stringify(["RELIANCE"]), { status: 200 });
    if (u.endsWith("/stocks")) return new Response(JSON.stringify([]), { status: 200 });
    if (u.endsWith("/health")) return new Response(JSON.stringify({ status: "ok" }), { status: 200 });
    if (u.includes("/jobs")) return new Response(JSON.stringify([]), { status: 200 });
    if (u.includes("/scanner/preferences")) {
      return new Response(JSON.stringify({ detail: "unavailable" }), { status: 500 });
    }
    return new Response("{}", { status: 200 });
  };
  try {
    await createRoot(async (dispose) => {
      const state = createStocksState();
      state.setKey("test-key");
      assert.equal(await state.scanner.loadScannerPreferences(), false);
      assert.equal(state.scanner.scannerPreferencesSupported(), true);
      assert.match(state.scanner.scannerPreferencesHint(), /Saved filters unavailable/);
      state.dispose();
      dispose();
    });
  } finally {
    globalThis.fetch = realFetch;
  }
});

test("opening a refresh job leaves market movers so the report can show", async () => {
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.endsWith("/symbols")) return new Response(JSON.stringify(["RELIANCE"]), { status: 200 });
    if (u.endsWith("/stocks")) return new Response(JSON.stringify([]), { status: 200 });
    if (u.endsWith("/health")) return new Response(JSON.stringify({ status: "ok", market_status: "CLOSED" }), { status: 200 });
    if (u.endsWith("/jobs/job-1")) {
      return new Response(
        JSON.stringify({
          id: "job-1",
          type: "refresh",
          symbol: "RELIANCE",
          status: "succeeded",
          error: "",
          results: [{ script: "refresh", exit_code: 0, data: { kind: "refresh", symbol: "RELIANCE" } }],
        }),
        { status: 200 },
      );
    }
    if (u.includes("/jobs")) return new Response(JSON.stringify([]), { status: 200 });
    if (u.includes("/scanner/preferences")) return new Response("missing", { status: 404 });
    return new Response("{}", { status: 200 });
  };
  try {
    await createRoot(async (dispose) => {
      const state = createStocksState();
      state.setKey("test-key");
      state.setAnalysisType("scanner");
      assert.equal(await state.connect(), true);
      assert.equal(await state.openJob("job-1"), true);
      assert.equal(state.analysisType(), "intraday");
      assert.equal(state.jobResults()[0].data.kind, "refresh");
      state.dispose();
      dispose();
    });
  } finally {
    globalThis.fetch = realFetch;
  }
});

test("JSX components do not contain raw \\uXXXX unicode escape text", () => {
  const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "src", "components");
  const files = fs.readdirSync(rootDir).filter((f) => f.endsWith(".jsx"));
  assert.ok(files.length > 0);
  for (const file of files) {
    const src = fs.readFileSync(path.join(rootDir, file), "utf8");
    assert.doesNotMatch(src, /\\u[0-9a-fA-F]{4}/, `${file} contains raw \\uXXXX escape`);
  }
});
