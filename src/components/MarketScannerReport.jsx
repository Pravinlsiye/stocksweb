import { createEffect, createMemo, createSignal, For, Show } from "solid-js";
import { isNum, num, pct } from "../utils/format";

const CATEGORIES = [
  { id: "burst_1m", label: "1m Surge (Rs 5+)" },
  { id: "gainers", label: "Gainers" },
  { id: "losers", label: "Losers" },
  { id: "high_52w", label: "52W High" },
  { id: "low_52w", label: "52W Low" },
  { id: "active_value", label: "Most Active by Value" },
  { id: "active_volume", label: "Most Active by Volume" },
];

function callBadgeTone(call) {
  if (!call?.action) return "";
  const act = call.action.toUpperCase();
  if (act === "BUY LONG" || act === "BUY PULLBACK") return "up";
  if (act === "SELL SHORT" || act === "SHORT BOUNCE") return "down";
  if (act === "AVOID CIRCUIT") return "down";
  if (act.startsWith("WATCH ")) return "warn";
  return "";
}

function formatPrice(value) {
  const n = Number(value);
  return Number.isFinite(n) ? `\u20B9${num(n, 2)}` : "-";
}

function formatSignedDelta(value, digits = 1) {
  const n = Number(value);
  if (!Number.isFinite(n)) return "-";
  return `${n > 0 ? "+" : ""}${num(n, digits)}`;
}

