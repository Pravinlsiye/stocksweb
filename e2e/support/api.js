export const MOCK_ORIGIN = "http://127.0.0.1:4173/mock";
export const API_KEY = "test-key";

const DEFAULT_SCANNER_FILTERS = {
  category: "burst_1m",
  universe: "nse_all",
  min_price: 100,
  max_price: 3000,
  min_chg_pct: null,
  max_chg_pct: null,
  min_1m_rs: 5,
  lookback_min: 1,
  bar_min: 1,
  measure: "net",
  direction: "both",
  only_actionable: false,
  limit: 60,
  page_size: 10,
};

function createScannerData() {
  const symbols = [
    "RELIANCE", "TCS", "HDFCBANK", "INFY", "ICICIBANK", "SBIN", "LT",
    "ITC", "BHARTIARTL", "TATAMOTORS", "AXISBANK", "WIPRO", "MARUTI",
    "SUNPHARMA", "ONGC", "NTPC", "TATASTEEL", "HINDUNILVR", "POWERGRID",
    "BAJFINANCE", "ADANIENT", "COALINDIA", "TECHM", "INDUSINDBK", "JSWSTEEL",
  ];
  const items = symbols.map((symbol, index) => {
    const ltp = 1500.5 + index * 6;
    return {
      symbol,
      name: `${symbol} Industries`,
      ltp,
      chg_1m_rs: 4.5 + (index % 5),
      chg_1m_pct: 0.3,
      chg_5m_rs: 7.5,
      chg_rs: 12.5 - index,
      chg_pct: (12.5 - index) / (ltp - 12.5 + index) * 100,
      prev_close: ltp - 12.5 + index,
      open: ltp - 12.5,
      low: ltp - 18,
      high: ltp + 8,
      turnover_cr: 42.8 + index,
      volume: 180000 + index * 1200,
      rvol_pace: 1.7,
      window_net_rs: 5.5,
      window_max_up_rs: 9.5,
      window_max_down_rs: -2.0,
      window_bars_used: 5,
      call: {
        action: index === 1 ? "SELL SHORT" : "BUY LONG",
        actionable: true,
        confidence: 74,
        entry: ltp,
        stop_loss: index === 1 ? ltp + 12 : ltp - 12,
        target_1: index === 1 ? ltp - 20 : ltp + 20,
        rr_t1: 1.67,
        reason: ["Momentum above VWAP", "Reversal at resistance", "Breakout above session high"][index] || "Volume above average",
      },
    };
  });
  return {
    kind: "scanner",
    generated_at: "2026-12-14T10:15:05+05:30",
    market_open: true,
    total_candidates: items.length,
    items,
    top_picks: items.slice(0, 3),
  };
}

function createScannerPreferences() {
  return {
    schema_version: 1,
    defaults: { ...DEFAULT_SCANNER_FILTERS },
    last: { ...DEFAULT_SCANNER_FILTERS },
    active_view_id: null,
    views: [],
    updated_at: "2026-12-14T05:00:00Z",
  };
}

