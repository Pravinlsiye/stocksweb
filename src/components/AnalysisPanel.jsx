import { createEffect, createSignal, For, Show } from "solid-js";
import { formatBarTimestamp } from "../utils/format";

export default function AnalysisPanel(props) {
  const state = props.state;
  const [draft, setDraft] = createSignal(state.symbol());
  const isScanner = () => state.analysisType() === "scanner";
  const isMonitor = () => state.analysisType() === "monitor";
  const selected = () => draft().trim().toUpperCase();
  const meta = () => state.stockCatalog()[selected()];
  const contextNote = () => {
    if (isScanner() || state.isRunning()) return "";
    const report = isMonitor() ? state.monitor.monitorData() : state.primaryReport();
    if (!report?.symbol || report.kind === "refresh" || report.symbol === selected()) return "";
    const label = {
      intraday: "Intraday", predict: "Next session", nextbar: "Next bar", pattern: "Weekday pattern",
    }[report.kind];
    const selection = selected() ? `${selected()} is selected` : "No symbol is selected";
    if (isMonitor()) return `Monitoring ${report.symbol}; ${selection}. Submit to change the monitor.`;
    return `Showing ${label} report for ${report.symbol}; ${selection}. Run ${label} to update it.`;
  };
  createEffect(() => {
    state.analysisType();
    setDraft(state.symbol());
  });

  function run(event, ticker = selected()) {
    event?.preventDefault();
    if (!isScanner()) {
      setDraft(ticker);
      state.setSymbol(ticker);
    }
    void state.runAnalysis();
  }

  function primaryButtonLabel() {
    if (isScanner()) return state.isRunning() ? "Scanning..." : "Scan now";
    if (isMonitor()) {
      if (state.isRunning()) return "Updating...";
      return state.monitor.activeSymbol() === selected() ? "Refresh monitor" : "Start monitor";
    }
    return state.isRunning() ? "Running..." : "Run analysis";
  }

  return (
    <section class="analysis-panel" aria-label="Analysis controls">
      <form class="analysis-controls" onSubmit={run}>
        <div class="field">
          <label class="sr-only" for="symbolOrUniverse">{isScanner() ? "Where to scan" : "Symbol"}</label>
          <Show
            when={isScanner()}
            fallback={
              <>
                <input
                  id="symbolOrUniverse"
                  ref={(el) => props.onSymbolInputReady?.(el)}
                  type="search"
                  list="symbolList"
                  value={draft()}
                  aria-describedby="run-hint"
                  aria-keyshortcuts="/"
                  onInput={(event) => setDraft(event.currentTarget.value.toUpperCase())}
                  placeholder="RELIANCE or NIFTY 50"
                  autocomplete="off"
                />
                <datalist id="symbolList">
                  <For each={state.symbols()}>{(item) => <option value={item} />}</For>
                </datalist>
              </>
            }
          >
            <select
              id="symbolOrUniverse"
              value={state.scanner.scannerFilters().universe || "nse_all"}
              onChange={(event) =>
                state.scanner.updateScannerFilters({ universe: event.currentTarget.value })
              }
            >
              <option value="nse_all">All NSE equities</option>
              <option value="watchlist">Watchlist ({state.symbols().length} stocks)</option>
            </select>
          </Show>
          <Show when={!isScanner()}><kbd aria-hidden="true">/</kbd></Show>
        </div>
        <button class="button primary-button run-button" type="submit" disabled={!state.connected() || state.isRunning()}>
          {primaryButtonLabel()}
        </button>
        <Show when={!isScanner()}>
          <div class="recent" role="group" aria-label="Recent symbols">
            <For each={state.quickSymbols().filter((item) => item !== state.symbol()).slice(0, 4)}>
              {(item) => (
                <button class="text-button" type="button" disabled={state.isRunning() && !isMonitor()}
                  aria-label={`${isMonitor() ? "Monitor" : "Analyze"} ${item}`}
                  onClick={() => run(null, item)}>{item}</button>
              )}
            </For>
          </div>
          <Show when={meta()?.last_bar}>
            <span class="freshness muted">Saved bars to {formatBarTimestamp(meta().last_bar)}</span>
          </Show>
          <Show when={state.symbols().includes(selected())}>
            <button class="text-button sync" type="button" aria-label={`Sync ${selected()}`}
              disabled={state.isRefreshing() || !state.connected()}
              onClick={() => state.refreshMarketData(selected())}>Sync</button>
          </Show>
        </Show>
        <button class="button secondary-button watchlist-trigger" aria-haspopup="dialog" type="button" onClick={props.onWatchlist}>Watchlist</button>
      </form>
      <div id="run-hint" class={`hint ${state.runHintTone()}`} role="status">{state.runHint()}</div>
      <Show when={state.syncNotice()}>
        {(notice) => <div class={`hint ${notice().tone}`} role="status">{notice().text}</div>}
      </Show>
      <Show when={contextNote()}><p class="report-context-note" role="status">{contextNote()}</p></Show>
      <span class="sr-only" role="status">{state.runStatus()}</span>
    </section>
  );
}