function formatSignedRupee(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return "-";
  const sign = num > 0 ? "+" : num < 0 ? "-" : "";
  return `${sign}\u20B9${Math.abs(num).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatTurnover(cr) {
  const num = Number(cr);
  if (!Number.isFinite(num) || num <= 0) return "-";
  if (num >= 100) return `\u20B9${num.toFixed(0)} Cr`;
  if (num >= 10) return `\u20B9${num.toFixed(1)} Cr`;
  return `\u20B9${num.toFixed(2)} Cr`;
}

function formatCompactVolume(vol) {
  const num = Number(vol);
  if (!Number.isFinite(num) || num <= 0) return "-";
  if (num >= 1e7) return `${(num / 1e7).toFixed(2)} Cr sh`;
  if (num >= 1e5) return `${(num / 1e5).toFixed(2)} L sh`;
  if (num >= 1e3) return `${(num / 1e3).toFixed(1)}K sh`;
  return `${Math.round(num)} sh`;
}

export default function MarketScannerReport(props) {
  const state = props.state;
  const data = () => state.scannerData();
  const filters = () => state.scannerFilters();

  // Local draft inputs synced from persisted filters so typing doesn't spam API requests on every keystroke
  const [min1mRs, setMin1mRs] = createSignal(filters().min1mRs);
  const [minPrice, setMinPrice] = createSignal(filters().minPrice);
  const [maxPrice, setMaxPrice] = createSignal(filters().maxPrice);
  const [minChgPct, setMinChgPct] = createSignal(filters().minChgPct);
  const [maxChgPct, setMaxChgPct] = createSignal(filters().maxChgPct);
  const [sortState, setSortState] = createSignal({ field: "default", dir: "desc" });

  createEffect(() => {
    const f = filters();
    setMin1mRs(f.min1mRs ?? "");
    setMinPrice(f.minPrice ?? "");
    setMaxPrice(f.maxPrice ?? "");
    setMinChgPct(f.minChgPct ?? "");
    setMaxChgPct(f.maxChgPct ?? "");
  });

  function applyDraftFilters(event) {
    event?.preventDefault();
    state.updateScannerFilters(
      {
        min1mRs: min1mRs().trim(),
        minPrice: minPrice().trim(),
        maxPrice: maxPrice().trim(),
        minChgPct: minChgPct().trim(),
        maxChgPct: maxChgPct().trim(),
      },
      { autoFetch: true },
    );
  }

  function applyPreset(patch) {
    state.updateScannerFilters(patch, { autoFetch: true });
  }

  function toggleSort(field) {
    setSortState((prev) => {
      if (prev.field !== field) {
        return { field, dir: field === "symbol" ? "asc" : "desc" };
      }
      if (prev.dir === "desc") return { field, dir: "asc" };
      return { field: "default", dir: "desc" };
    });
  }

  function sortIndicator(field) {
    const cur = sortState();
    if (cur.field !== field) return "\u2195";
    return cur.dir === "asc" ? "\u2191" : "\u2193";
  }

  function ariaSortFor(field) {
    const cur = sortState();
    if (cur.field !== field) return "none";
    return cur.dir === "asc" ? "ascending" : "descending";
  }

  const sortedItems = createMemo(() => {
    const raw = data()?.items || [];
    const { field, dir } = sortState();
    if (field === "default") return raw;
    const copy = [...raw];
    const mult = dir === "asc" ? 1 : -1;
    copy.sort((a, b) => {
      if (field === "symbol") {
        return mult * String(a.symbol || "").localeCompare(String(b.symbol || ""));
      }
      if (field === "confidence") {
        const av = Number(a.call?.confidence ?? -1);
        const bv = Number(b.call?.confidence ?? -1);
        return mult * (av - bv);
      }
      if (field === "abs_1m") {
        const av = a.chg_1m_rs === null || a.chg_1m_rs === undefined ? -1 : Math.abs(Number(a.chg_1m_rs));
        const bv = b.chg_1m_rs === null || b.chg_1m_rs === undefined ? -1 : Math.abs(Number(b.chg_1m_rs));
        return mult * (av - bv);
      }
      const av = Number(a[field] ?? -Infinity);
      const bv = Number(b[field] ?? -Infinity);
      return mult * (av - bv);
    });
    return copy;
  });

  const pauseLabel = () => {
    const reason = state.scannerPausedReason();
    if (reason === "manual") return "Paused";
    if (reason === "tab-hidden") return "Tab backgrounded";
    if (reason === "market-closed") return "Market closed";
    return "";
  };

  const isLive = () => Boolean(data()?.market_open) && !pauseLabel() && !state.scannerRefreshError();

  return (
    <article class="report-card scanner-card">
      <Show when={state.scannerRefreshError() && data()}>
        <div class="monitor-stale-banner" role="alert">
          <div>
            <strong>Scanner refresh failed</strong> ({state.scannerRefreshError()}).
            <Show when={state.lastScannerSuccessAt()}>
              {" "}Showing scan from {state.lastScannerSuccessAt()}.
            </Show>
          </div>
          <button
            type="button"
            class="button secondary-button compact-button"
            disabled={state.isRunning()}
            onClick={() => state.refreshScannerNow()}
          >
            Retry scan
          </button>
        </div>
      </Show>

      <div class="report-head monitor-head">
        <div class="monitor-title-group">
          <span class={`live-indicator ${isLive() ? "active" : ""}`} aria-hidden="true" />
          <h3>Market Movers</h3>
          <Show when={data()}>
            <span class={`badge ${data().market_open ? "up" : ""}`}>
              {data().market_open ? "NSE Live" : "Market Closed"}
            </span>
            <span class="muted small monitor-cadence-note">
              {data().items?.length || 0} shown
              {isNum(data().total_candidates) ? ` of ${data().total_candidates} matched` : ""}
              {state.lastScannerSuccessAt() ? ` \u00b7 ${state.lastScannerSuccessAt()}` : ""}
              {pauseLabel() ? ` \u00b7 ${pauseLabel()}` : ""}
            </span>
          </Show>
        </div>

        <div class="monitor-controls">
          <label class="sr-only" for="scannerInterval">Auto-scan interval</label>
          <select
            id="scannerInterval"
            class="monitor-interval-select"
            value={String(state.scannerIntervalSec())}
            onChange={(event) => state.setScannerIntervalSec(Number(event.currentTarget.value))}
          >
            <option value="10">Every 10s</option>
            <option value="15">Every 15s</option>
            <option value="30">Every 30s</option>
            <option value="60">Every 60s</option>
            <option value="0">Paused</option>
          </select>
          <button
            type="button"
            class="button secondary-button compact-button"
            disabled={!state.connected() || state.isRunning()}
            onClick={() => state.refreshScannerNow()}
          >
            {state.isRunning() ? "Scanning..." : "Scan now"}
          </button>
        </div>
      </div>

      <div class="scanner-tabs" role="tablist" aria-label="Market mover categories">
        <For each={CATEGORIES}>
          {(cat) => {
            const active = () => filters().category === cat.id;
            return (
              <button
                type="button"
                role="tab"
                aria-selected={active()}
                class={`scanner-tab ${active() ? "active" : ""}`}
                onClick={() => {
                  setSortState({ field: "default", dir: "desc" });
                  state.selectScannerCategory(cat.id);
                }}
              >
                {cat.label}
              </button>
            );
          }}
        </For>
      </div>

      <form class="scanner-filter-bar" onSubmit={applyDraftFilters}>
        <div class="scanner-filter-grid">
          <div class="field">
            <label for="scanMin1m">Min 1m move (Rs)</label>
            <input
              id="scanMin1m"
              type="number"
              min="0"
              step="0.5"
              placeholder="0 (any)"
              value={min1mRs()}
              onInput={(e) => setMin1mRs(e.currentTarget.value)}
            />
          </div>
          <div class="field">
            <label for="scanMinPrice">Min price (Rs)</label>
            <input
              id="scanMinPrice"
              type="number"
              min="0"
              step="10"
              placeholder="0"
              value={minPrice()}
              onInput={(e) => setMinPrice(e.currentTarget.value)}
            />
          </div>
          <div class="field">
            <label for="scanMaxPrice">Max price (Rs)</label>
            <input
              id="scanMaxPrice"
              type="number"
              min="0"
              step="50"
              placeholder="Unlimited"
              value={maxPrice()}
              onInput={(e) => setMaxPrice(e.currentTarget.value)}
            />
          </div>
          <div class="field">
            <label for="scanMinChg">Min |%Chng|</label>
            <input
              id="scanMinChg"
              type="number"
              min="0"
              step="0.5"
              placeholder="0%"
              value={minChgPct()}
              onInput={(e) => setMinChgPct(e.currentTarget.value)}
            />
          </div>
          <div class="field">
            <label for="scanMaxChg">Max |%Chng|</label>
            <input
              id="scanMaxChg"
              type="number"
              min="0"
              step="0.5"
              placeholder="No cap"
              value={maxChgPct()}
              onInput={(e) => setMaxChgPct(e.currentTarget.value)}
            />
          </div>
          <div class="scanner-filter-actions">
            <button
              type="button"
              class={`button secondary-button compact-button scanner-toggle-btn ${filters().onlyActionable ? "active" : ""}`}
              aria-pressed={filters().onlyActionable}
              onClick={() =>
                state.updateScannerFilters({ onlyActionable: !filters().onlyActionable })
              }
            >
              {filters().onlyActionable ? "Calls only: ON" : "Calls only"}
            </button>
            <button
              type="submit"
              class="button primary-button compact-button"
              disabled={!state.connected() || state.isRunning()}
            >
              Apply
            </button>
            <button
              type="button"
              class="button secondary-button compact-button"
              onClick={() => state.resetScannerFilters()}
            >
              Reset
            </button>
          </div>
        </div>

        <div class="scanner-presets" role="group" aria-label="Quick filter presets">
          <span class="scanner-preset-label">Presets:</span>
          <button
            type="button"
            class={`symbol-chip ${filters().min1mRs === "5" ? "active" : ""}`}
            onClick={() => applyPreset({ min1mRs: "5" })}
          >
            1m &gt;= Rs 5
          </button>
          <button
            type="button"
            class={`symbol-chip ${filters().min1mRs === "10" ? "active" : ""}`}
            onClick={() => applyPreset({ min1mRs: "10" })}
          >
            1m &gt;= Rs 10
          </button>
          <button
            type="button"
            class={`symbol-chip ${filters().minPrice === "100" && filters().maxPrice === "2500" ? "active" : ""}`}
            onClick={() => applyPreset({ minPrice: "100", maxPrice: "2500" })}
          >
            Rs 100 - Rs 2,500
          </button>
          <button
            type="button"
            class={`symbol-chip ${filters().maxChgPct === "9.5" ? "active" : ""}`}
            onClick={() => applyPreset({ maxChgPct: "9.5" })}
          >
            Max 9.5% (skip 10% circuit)
          </button>
          <button
            type="button"
            class={`symbol-chip ${filters().maxChgPct === "16" ? "active" : ""}`}
            onClick={() => applyPreset({ maxChgPct: "16" })}
          >
            Max 16%
          </button>
          <button
            type="button"
            class={`symbol-chip ${!filters().min1mRs && !filters().maxPrice && !filters().maxChgPct ? "active" : ""}`}
            onClick={() =>
              applyPreset({
                min1mRs: "",
                minPrice: "50",
                maxPrice: "",
                minChgPct: "",
                maxChgPct: "",
                onlyActionable: false,
              })
            }
          >
            All prices &amp; %
          </button>
        </div>
      </form>

      <Show when={(data()?.top_picks || []).length > 0}>
        <section class="scanner-picks-section" aria-label="Top intraday momentum calls">
          <div class="scanner-section-bar">
            <span class="pane-title">Top intraday calls (where to take)</span>
            <span class="muted small">
              Snapped to NSE Rs 0.05 ticks \u00b7 Click Monitor 1m for live tape &amp; exit tracking
            </span>
          </div>
          <div class="scanner-picks-grid">
            <For each={data().top_picks}>
              {(pick) => {
                const call = () => pick.call || {};
                const isUp = () => (pick.chg_rs ?? 0) >= 0;
                return (
                  <div class="scanner-pick-cell">
                    <div class="scanner-pick-top">
                      <div>
                        <strong class="scanner-pick-symbol">{pick.symbol}</strong>
                        <span class={`scanner-ltp ${isUp() ? "up" : "down"}`}>
                          {formatPrice(pick.ltp)}
                        </span>
                      </div>
                      <span class={`badge ${callBadgeTone(call())}`}>
                        {call().action} \u00b7 {call().confidence}%
                      </span>
                    </div>

                    <div class="scanner-pick-deltas">
                      <Show when={pick.chg_1m_rs !== null && pick.chg_1m_rs !== undefined}>
                        <span class={pick.chg_1m_rs >= 0 ? "up" : "down"}>
                          1m {formatSignedRupee(pick.chg_1m_rs)}
                        </span>
                        <span class="muted">\u00b7</span>
                      </Show>
                      <span class={isUp() ? "up" : "down"}>
                        Day {pct(pick.chg_pct)}
                      </span>
                      <Show when={pick.rvol_pace}>
                        <span class="muted">\u00b7</span>
                        <span class="muted">RVOL {pick.rvol_pace}x</span>
                      </Show>
                    </div>

                    <div class="scanner-pick-levels">
                      <span>Entry <strong>{formatPrice(call().entry)}</strong></span>
                      <span>SL <strong class="down">{formatPrice(call().stop_loss)}</strong></span>
                      <span>T1 <strong class="up">{formatPrice(call().target_1)}</strong></span>
                      <Show when={call().rr_t1}>
                        <span class="muted">R:R {call().rr_t1}</span>
                      </Show>
                    </div>

                    <div class="scanner-pick-foot">
                      <span class="muted small scanner-pick-reason">{call().reason}</span>
                      <button
                        type="button"
                        class="button secondary-button compact-button"
                        onClick={() => state.openSymbolFromScanner(pick.symbol)}
                      >
                        Monitor 1m
                      </button>
                    </div>
                  </div>
                );
              }}
            </For>
          </div>
        </section>
      </Show>

      <Show
        when={data()}
        fallback={
          <div class="scanner-empty">
            <p class="empty-title">Live NSE Market Movers ready</p>
            <p class="empty-copy">
              Scan all NSE stocks without entering a symbol to find Rs 5+ 1-minute surges, top gainers, losers, and live intraday entry/stop/target levels.
            </p>
            <button
              type="button"
              class="button primary-button"
              disabled={!state.connected() || state.isRunning()}
              onClick={() => state.refreshScannerNow()}
            >
              {state.isRunning() ? "Scanning NSE..." : "Start live scan"}
            </button>
          </div>
        }
      >
        <Show
          when={sortedItems().length > 0}
          fallback={
            <div class="scanner-empty">
              <p class="empty-title">No stocks matched your current filters</p>
              <p class="empty-copy">
                {filters().min1mRs
                  ? `No stock moved at least Rs ${filters().min1mRs} in the very last 1-minute candle inside your price/change range. Lower Min 1m move or widen Max price.`
                  : "Widen your price range, raise Max |%Chng|, or turn off Calls only."}
              </p>
              <div class="scanner-empty-actions">
                <Show when={filters().min1mRs}>
                  <button
                    type="button"
                    class="button secondary-button compact-button"
                    onClick={() => applyPreset({ min1mRs: "2" })}
                  >
                    Try 1m &gt;= Rs 2
                  </button>
                </Show>
                <button
                  type="button"
                  class="button secondary-button compact-button"
                  onClick={() => state.resetScannerFilters()}
                >
                  Reset filters
                </button>
              </div>
            </div>
          }
        >
          <div class="scanner-table-wrap">
            <table class="scanner-table">
              <thead>
                <tr>
                  <th scope="col" aria-sort={ariaSortFor("symbol")}>
                    <button type="button" class="scanner-sort-btn" onClick={() => toggleSort("symbol")}>
                      Stock <span aria-hidden="true">{sortIndicator("symbol")}</span>
                    </button>
                  </th>
                  <th scope="col" class="num-col" aria-sort={ariaSortFor("ltp")}>
                    <button type="button" class="scanner-sort-btn num" onClick={() => toggleSort("ltp")}>
                      LTP <span aria-hidden="true">{sortIndicator("ltp")}</span>
                    </button>
                  </th>
                  <th scope="col" class="num-col" aria-sort={ariaSortFor("abs_1m")}>
                    <button type="button" class="scanner-sort-btn num" onClick={() => toggleSort("abs_1m")}>
                      1m Chng <span aria-hidden="true">{sortIndicator("abs_1m")}</span>
                    </button>
                  </th>
                  <th scope="col" class="num-col" aria-sort={ariaSortFor("chg_rs")}>
                    <button type="button" class="scanner-sort-btn num" onClick={() => toggleSort("chg_rs")}>
                      Chng <span aria-hidden="true">{sortIndicator("chg_rs")}</span>
                    </button>
                  </th>
                  <th scope="col" class="num-col" aria-sort={ariaSortFor("chg_pct")}>
                    <button type="button" class="scanner-sort-btn num" onClick={() => toggleSort("chg_pct")}>
                      %Chng <span aria-hidden="true">{sortIndicator("chg_pct")}</span>
                    </button>
                  </th>
                  <th scope="col" class="num-col" aria-sort={ariaSortFor("open")}>
                    <button type="button" class="scanner-sort-btn num" onClick={() => toggleSort("open")}>
                      Open <span aria-hidden="true">{sortIndicator("open")}</span>
                    </button>
                  </th>
                  <th scope="col" class="num-col" aria-sort={ariaSortFor("turnover_cr")}>
                    <button type="button" class="scanner-sort-btn num" onClick={() => toggleSort("turnover_cr")}>
                      Turnover <span aria-hidden="true">{sortIndicator("turnover_cr")}</span>
                    </button>
                  </th>
                  <th scope="col" aria-sort={ariaSortFor("confidence")}>
                    <button type="button" class="scanner-sort-btn" onClick={() => toggleSort("confidence")}>
                      Intraday Call <span aria-hidden="true">{sortIndicator("confidence")}</span>
                    </button>
                  </th>
                  <th scope="col" class="action-col">Action</th>
                </tr>
              </thead>
              <tbody>
                <For each={sortedItems()}>
                  {(row) => {
                    const isDayUp = () => (row.chg_rs ?? 0) >= 0;
                    const has1m = () => row.chg_1m_rs !== null && row.chg_1m_rs !== undefined;
                    const isBig1m = () => has1m() && Math.abs(row.chg_1m_rs) >= 5;
                    const inWatchlist = () => state.symbols().includes(row.symbol);
                    const call = () => row.call || {};
                    return (
                      <tr>
                        <td class="scanner-stock-cell">
                          <div class="scanner-stock-main">
                            <button
                              type="button"
                              class="scanner-symbol-link"
                              onClick={() => state.openSymbolFromScanner(row.symbol)}
                              title={`Open live 1-minute monitor for ${row.symbol}`}
                            >
                              {row.symbol}
                            </button>
                            <Show when={row.rvol_pace && row.rvol_pace >= 1.5}>
                              <span class="scanner-rvol-tag">{row.rvol_pace}x vol</span>
                            </Show>
                          </div>
                          <div class="muted small scanner-stock-name">{row.name}</div>
                        </td>

                        <td class={`num-col scanner-price ${isDayUp() ? "up" : "down"}`}>
                          {formatPrice(row.ltp)}
                        </td>

                        <td class="num-col">
                          <Show
                            when={has1m()}
                            fallback={<span class="muted small">-</span>}
                          >
                            <div
                              class={`scanner-1m-val ${row.chg_1m_rs >= 0 ? "up" : "down"} ${isBig1m() ? "burst" : ""}`}
                            >
                              {formatSignedRupee(row.chg_1m_rs)}
                            </div>
                            <div class="muted small">
                              {pct(row.chg_1m_pct)}
                              <Show when={row.chg_5m_rs !== null && row.chg_5m_rs !== undefined}>
                                {` \u00b7 5m ${formatSignedDelta(row.chg_5m_rs, 1)}`}
                              </Show>
                            </div>
                          </Show>
                        </td>

                        <td class={`num-col ${isDayUp() ? "up" : "down"}`}>
                          {formatSignedRupee(row.chg_rs)}
                        </td>

                        <td class={`num-col scanner-pct ${isDayUp() ? "up" : "down"}`}>
                          {pct(row.chg_pct)}
                        </td>

                        <td class="num-col">
                          <div>{formatPrice(row.open)}</div>
                          <div class="muted small">
                            <Show
                              when={filters().category === "high_52w" && row.high_52w}
                              fallback={
                                <Show
                                  when={filters().category === "low_52w" && row.low_52w}
                                  fallback={`${formatPrice(row.low)} - ${formatPrice(row.high)}`}
                                >
                                  {`52L ${formatPrice(row.low_52w)}`}
                                </Show>
                              }
                            >
                              {`52H ${formatPrice(row.high_52w)}`}
                            </Show>
                          </div>
                        </td>

                        <td class="num-col">
                          <div>{formatTurnover(row.turnover_cr)}</div>
                          <div class="muted small">{formatCompactVolume(row.volume)}</div>
                        </td>

                        <td class="scanner-call-cell">
                          <div class="scanner-call-head">
                            <span class={`badge ${callBadgeTone(call())}`}>
                              {call().action || "WATCH"}
                            </span>
                            <Show when={call().actionable && call().confidence}>
                              <span class="muted small">{call().confidence}%</span>
                            </Show>
                          </div>
                          <Show
                            when={call().entry}
                            fallback={
                              <div class="muted small scanner-call-note">{call().reason || "-"}</div>
                            }
                          >
                            <div class="scanner-call-levels">
                              <span>E {formatPrice(call().entry)}</span>
                              <span class="down">SL {formatPrice(call().stop_loss)}</span>
                              <span class="up">T1 {formatPrice(call().target_1)}</span>
                            </div>
                          </Show>
                        </td>

                        <td class="action-col">
                          <div class="scanner-row-actions">
                            <button
                              type="button"
                              class="button secondary-button compact-button"
                              onClick={() => state.openSymbolFromScanner(row.symbol)}
                            >
                              Monitor 1m
                            </button>
                            <Show when={!inWatchlist()}>
                              <button
                                type="button"
                                class="symbol-chip scanner-save-chip"
                                title={`Save ${row.symbol} 5-minute CSV to watchlist`}
                                onClick={() => void state.saveScannerSymbolToWatchlist(row.symbol)}
                              >
                                + CSV
                              </button>
                            </Show>
                          </div>
                        </td>
                      </tr>
                    );
                  }}
                </For>
              </tbody>
            </table>
          </div>
        </Show>
      </Show>
    </article>
  );
}
