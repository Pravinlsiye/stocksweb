import { createEffect, createMemo, For, Show } from "solid-js";
import { formatBarTimestamp, isNum, num, pct, tone } from "../utils/format.js";
import { effectiveLookbackMin } from "../state/scannerFilterUtils.js";
import {
  buildPageWindow, callBadgeTone, changeFromOpen, formatCompactVolume,
  formatPrice, formatSignedRupee, formatTurnover, sortScannerItems, surgeTabLabel,
} from "./scanner/display.js";
import ScannerFilters from "./scanner/ScannerFilters.jsx";

const categories = [
  ["burst_1m", "1m surge"], ["gainers", "Gainers"], ["losers", "Losers"],
  ["high_52w", "52W High"], ["low_52w", "52W Low"],
  ["active_value", "Most active by value"], ["active_volume", "Most active by volume"],
];
const columns = [
  ["symbol", "Stock"], ["ltp", "Last price"], ["chg_pct", "vs prev close"],
  ["chg_rs", "Change"], ["from_open", "From open"], ["abs_1m", "Last 1m"],
  ["open", "Open / range"], ["confidence", "Intraday call"], ["turnover_cr", "Turnover"],
];
const pauseLabels = { manual: "Auto-scan paused", "tab-hidden": "Tab backgrounded", "market-closed": "Market closed" };

function MonitorButton(props) {
  return (
    <button type="button" class="button secondary-button compact-button"
      onClick={() => props.state.openSymbolFromScanner(props.symbol)}>Monitor 1m</button>
  );
}

function TopCalls(props) {
  return (
    <div class="scanner-table-wrap" role="region" aria-label="Top intraday momentum calls" tabIndex={0}>
      <table class="scanner-table top-calls">
        <thead>
          <tr>
            <th scope="col">Top calls</th><th scope="col">Call</th><th scope="col">Confidence</th>
            <th scope="col">Entry</th><th scope="col">SL</th><th scope="col">T1</th>
            <th scope="col">R:R</th><th scope="col">Reason</th><th scope="col">Action</th>
          </tr>
        </thead>
        <tbody>
          <For each={props.picks.map((row) => row.symbol)}>
            {(symbol, index) => {
              const row = () => props.picks[index()];
              const call = () => row().call || {};
              return (
                <tr>
                  <td><strong>{symbol}</strong><small>{formatPrice(row().ltp)}</small></td>
                  <td class={callBadgeTone(call())}>{call().action}</td>
                  <td>{isNum(call().confidence) ? `${call().confidence}%` : "-"}</td>
                  <td>{num(call().entry)}</td>
                  <td>{num(call().stop_loss)}</td>
                  <td>{num(call().target_1)}</td>
                  <td>{num(call().rr_t1)}</td>
                  <td class="scanner-reason">
                    {call().reason}
                    <small>1m {formatSignedRupee(row().chg_1m_rs)} · vs prev close {pct(row().chg_pct)}
                      {row().rvol_pace ? ` · RVOL ${row().rvol_pace}x` : ""}</small>
                  </td>
                  <td><MonitorButton state={props.state} symbol={symbol} /></td>
                </tr>
              );
            }}
          </For>
        </tbody>
      </table>
    </div>
  );
}

