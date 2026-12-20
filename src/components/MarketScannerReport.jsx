import { createEffect, createMemo, createSignal, For, Show } from "solid-js";
import { isNum, num, pct } from "../utils/format";
import { effectiveLookbackMin } from "../state/scannerFilterUtils.js";
import {
  buildPageWindow,
  callBadgeTone,
  formatCompactVolume,
  formatPrice,
  formatSignedDelta,
  formatSignedRupee,
  formatTurnover,
  sortScannerItems,
  surgeTabLabel,
} from "./scanner/display.js";
import ScannerViewsBar from "./scanner/ScannerViewsBar.jsx";

const CATEGORIES = [
  { id: "burst_1m", labelKey: "burst_1m" },
  { id: "gainers", label: "Gainers" },
  { id: "losers", label: "Losers" },
  { id: "high_52w", label: "52W High" },
  { id: "low_52w", label: "52W Low" },
  { id: "active_value", label: "Most Active by Value" },
  { id: "active_volume", label: "Most Active by Volume" },
];

const LOOKBACK_OPTIONS = [1, 3, 5, 10, 15];
const BAR_MIN_OPTIONS = [1, 2, 5, 15, 30, 60];

const PAGE_SIZE_OPTIONS = [10, 15, 25, 50];

export default function MarketScannerReport(props) {
  const state = props.state;
  const data = () => state.scanner.scannerData();
  const filters = () => state.scanner.scannerFilters();
  const effectiveWindowMin = () => effectiveLookbackMin(filters().lookbackMin, filters().barMin);
  const appliedThreshold = () => {
    const n = Number(filters().min1mRs);
    return Number.isFinite(n) && n > 0 ? n : null;
  };
  const categoryLabel = (cat) => {
    if (cat.labelKey === "burst_1m") {
      return surgeTabLabel(filters().min1mRs);
    }
    return cat.label;
  };

  // Local draft inputs synced from persisted filters so typing doesn't spam API requests on every keystroke
  const [min1mRs, setMin1mRs] = createSignal(filters().min1mRs);
  const [minPrice, setMinPrice] = createSignal(filters().minPrice);
  const [maxPrice, setMaxPrice] = createSignal(filters().maxPrice);
  const [minChgPct, setMinChgPct] = createSignal(filters().minChgPct);
  const [maxChgPct, setMaxChgPct] = createSignal(filters().maxChgPct);
  const [sortState, setSortState] = createSignal({ field: "default", dir: "desc" });
  const [currentPage, setCurrentPage] = createSignal(1);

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
    setCurrentPage(1);
    state.scanner.updateScannerFilters(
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
    setCurrentPage(1);
    state.scanner.updateScannerFilters(patch, { autoFetch: true });
  }

  function toggleSort(field) {
    setCurrentPage(1);
    setSortState((prev) => {
      if (prev.field !== field) {
        return { field, dir: field === "symbol" ? "asc" : "desc" };
      }
      if (prev.dir === "desc") return { field, dir: "asc" };
      return { field: "default", dir: "desc" };
    });
  }

  function changePageSize(nextSize) {
    const size = Number(nextSize);
    if (!PAGE_SIZE_OPTIONS.includes(size)) return;
    setCurrentPage(1);
    state.scanner.updateScannerFilters({ pageSize: size }, { autoFetch: false });
  }

  function sortIndicator(field) {
    const cur = sortState();
    if (cur.field !== field) return "↕";
    return cur.dir === "asc" ? "↑" : "↓";
  }

  function ariaSortFor(field) {
    const cur = sortState();
    if (cur.field !== field) return "none";
    return cur.dir === "asc" ? "ascending" : "descending";
  }

  const sortedItems = createMemo(() => sortScannerItems(data()?.items || [], sortState()));

  const pageSize = () => Number(filters().pageSize) || 10;
  const totalItems = () => sortedItems().length;
  const totalPages = createMemo(() => Math.max(1, Math.ceil(totalItems() / pageSize())));

  // Clamp active page if live poll returns fewer rows without resetting page 2+ back to page 1
  createEffect(() => {
    const maxPage = totalPages();
    if (currentPage() > maxPage) {
      setCurrentPage(maxPage);
    }
  });

  const safePage = () => Math.min(Math.max(1, currentPage()), totalPages());
  const rangeStart = () => (totalItems() === 0 ? 0 : (safePage() - 1) * pageSize() + 1);
  const rangeEnd = () => Math.min(totalItems(), safePage() * pageSize());

  const pagedItems = createMemo(() => {
    const startIdx = (safePage() - 1) * pageSize();
    return sortedItems().slice(startIdx, startIdx + pageSize());
  });

  const pageTokens = createMemo(() => buildPageWindow(safePage(), totalPages()));

  const pauseLabel = () => {
    const reason = state.scanner.scannerPausedReason();
    if (reason === "manual") return "Paused";
    if (reason === "tab-hidden") return "Tab backgrounded";
    if (reason === "market-closed") return "Market closed";
    return "";
  };

  const isLive = () => Boolean(data()?.market_open) && !pauseLabel() && !state.scanner.scannerRefreshError();

  return (
    <article class="report-card scanner-card">
      <Show when={state.scanner.scannerRefreshError() && data()}>
        <div class="monitor-stale-banner" role="alert">
          <div>
            <strong>Scanner refresh failed</strong> ({state.scanner.scannerRefreshError()}).
            <Show when={state.scanner.lastScannerSuccessAt()}>
              {" "}Showing scan from {state.scanner.lastScannerSuccessAt()}.
            </Show>
          </div>
          <button
            type="button"
            class="button secondary-button compact-button"
            disabled={state.isRunning()}
            onClick={() => state.scanner.refreshScannerNow()}
          >
            Retry scan
          </button>
        </div>
      </Show>

      <div class="report-head monitor-head scanner-head">
        <div class="monitor-title-group">
          <span class={`live-indicator ${isLive() ? "active" : ""}`} aria-hidden="true" />
          <h3>Market Movers</h3>
          <Show when={data()}>
            <span class={`badge ${data().market_open ? "up" : ""}`}>
              {data().market_open ? "NSE Live" : "Market Closed"}
            </span>
            <span class="muted small monitor-cadence-note">
              {totalItems() > 0 ? `${rangeStart()}-${rangeEnd()} of ${totalItems()} movers` : "0 movers"}
              {isNum(data().total_candidates) && data().total_candidates > totalItems()
                ? ` (${data().total_candidates} matched)`
                : ""}
              {state.scanner.lastScannerSuccessAt() ? ` · ${state.scanner.lastScannerSuccessAt()}` : ""}
              {pauseLabel() ? ` · ${pauseLabel()}` : ""}
            </span>
          </Show>
        </div>

        <div class="monitor-controls">
          <label class="sr-only" for="scannerInterval">Auto-scan interval</label>
          <select
            id="scannerInterval"
            class="monitor-interval-select"
            value={String(state.scanner.scannerIntervalSec())}
            onChange={(event) => state.scanner.setScannerIntervalSec(Number(event.currentTarget.value))}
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
            onClick={() => state.scanner.refreshScannerNow()}
          >
            {state.isRunning() ? "Scanning..." : "Scan now"}
          </button>
        </div>

        <Show when={typeof state.scanner.scannerPreferencesSupported === "function" && state.scanner.scannerPreferencesSupported()}>
          <ScannerViewsBar state={state} />
        </Show>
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
                  setCurrentPage(1);
                  state.scanner.selectScannerCategory(cat.id);
                }}
              >
                {categoryLabel(cat)}
              </button>
            );
          }}
        </For>
      </div>

      <Show when={state.scanner.scannerPreferencesHint()}>
        <p class="muted small scanner-prefs-hint" role="status">
          {state.scanner.scannerPreferencesHint()}
        </p>
      </Show>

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
        </div>

        <div class="scanner-filter-grid scanner-filter-grid-window">
          <div class="field">
            <label for="scanLookback">Lookback (min)</label>
            <select
              id="scanLookback"
              class="monitor-interval-select"
              value={String(filters().lookbackMin)}
              onChange={(e) => {
                setCurrentPage(1);
                state.scanner.updateScannerFilters({ lookbackMin: Number(e.currentTarget.value) });
              }}
            >
              <For each={LOOKBACK_OPTIONS}>
                {(opt) => <option value={String(opt)}>{opt} min</option>}
              </For>
            </select>
          </div>
          <div class="field">
            <label for="scanBarMin">Bar size</label>
            <select
              id="scanBarMin"
              class="monitor-interval-select"
              value={String(filters().barMin)}
              onChange={(e) => {
                setCurrentPage(1);
                state.scanner.updateScannerFilters({ barMin: Number(e.currentTarget.value) });
              }}
            >
              <For each={BAR_MIN_OPTIONS}>
                {(opt) => <option value={String(opt)}>{opt} min</option>}
              </For>
            </select>
          </div>
          <div class="field">
            <label>Measure</label>
            <div class="scanner-measure-toggles" role="group" aria-label="Surge measure">
              <button
                type="button"
                class={`button secondary-button compact-button scanner-toggle-btn ${filters().measure === "net" ? "active" : ""}`}
                aria-pressed={filters().measure === "net"}
                onClick={() => {
                  setCurrentPage(1);
                  state.scanner.updateScannerFilters({ measure: "net" });
                }}
              >
                Net
              </button>
              <button
                type="button"
                class={`button secondary-button compact-button scanner-toggle-btn ${filters().measure === "big" ? "active" : ""}`}
                aria-pressed={filters().measure === "big"}
                onClick={() => {
                  setCurrentPage(1);
                  state.scanner.updateScannerFilters({ measure: "big" });
                }}
              >
                Big move
              </button>
            </div>
          </div>
          <div class="field">
            <label>Direction</label>
            <div class="scanner-measure-toggles" role="group" aria-label="Surge direction">
              <For each={[
                { id: "both", label: "Both" },
                { id: "up", label: "Up" },
                { id: "down", label: "Down" },
              ]}>
                {(opt) => (
                  <button
                    type="button"
                    class={`button secondary-button compact-button scanner-toggle-btn ${filters().direction === opt.id ? "active" : ""}`}
                    aria-pressed={filters().direction === opt.id}
                    onClick={() => {
                      setCurrentPage(1);
                      state.scanner.updateScannerFilters({ direction: opt.id });
                    }}
                  >
                    {opt.label}
                  </button>
                )}
              </For>
            </div>
          </div>
        </div>
        <p class="muted small scanner-effective-window">
          Effective window: {effectiveWindowMin()} min
        </p>

        <div class="scanner-filter-actions">
            <button
              type="button"
              class={`button secondary-button compact-button scanner-toggle-btn ${filters().onlyActionable ? "active" : ""}`}
              aria-pressed={filters().onlyActionable}
              onClick={() => {
                setCurrentPage(1);
                state.scanner.updateScannerFilters({ onlyActionable: !filters().onlyActionable });
              }}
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
              onClick={() => {
                setCurrentPage(1);
                state.scanner.resetScannerFilters();
              }}
            >
              Reset
            </button>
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
            class={`symbol-chip ${filters().min1mRs === "2" ? "active" : ""}`}
            onClick={() => applyPreset({ min1mRs: "2" })}
          >
            Rs 2+
          </button>
          <button
            type="button"
            class={`symbol-chip ${filters().min1mRs === "10" ? "active" : ""}`}
            onClick={() => applyPreset({ min1mRs: "10" })}
          >
            Rs 10+
          </button>
          <button
            type="button"
            class={`symbol-chip ${filters().min1mRs === "100" ? "active" : ""}`}
            onClick={() => applyPreset({ min1mRs: "100" })}
          >
            Rs 100+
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
              Snapped to NSE Rs 0.05 ticks · Click Monitor 1m for live tape &amp; exit tracking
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
                        {call().action}{call().confidence ? ` · ${call().confidence}%` : ""}
                      </span>
                    </div>

                    <div class="scanner-pick-deltas">
                      <Show when={pick.chg_1m_rs !== null && pick.chg_1m_rs !== undefined}>
                        <span class={pick.chg_1m_rs >= 0 ? "up" : "down"}>
                          1m {formatSignedRupee(pick.chg_1m_rs)}
                        </span>
                        <span class="muted">·</span>
                      </Show>
                      <span class={isUp() ? "up" : "down"}>
                        Day {pct(pick.chg_pct)}
                      </span>
                      <Show when={pick.rvol_pace}>
                        <span class="muted">·</span>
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
              Scan all NSE stocks without entering a symbol to find configurable intraday surges, top gainers, losers, and live entry/stop/target levels.
            </p>
            <button
              type="button"
              class="button primary-button"
              disabled={!state.connected() || state.isRunning()}
              onClick={() => state.scanner.refreshScannerNow()}
            >
              {state.isRunning() ? "Scanning NSE..." : "Start live scan"}
            </button>
          </div>
        }
      >
        <Show
          when={totalItems() > 0}
          fallback={
            <div class="scanner-empty">
              <p class="empty-title">No stocks matched your current filters</p>
              <p class="empty-copy">
                {appliedThreshold()
                  ? `No stock met your Rs ${filters().min1mRs} surge rule (${effectiveWindowMin()} min window, ${filters().measure} ${filters().direction}) inside your price/change range. Lower Min 1m move or widen filters.`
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
                  onClick={() => {
                    setCurrentPage(1);
                    state.scanner.resetScannerFilters();
                  }}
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
                <For each={pagedItems()}>
                  {(row) => {
                    const isDayUp = () => (row.chg_rs ?? 0) >= 0;
                    const has1m = () => row.chg_1m_rs !== null && row.chg_1m_rs !== undefined;
                    const thresh = appliedThreshold();
                    const isBig1m = () =>
                      thresh !== null &&
                      (row.window_net_rs !== null && row.window_net_rs !== undefined
                        ? Math.abs(Number(row.window_net_rs)) >= thresh
                        : has1m() && Math.abs(row.chg_1m_rs) >= thresh);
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
                            when={
                              has1m() ||
                              row.window_net_rs !== null ||
                              row.window_max_up_rs !== null
                            }
                            fallback={<span class="muted small">-</span>}
                          >
                            <Show
                              when={row.window_net_rs !== null && row.window_net_rs !== undefined}
                            >
                              <div
                                class={`scanner-1m-val ${
                                  row.window_net_rs >= 0 ? "up" : "down"
                                } ${isBig1m() ? "burst" : ""}`}
                              >
                                Net {formatSignedRupee(row.window_net_rs)}
                              </div>
                              <div class="muted small">
                                <Show when={row.window_max_up_rs !== null}>
                                  {`↑ ${formatSignedRupee(row.window_max_up_rs)}`}
                                </Show>
                                <Show when={row.window_max_down_rs !== null}>
                                  {` · ↓ ${formatSignedRupee(row.window_max_down_rs)}`}
                                </Show>
                                <Show when={row.window_bars_used}>
                                  {` · ${row.window_bars_used} bars`}
                                </Show>
                              </div>
                            </Show>
                            <Show
                              when={
                                !(row.window_net_rs !== null && row.window_net_rs !== undefined) && has1m()
                              }
                            >
                              <div
                                class={`scanner-1m-val ${row.chg_1m_rs >= 0 ? "up" : "down"} ${isBig1m() ? "burst" : ""}`}
                              >
                                {formatSignedRupee(row.chg_1m_rs)}
                              </div>
                              <div class="muted small">
                                {pct(row.chg_1m_pct)}
                                <Show when={row.chg_5m_rs !== null && row.chg_5m_rs !== undefined}>
                                  {` · 5m ${formatSignedDelta(row.chg_5m_rs, 1)}`}
                                </Show>
                              </div>
                            </Show>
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

          <nav class="scanner-pagination" aria-label="Market movers pagination">
            <div class="scanner-page-summary">
              <span>
                Showing <strong>{rangeStart()}-{rangeEnd()}</strong> of <strong>{totalItems()}</strong>
              </span>
              <div class="scanner-page-size">
                <label for="scannerPageSize">Rows</label>
                <select
                  id="scannerPageSize"
                  class="monitor-interval-select scanner-page-select"
                  value={String(pageSize())}
                  onChange={(e) => changePageSize(e.currentTarget.value)}
                >
                  <For each={PAGE_SIZE_OPTIONS}>
                    {(opt) => <option value={String(opt)}>{opt} / page</option>}
                  </For>
                </select>
              </div>
            </div>

            <div class="scanner-page-controls">
              <button
                type="button"
                class="scanner-page-btn"
                disabled={safePage() <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              >
                Prev
              </button>
              <For each={pageTokens()}>
                {(token) =>
                  typeof token === "number" ? (
                    <button
                      type="button"
                      class={`scanner-page-btn num ${token === safePage() ? "active" : ""}`}
                      aria-current={token === safePage() ? "page" : undefined}
                      onClick={() => setCurrentPage(token)}
                    >
                      {token}
                    </button>
                  ) : (
                    <span class="scanner-page-ellipsis" aria-hidden="true">
                      ...
                    </span>
                  )
                }
              </For>
              <button
                type="button"
                class="scanner-page-btn"
                disabled={safePage() >= totalPages()}
                onClick={() => setCurrentPage((p) => Math.min(totalPages(), p + 1))}
              >
                Next
              </button>
            </div>
          </nav>
        </Show>
      </Show>
    </article>
  );
}
