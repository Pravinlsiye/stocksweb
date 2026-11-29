import assert from "node:assert/strict";
import test from "node:test";
import { createRoot } from "solid-js";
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
      state.setMonitorIntervalSec(0); // Pause timer in unit test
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
      assert.equal(state.monitorData()?.symbol, "NIFTY 50");
      assert.equal(state.monitorRefreshError(), "");

      // Track position and verify tracked_at + initial_sl (from entry_radar.stop_loss) are sent
      await state.trackPosition("LONG", 24150.0, 75);
      const lastBody = postedBodies[postedBodies.length - 1];
      assert.equal(lastBody.symbol, "NIFTY 50");
      assert.equal(lastBody.position.quantity, 75);
      assert.equal(lastBody.position.initial_sl, 24110.0);
      assert.equal(typeof lastBody.position.tracked_at, "string");

      // Simulate transient poll failure: stale snapshot remains visible WITH explicit monitorRefreshError
      shouldFailNext = true;
      const retryOk = await state.refreshMonitorNow();
      assert.equal(retryOk, false);
      assert.equal(state.monitorData()?.symbol, "NIFTY 50");
      assert.match(state.monitorRefreshError(), /Gateway timeout/);

      state.dispose();
      dispose();
    });
  } finally {
    globalThis.fetch = realFetch;
  }
});