export function monitorReport(payload) {
  const symbol = payload.symbol;
  const position = payload.position;
  return {
    kind: "monitor",
    symbol,
    generated_at: "2026-12-14T10:15:05+05:30",
    session_date: "2026-12-14",
    last_bar_time: "10:15",
    granularity: "1m",
    market_open: true,
    data_source: "live",
    feed_status: "LIVE",
    lag_seconds: 2,
    micro: {
      ltp: 1500.5,
      open: 1494.5,
      chg_pct: 0.4,
      low: 1488,
      high: 1512,
      roc_1m_pct: 0.2,
      roc_3m_pct: 0.5,
      roc_5m_pct: 0.8,
      vwap: 1498,
      vwap_dist_pts: 2.5,
      vwap_dist_atr: 0.4,
      rvol_tod: 1.4,
      candle_pressure: { buy_pressure_pct: 64, state: "BUY_ABSORPTION" },
      supertrend_1m: "BULL",
      supertrend_5m: "BULL",
      rsi_1m: 61,
      rsi_5m: 58,
      ema9: 1499,
      ema21: 1496,
      macd_slope: "ACCELERATING_UP",
    },
    tape: [1494.5, 1496, 1498, 1496.5, 1497.5, 1499, 1498, 1501, 1503, 1500, 1502, 1503, 1507, 1505, 1504, 1500.5]
      .map((close, i) => ({
        time: `10:${String(i).padStart(2, "0")}`, close, volume: 12000 + i * 320,
        vwap: 1495 + i * 0.2, ema9: 1495 + i * 0.45,
      })),
    levels: {
      box_15m_low: 1490,
      box_15m_high: 1510,
      orb_low: 1485,
      orb_high: 1508,
      nearest_support: 1490,
      nearest_resistance: 1520,
    },
    forecast: {
      horizon_bias: "BULLISH",
      confidence: 61,
      impulse_score: 12,
      p_up: 55,
      p_flat: 22,
      p_down: 23,
      sample_size: 42,
      horizon_5m: { p25: 1498, median: 1505, median_pct: 0.3, p75: 1512 },
      horizon_10m: { p25: 1495, median: 1510, median_pct: 0.6, p75: 1521 },
      horizon_15m: { p25: 1492, median: 1515, median_pct: 1.0, p75: 1528 },
    },
    entry_radar: {
      action: "WATCH",
      side: "LONG",
      trigger_condition: "Hold above VWAP",
      trigger_price: 1502,
      entry_zone: [1499, 1502],
      stop_loss: 1488,
      risk_pts: 14,
      scalp_target_1: 1520,
      runner_target_2: 1535,
      p_target_first: 61,
      p_stop_first: 39,
      net_rr_t1: 1.21,
      net_ev_total: 360,
      net_ev_per_share: 3.60,
      quantity: 100,
      est_roundtrip_cost: 72,
      cost_pct_of_risk: 24,
      reasons: ["Price is above VWAP."],
    },
    position_advisor: position
      ? {
          side: position.side,
          quantity: position.quantity,
          entry_price: position.entry_price,
          initial_sl: position.initial_sl || (position.side === "LONG" ? position.entry_price - 10 : position.entry_price + 10),
          exit_action: "HOLD",
          net_pnl: 125,
          pnl_pct: 0.8,
          r_multiple: 0.4,
          est_cost: 72,
          trailing_sl: 1490,
          next_target: 1520,
          peak_favorable_price: 1508,
          peak_r_multiple: 0.6,
          reasons: ["Stop remains below the latest closed bar."],
        }
      : null,
  };
}

export function createApiState() {
  return {
    symbols: ["HDFCBANK", "NIFTY 50", "RELIANCE", "TCS"],
    marketStatus: "OPEN",
    apiBuildLabel: "26-12-20-13.00-v1.0.0",
    scannerSchemaVersion: 1,
    rejectKey: false,
    analyzeStatus: 200,
    analyzeGate: null,
    analyzeRequests: [],
    jobResult,
    analyzeDetail: "Analysis service unavailable.",
    newsStatus: 200,
    newsGate: null,
    newsRequests: [],
    newsDetail: "News unavailable.",
    newsSources: {
      google_news: { count: 1, error: null },
      yahoo_finance: { count: 1, error: null },
    },
    newsItemsFor(symbol) {
      return [
        {
          title: `${symbol} plant walkthrough`,
          url: `https://finance.example/${encodeURIComponent(symbol)}/story`,
          source: "Yahoo Finance",
          published_at: "2026-12-14T04:30+00:00",
        },
        {
          title: `${symbol} order win`,
          url: `https://news.example/${encodeURIComponent(symbol)}/order`,
          source: "Desk",
          published_at: "2026-12-14T04:00+00:00",
        },
      ];
    },
    jobs: [],
    jobsStatus: 200,
    scannerStatus: 200,
    scannerDetail: "Scanner unavailable.",
    scannerGate: null,
    scannerData: createScannerData(),
    scannerRequests: [],
    scannerPreferencesStatus: 404,
    scannerPreferencesDetail: "not found",
    scannerPreferences: createScannerPreferences(),
    preferenceWrites: [],
    monitorStatus: 200,
    monitorDetail: "Monitor unavailable.",
    monitorGate: null,
    monitorRequests: [],
    monitorReport,
    geminiStatus: 200,
    geminiDetail: "Gemini unavailable.",
    geminiAnswer: "The active report is internally consistent.",
    geminiCalls: [],
    addStatus: 200,
    refreshGate: null,
  };
}

