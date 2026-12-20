export const MOCK_ORIGIN = "http://127.0.0.1:4173/mock";
export const API_KEY = "test-key";

export function createApiState() {
  return {
    symbols: ["HDFCBANK", "NIFTY 50", "RELIANCE", "TCS"],
    marketStatus: "OPEN",
    apiBuildLabel: "26-12-20-13.00-v1.0.0",
    scannerSchemaVersion: 1,
    rejectKey: false,
    newsStatus: 200,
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
          published_at: "2026-12-14T05:00+00:00",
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
    addStatus: 200,
  };
}

function jobResult(type, symbol) {
  const data = {
    kind: type,
    symbol,
    bias: "BULLISH",
    call: { direction: "LONG" },
    score: { bull: 3, bear: 1, bull_count: 3, bear_count: 1 },
    quote: { ltp: 1500.5, chg_pct: 1.25 },
    market_status: "OPEN",
    data_freshness: "LIVE",
    latest: { prediction: "up", probability_up: 0.62, as_of_bar: "10:15" },
    day: "Monday",
  };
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
  return {
    id: `job-${type}-${symbol}`,
    status: "succeeded",
    type,
    symbol,
    error: "",
    results: [{ script: `${type}.py`, exit_code: 0, data }],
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
      return json(route, 200, api.symbols.map((symbol) => ({ symbol, last_bar: "2026-12-14 15:25" })));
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
      return json(route, 200, {
        id: "job-sync-one",
        status: "succeeded",
        results: [{ exit_code: 0, data: { updated: [{ symbol, new_bars: 3 }], duplicates_healed: 0 } }],
      });
    }
    if (path === "/jobs" && method === "GET") {
      return json(route, 200, api.jobs);
    }
    if (path === "/jobs" && method === "POST") {
      const body = request.postDataJSON();
      return json(route, 202, jobResult(body.type || "intraday", body.symbol));
    }
    if (path.startsWith("/jobs/") && method === "GET") {
      const id = path.slice("/jobs/".length);
      const found = api.jobs.find((job) => job.id === id);
      return json(route, found ? 200 : 404, found || { detail: "missing job" });
    }
    if (path.startsWith("/jobs/") && method === "DELETE") {
      const id = path.slice("/jobs/".length);
      api.jobs = api.jobs.filter((job) => job.id !== id);
      return json(route, 200, { ok: true });
    }
    if (path === "/analyze" && method === "POST") {
      const body = request.postDataJSON();
      return json(route, 200, jobResult(body.type || "intraday", body.symbol));
    }
    if (path === "/monitor" && method === "POST") {
      const body = request.postDataJSON();
      return json(route, 200, {
        symbol: body.symbol,
        session_date: "2026-12-14",
        last_bar_time: "10:15",
        granularity: "1m",
        market_open: true,
        feed_status: "LIVE",
        micro: { ltp: 1500.5, chg_pct: 0.4 },
        forecast: { horizon_bias: "BULLISH", confidence: 61, impulse_score: 12 },
        entry_radar: { action: "WATCH" },
      });
    }
    if (path === "/refresh" && method === "POST") {
      const finished = {
        id: "job-sync-all",
        status: "succeeded",
        symbol: "ALL",
        type: "refresh",
        results: [{ exit_code: 0, data: { updated: [{ new_bars: 2 }], duplicates_healed: 1 } }],
      };
      api.jobs = [finished, ...api.jobs.filter((job) => job.id !== finished.id)];
      return json(route, 202, { id: finished.id, status: "queued" });
    }
    if (path.startsWith("/news/") && method === "GET") {
      if (api.newsStatus >= 400) {
        return json(route, api.newsStatus, { detail: api.newsDetail });
      }
      const symbol = path.slice("/news/".length);
      return json(route, 200, {
        symbol,
        generated_at: "2026-12-14T05:01:00Z",
        items: api.newsItemsFor(symbol),
        sources: api.newsSources,
      });
    }
    if (path === "/scanner/preferences" && method === "GET") {
      return json(route, 404, { detail: "not found" });
    }
    return json(route, 404, { detail: `unmocked ${method} ${path}` });
  });
}