function MoverRow(props) {
  const state = props.state;
  const row = () => props.row;
  const filters = state.scanner.scannerFilters;
  const call = () => row().call || {};
  const range = () => {
    if (filters().category === "high_52w" && row().high_52w) return `52H ${num(row().high_52w)}`;
    if (filters().category === "low_52w" && row().low_52w) return `52L ${num(row().low_52w)}`;
    return `${num(row().low)} to ${num(row().high)}`;
  };
  return (
    <tr>
      <td>
        <button type="button" class="scanner-symbol-link" title={`Monitor ${props.symbol} · ${row().name || ""}`}
          onClick={() => state.openSymbolFromScanner(props.symbol)}>{props.symbol}</button>
        <small>{row().name}</small>
        <Show when={row().rvol_pace >= 1.5}><small>{row().rvol_pace}x vol</small></Show>
      </td>
      <td>{num(row().ltp)}</td>
      <td class={tone(row().chg_pct)}>{pct(row().chg_pct)}</td>
      <td class={tone(row().chg_rs)}>{formatSignedRupee(row().chg_rs)}</td>
      <td class={tone(changeFromOpen(row()))}>{pct(changeFromOpen(row()))}</td>
      <td>
        <span class={tone(row().chg_1m_rs)}>{formatSignedRupee(row().chg_1m_rs)}</span>
        <Show when={isNum(row().window_net_rs)} fallback={
          <small>{pct(row().chg_1m_pct)} {isNum(row().chg_5m_rs) ? `· 5m ${formatSignedRupee(row().chg_5m_rs)}` : ""}</small>
        }>
          <small>Net {formatSignedRupee(row().window_net_rs)}{row().window_bars_used ? ` · ${row().window_bars_used} bars` : ""}</small>
          <Show when={isNum(row().window_max_up_rs) || isNum(row().window_max_down_rs)}>
            <small>{formatSignedRupee(row().window_max_up_rs)} / {formatSignedRupee(row().window_max_down_rs)}</small>
          </Show>
        </Show>
      </td>
      <td>{num(row().open)}<small>{range()}</small></td>
      <td class="scanner-call-cell">
        <span class={callBadgeTone(call())}>{call().action || "WATCH"}</span>
        {call().actionable && isNum(call().confidence) ? ` · ${call().confidence}%` : ""}
        <Show when={call().entry} fallback={<small>{call().reason}</small>}>
          <small>E {num(call().entry)} · SL {num(call().stop_loss)} · T1 {num(call().target_1)}</small>
        </Show>
      </td>
      <td>{formatTurnover(row().turnover_cr)}<small>{formatCompactVolume(row().volume)}</small></td>
      <td>
        <div class="scanner-row-actions">
          <MonitorButton state={state} symbol={props.symbol} />
          <Show when={!state.symbols().includes(props.symbol)}>
            <button type="button" class="symbol-chip" title={`Save ${props.symbol} 5-minute CSV to watchlist`}
              onClick={() => void state.saveScannerSymbolToWatchlist(props.symbol)}>+ CSV</button>
          </Show>
        </div>
      </td>
    </tr>
  );
}