export function jobResult(type, symbol) {
  const data = {
    kind: type,
    symbol,
    generated_at: "2026-12-14T10:15:05+05:30",
    session_date: "2026-12-14",
    bias: "BULLISH",
    setup_quality: "Strong",
    risk_level: "Moderate",
    call: { direction: "LONG" },
    score: { bull: 3, bear: 1, bull_count: 3, bear_count: 1 },
    quote: { ltp: 1500.5, chg_pct: 1.25, volume_state: "STRONG" },
    market_status: "OPEN",
    data_freshness: "LIVE",
    confidence_pct: 72,
    latest: { prediction: "up", probability_up: 0.62, as_of_bar: "10:15" },
    day: "Monday",
  };
  if (type === "intraday") {
    data.risk_pct = 0.83;
    data.call = {
      direction: "LONG",
      entry_low: 1498,
      entry_high: 1500.5,
      reference_entry: 1500.5,
      stop_loss: 1488,
      risk_pts: 12.5,
      entry_distance_pts: 0,
      entry_distance_pct: 0,
      stop_distance_pts: 12.5,
      stop_distance_pct: 0.83,
      sl_pnl_per_100: -1250,
      targets: [
        { price: 1520, pts: 19.5, rr: 1.56, pnl_per_100: 1950 },
        { price: 1535, pts: 34.5, rr: 2.76, pnl_per_100: 3450 },
        { price: 1545, pts: 44.5, rr: 3.56, pnl_per_100: 4450 },
      ],
      setup_quality: "Strong",
      risk_level: "Moderate",
    };
    data.quote = {
      ...data.quote, open: 1482, high: 1512, low: 1480, vwap: 1498, above_vwap: true,
      atr: 4.8, volume: 180000, last_bar_volume: 18000, avg_bar_volume: 12000,
    };
    data.indicators = {
      ema9: 1499, ema21: 1496, ema50: 1492, ema200_daily: 1450, rsi14: 61,
      macd: 1.5, macd_signal: 1.2, macd_hist: 0.3, supertrend: "BULLISH",
      bb: { lower: 1488, upper: 1508, position_pct: 62.5 },
    };
    data.pivots = { R2: 1520, R1: 1510, P: 1500, S1: 1490, S2: 1480 };
    data.pattern = {
      day: "Monday", pattern_dow: "Monday", current_slot: "10:15", current_bias: "BULLISH",
      historical_sessions: 42, cum_at_slot: 0.45, buy_zone_count: 2, sell_zone_count: 1,
      path: { "09:15": 0, "09:45": 0.22, "10:15": 0.45 },
      today_path: { "09:15": 0, "09:45": 0.8, "10:15": 1.25 },
    };
    data.signals = [
      { side: "bull", label: "Price above VWAP", weight: 1 },
      { side: "bull", label: "EMA 9 above EMA 21", weight: 1 },
      { side: "bull", label: "Positive MACD histogram", weight: 1 },
      { side: "bear", label: "Below session high", weight: 1 },
    ];
    data.candles = [
      { time: "09:40", open: 1492, high: 1495, low: 1491, close: 1494, volume: 11200 },
      { time: "09:45", open: 1494, high: 1498, low: 1493, close: 1497, volume: 12800 },
      { time: "09:50", open: 1497, high: 1498, low: 1494, close: 1495, volume: 10900 },
      { time: "09:55", open: 1495, high: 1500, low: 1495, close: 1499, volume: 13800 },
      { time: "10:00", open: 1499, high: 1512, low: 1498, close: 1507, volume: 20200 },
      { time: "10:05", open: 1507, high: 1508, low: 1501, close: 1502, volume: 15600 },
      { time: "10:10", open: 1502, high: 1503, low: 1497, close: 1498, volume: 13200 },
      { time: "10:15", open: 1498, high: 1502, low: 1498, close: 1500.5, volume: 18000 },
    ];
  }
  if (type === "predict") {
    data.target_day = "Tuesday";
    data.target_date = "2026-12-15";
    data.outlook = {
      direction: "BULLISH",
      confidence: "Medium",
      up_rate_pct: 61,
      z: 0.8,
      basis: "recent_3m",
      n: 42,
      avg_chg_pct: 0.7,
      avg_gap_pct: 0.2,
    };
    data.prev_session = {
      actual_day: "Monday",
      date: "2026-12-14",
      open: 1490,
      close: 1500.5,
      high: 1512,
      low: 1488,
      chg_pct: 0.7,
      range_pts: 24,
    };
    data.category = { label: "positive session" };
    data.notes = ["Historical pattern is a guide, not a guarantee."];
  }
  if (type === "pattern") {
    data.historical_sessions = 42;
    data.stats = {
      recent_3m: { n: 12, win_pct: 58, avg_pct: 0.4, best_pct: 1.8, worst_pct: -1.1 },
      all_time: { n: 42, win_pct: 55, avg_pct: 0.3, best_pct: 2.4, worst_pct: -1.6 },
    };
    data.path = {
      recent_3m: { "09:15": 0, "09:30": 0.2, "09:45": 0.35 },
      all_time: { "09:15": 0, "09:30": 0.1, "09:45": 0.25 },
    };
    data.buy_zone_count = 2;
    data.sell_zone_count = 1;
    data.buy_windows = [];
    data.sell_windows = [];
  }
  if (type === "nextbar") {
    data.latest = {
      ...data.latest,
      bucket: {
        count: 26,
        bull: 16,
        hold: 1,
        fall: 9,
        bull_share: 0.6154,
        hold_share: 0.0385,
        fall_share: 0.3462,
        bull_median_pct: 0.002,
        fall_median_pct: -0.002,
      },
    };
    data.walk_forward = {
      bars_scored: 40,
      non_abstain: 12,
      coverage: 0.3,
      accuracy: 0.5,
      baseline_majority: 0.5,
      brier: 0.24,
      outcomes: {
        bull: 22,
        hold: 2,
        fall: 16,
        bull_share: 0.55,
        hold_share: 0.05,
        fall_share: 0.4,
        bull_median_pct: 0.0018,
        fall_median_pct: -0.0021,
        hold_median_pct: 0,
      },
    };
    data.recent_moves = [
      { as_of: "2026-12-18 15:15:00", change_pct: 0.0012, outcome: "bull" },
      { as_of: "2026-12-18 15:20:00", change_pct: 0, outcome: "hold" },
      { as_of: "2026-12-18 15:25:00", change_pct: -0.0015, outcome: "fall" },
    ];
    data.notes = [
      "Bull is a higher next close, fall is a lower next close, and hold is an unchanged close.",
    ];
  }
  const primary = { script: type === "intraday" ? "intraday_call.py" : `${type}.py`, exit_code: 0, data };
  const results = [primary];
  if (type === "intraday" || type === "predict") {
    const weekday = jobResult("pattern", symbol).results[0];
    weekday.data.day = type === "intraday" ? "Monday" : "Tuesday";
    if (type === "intraday") results.unshift(weekday);
    else results.push(weekday);
  }
  return {
    id: `job-${type}-${symbol}`,
    status: "succeeded",
    type,
    symbol,
    error: "",
    results,
  };
}

function json(route, status, body) {
  return route.fulfill({
    status,
    contentType: "application/json",
    body: JSON.stringify(body),
  });
}

export async function installApi(page, api) {
  await page.route("https://api.y2ksaas.com/**", (route) => json(route, 503, { detail: "offline" }));
  await page.route("https://generativelanguage.googleapis.com/**", async (route) => {
    const url = new URL(route.request().url());
    if (api.geminiStatus >= 400) {
      return json(route, api.geminiStatus, { error: { message: api.geminiDetail } });
    }
    if (url.pathname === "/v1beta/models") {
      return json(route, 200, {
        models: [{
          name: "models/gemini-3.5-flash-lite",
          displayName: "Gemini 3.5 Flash Lite",
          supportedGenerationMethods: ["generateContent"],
          inputTokenLimit: 100000,
          outputTokenLimit: 8000,
        }],
      });
    }
    if (url.pathname.endsWith(":generateContent")) {
      api.geminiCalls.push({
        path: url.pathname,
        body: route.request().postDataJSON(),
      });
      return json(route, 200, {
        candidates: [{
          content: {
            parts: [{ text: api.geminiAnswer }],
          },
        }],
        usageMetadata: {
          promptTokenCount: 48,
          candidatesTokenCount: 24,
          totalTokenCount: 72,
        },
      });
    }
    return json(route, 404, { error: { message: `unmocked ${url.pathname}` } });
  });
  await page.route(/\/mock\//, async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = decodeURIComponent(url.pathname.replace(/^\/mock/, "") || "/");
    const method = request.method();
    const key = request.headers()["x-api-key"];

    if (path === "/health" && method === "GET") {
      return json(route, 200, {
        market_status: api.marketStatus,
        api_build_label: api.apiBuildLabel,
        scanner_schema_version: api.scannerSchemaVersion,
      });
    }

    if (api.rejectKey || key !== API_KEY) {
      return json(route, 401, { detail: "invalid key" });
    }

    if (path === "/symbols" && method === "GET") {
      return json(route, 200, api.symbols);
    }
    if (path === "/stocks" && method === "GET") {
      return json(route, 200, api.symbols.map((symbol) => ({
        symbol, last_bar: symbol === "HDFCBANK" ? "2026-12-10 15:25" : "2026-12-11 15:25",
      })));
    }
    if (path === "/stocks" && method === "POST") {
      const body = request.postDataJSON();
      const symbol = String(body.symbol || "").toUpperCase();
      if (api.addStatus === 409 || api.symbols.includes(symbol)) {
        return json(route, 409, { detail: `${symbol} already exists` });
      }
      if (api.addStatus >= 400) {
        return json(route, api.addStatus, { detail: "Yahoo returned no bars" });
      }
      api.symbols = [...api.symbols, symbol].sort();
      return json(route, 200, {
        symbol,
        bars: 1200,
        first: "2026-09-01",
        last: "2026-12-14",
      });
    }
    if (path.startsWith("/stocks/") && path.endsWith("/refresh") && method === "POST") {
      const symbol = path.split("/")[2];
      if (api.refreshGate) await api.refreshGate;
      return json(route, 200, {
        id: "job-sync-one",
        status: "succeeded",
        results: [{
          exit_code: 0,
          data: {
            kind: "refresh",
            scope: symbol,
            updated: [{ symbol, new_bars: 3 }],
            unchanged: [],
            failed: [],
            duplicates_healed: 0,
          },
        }],
      });
    }
    if (path === "/scanner" && method === "POST") {
      const body = request.postDataJSON();
      api.scannerRequests.push(body);
      const report = { ...api.scannerData, category: body.category, universe: body.universe, filters: body };
      if (api.scannerGate) await api.scannerGate;
      if (api.scannerStatus >= 400) {
        return json(route, api.scannerStatus, { detail: api.scannerDetail });
      }
      return json(route, 200, report);
    }
    if (path === "/scanner/preferences" && method === "GET") {
      if (api.scannerPreferencesStatus >= 400) {
        return json(route, api.scannerPreferencesStatus, { detail: api.scannerPreferencesDetail });
      }
      return json(route, 200, api.scannerPreferences);
    }
    if (path === "/scanner/preferences/last" && method === "PUT") {
      const body = request.postDataJSON();
      api.preferenceWrites.push(body);
      api.scannerPreferences.last = body.filters;
      if (body.active_view_id != null) api.scannerPreferences.active_view_id = body.active_view_id || null;
      return json(route, 200, api.scannerPreferences);
    }
    if (path === "/scanner/preferences/defaults" && method === "PUT") {
      api.scannerPreferences.defaults = request.postDataJSON();
      return json(route, 200, api.scannerPreferences);
    }
    if (path === "/scanner/preferences/reset" && method === "POST") {
      api.scannerPreferences.last = { ...api.scannerPreferences.defaults };
      api.scannerPreferences.active_view_id = null;
      return json(route, 200, api.scannerPreferences);
    }
    if (path === "/scanner/views" && method === "POST") {
      const body = request.postDataJSON();
      const view = {
        id: `view-${api.scannerPreferences.views.length + 1}`,
        name: body.name,
        filters: body.filters,
        updated_at: "2026-12-14T05:00:00Z",
      };
      api.scannerPreferences.views = [...api.scannerPreferences.views, view];
      api.scannerPreferences.last = body.filters;
      api.scannerPreferences.active_view_id = view.id;
      return json(route, 201, { view, preferences: api.scannerPreferences });
    }
    if (path.startsWith("/scanner/views/") && method === "DELETE") {
      const viewId = path.slice("/scanner/views/".length);
      api.scannerPreferences.views = api.scannerPreferences.views.filter((view) => view.id !== viewId);
      if (api.scannerPreferences.active_view_id === viewId) {
        api.scannerPreferences.active_view_id = null;
      }
      return json(route, 200, api.scannerPreferences);
    }
    if (path === "/jobs" && method === "GET") {
      if (api.jobsStatus >= 400) {
        return json(route, api.jobsStatus, { detail: "Jobs unavailable." });
      }
      return json(route, 200, api.jobs);
    }
    if (path === "/jobs" && method === "POST") {
      const body = request.postDataJSON();
      const job = api.jobResult(body.type || "intraday", body.symbol);
      api.jobs = [job, ...api.jobs.filter((item) => item.id !== job.id)];
      return json(route, 202, { id: job.id, status: "queued" });
    }
    if (path.startsWith("/jobs/") && method === "GET") {
      const id = path.slice("/jobs/".length);
      const found = api.jobs.find((job) => job.id === id);
      return json(route, found ? 200 : 404, found || { detail: "missing job" });
    }
    if (path.startsWith("/jobs/") && method === "DELETE") {
      const id = path.slice("/jobs/".length);
      const job = api.jobs.find((item) => item.id === id);
      if (!job) return json(route, 404, { detail: "missing job" });
      if (job.status === "queued") {
        job.status = "failed";
        job.error = "cancelled by user";
        return json(route, 200, job);
      }
      api.jobs = api.jobs.filter((job) => job.id !== id);
      return json(route, 200, job);
    }
    if (path === "/analyze" && method === "POST") {
      const body = request.postDataJSON();
      api.analyzeRequests.push(body);
      if (api.analyzeGate) await api.analyzeGate;
      if (api.analyzeStatus >= 400) {
        return json(route, api.analyzeStatus, { detail: api.analyzeDetail });
      }
      return json(route, 200, api.jobResult(body.type || "intraday", body.symbol));
    }
    if (path === "/monitor" && method === "POST") {
      const body = request.postDataJSON();
      api.monitorRequests.push(body);
      if (api.monitorGate) await api.monitorGate;
      if (api.monitorStatus >= 400) {
        return json(route, api.monitorStatus, { detail: api.monitorDetail });
      }
      return json(route, 200, api.monitorReport(body));
    }
    if (path === "/refresh" && method === "POST") {
      const finished = {
        id: "job-sync-all",
        status: "succeeded",
        symbol: "ALL",
        type: "refresh",
        results: [{
          exit_code: 0,
          data: {
            kind: "refresh",
            scope: "ALL",
            updated: [{ new_bars: 2 }],
            unchanged: [],
            failed: [],
            duplicates_healed: 1,
          },
        }],
      };
      api.jobs = [finished, ...api.jobs.filter((job) => job.id !== finished.id)];
      return json(route, 202, { id: finished.id, status: "queued" });
    }
    if (path.startsWith("/news/") && method === "GET") {
      const symbol = path.slice("/news/".length);
      api.newsRequests.push(symbol);
      if (api.newsGate) await api.newsGate;
      if (api.newsStatus >= 400) {
        return json(route, api.newsStatus, { detail: api.newsDetail });
      }
      return json(route, 200, {
        symbol,
        generated_at: "2026-12-14T05:01:00Z",
        items: api.newsItemsFor(symbol),
        sources: api.newsSources,
      });
    }
    return json(route, 404, { detail: `unmocked ${method} ${path}` });
  });
}