export default function MarketScannerReport(props) {
  const state = props.state;
  const scanner = state.scanner;
  const { scannerData: data, scannerFilters: filters, sortState, setSortState, currentPage, setCurrentPage } = scanner;
  const sorted = createMemo(() => sortScannerItems(data()?.items || [], sortState()));
  const size = () => filters().pageSize;
  const total = () => sorted().length;
  const pages = () => Math.max(1, Math.ceil(total() / size()));
  const start = () => (currentPage() - 1) * size();
  const rows = createMemo(() => sorted().slice(start(), start() + size()));
  const pause = () => pauseLabels[scanner.scannerPausedReason()];

  createEffect(() => {
    if (data() && currentPage() > pages()) setCurrentPage(pages());
  });

  function toggleSort(field) {
    setCurrentPage(1);
    setSortState((prev) => {
      if (prev.field !== field) return { field, dir: field === "symbol" ? "asc" : "desc" };
      if (prev.dir === "desc") return { field, dir: "asc" };
      return { field: "default", dir: "desc" };
    });
  }

  return (
    <article class="report scanner-card">
      <header class="report-head scanner-head">
        <h2>Market movers</h2>
        <select class="monitor-interval-select" aria-label="Auto-scan interval"
          value={String(scanner.scannerIntervalSec())}
          onChange={(event) => scanner.setScannerIntervalSec(Number(event.currentTarget.value))}>
          <For each={[10, 15, 30, 60, 0]}>
            {(seconds) => <option value={String(seconds)}>{seconds ? `Every ${seconds}s` : "Paused"}</option>}
          </For>
        </select>
      </header>
      <div class="decision-meta">
        <Show when={data()}>
          <span>Scanned {data().generated_at ? formatBarTimestamp(data().generated_at) : scanner.lastScannerSuccessAt()} IST</span>
          <Show when={!pause() && !scanner.scannerRefreshError()}><span>NSE Live</span></Show>
          <span>{total()} shown{isNum(data().total_candidates) ? ` of ${data().total_candidates} screened` : ""}</span>
        </Show>
        <Show when={pause()}><span role="status">{pause()}</span></Show>
      </div>
      <div class="scanner-tabs" role="group" aria-label="Market mover categories">
        <For each={categories}>
          {([id, label]) => (
            <button type="button" aria-pressed={filters().category === id} class="scanner-tab"
              onClick={() => {
                setSortState({ field: "default", dir: "desc" });
                scanner.selectScannerCategory(id);
              }}>{id === "burst_1m" ? surgeTabLabel(filters().min1mRs) : label}</button>
          )}
        </For>
      </div>
      <ScannerFilters state={state} />
      <Show when={data()?.top_picks?.length}>
        <TopCalls state={state} picks={data().top_picks} />
      </Show>
      <Show when={data()} fallback={
        <Show when={!scanner.scannerRefreshError()}>
          <p class="scanner-empty" role="status">{state.isRunning() ? "Scanning NSE..." : "Connect in Settings and select Scan now to load NSE movers."}</p>
        </Show>
      }>
        <Show when={total() > 0} fallback={
          <div class="scanner-empty">
            <h3>No stocks matched your current filters</h3>
            <p class="empty-copy">
              {filters().min1mRs
                ? `No match for Rs ${filters().min1mRs} in ${effectiveLookbackMin(filters().lookbackMin, filters().barMin)} min. Lower the threshold or widen the price range.`
                : "Widen your price range or turn off Calls only."}
            </p>
            <Show when={filters().min1mRs}>
              <button type="button" class="button secondary-button compact-button"
                onClick={() => scanner.updateScannerFilters({ min1mRs: "2" })}>Try 1m &gt;= Rs 2</button>
            </Show>
            <button type="button" class="button secondary-button compact-button" onClick={scanner.resetScannerFilters}>Reset filters</button>
          </div>
        }>
          <div class="scanner-table-wrap" role="region" aria-label="All movers" tabIndex={0}>
            <table class="scanner-table" aria-label="Market movers">
              <thead>
                <tr>
                  <For each={columns}>
                    {([field, label]) => {
                      const dir = () => sortState().field === field ? sortState().dir : "";
                      return (
                        <th scope="col" aria-sort={dir() === "asc" ? "ascending" : dir() === "desc" ? "descending" : "none"}>
                          <button type="button" class="scanner-sort-btn" onClick={() => toggleSort(field)}>
                            {label} <span aria-hidden="true">{dir() === "asc" ? "↑" : dir() === "desc" ? "↓" : "↕"}</span>
                          </button>
                        </th>
                      );
                    }}
                  </For>
                  <th scope="col">Action</th>
                </tr>
              </thead>
              <tbody>
                <For each={rows().map((row) => row.symbol)}>
                  {(symbol, index) => <MoverRow state={state} symbol={symbol} row={rows()[index()]} />}
                </For>
              </tbody>
            </table>
          </div>
          <nav class="scanner-pagination" aria-label="Market movers pagination">
            <span>Showing <strong>{start() + 1}-{start() + rows().length}</strong> of <strong>{total()}</strong></span>
            <div class="scanner-page-size">
              <label for="scannerPageSize">Rows</label>
              <select id="scannerPageSize" class="monitor-interval-select" value={String(size())} onChange={(event) => {
                setCurrentPage(1);
                scanner.updateScannerFilters({ pageSize: Number(event.currentTarget.value) }, { autoFetch: false });
              }}>
                <For each={[10, 15, 25, 50]}>{(value) => <option value={String(value)}>{value} / page</option>}</For>
              </select>
            </div>
            <div class="scanner-page-controls">
              <button type="button" class="scanner-page-btn" disabled={currentPage() <= 1}
                onClick={() => setCurrentPage(currentPage() - 1)}>Prev</button>
              <For each={buildPageWindow(currentPage(), pages())}>
                {(token) => typeof token === "number" ? (
                  <button type="button" class="scanner-page-btn" aria-current={token === currentPage() ? "page" : undefined}
                    onClick={() => setCurrentPage(token)}>{token}</button>
                ) : <span>...</span>}
              </For>
              <button type="button" class="scanner-page-btn" disabled={currentPage() >= pages()}
                onClick={() => setCurrentPage(currentPage() + 1)}>Next</button>
            </div>
          </nav>
        </Show>
      </Show>
    </article>
  );
}
