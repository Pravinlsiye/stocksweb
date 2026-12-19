import { For, Show } from "solid-js";
import { formatBarTimestamp } from "../utils/format";

export default function AnalysisPanel(props) {
  const state = props.state;
  const isScanner = () => state.analysisType() === "scanner";
  const isLiveMode = () => state.analysisType() === "monitor" || isScanner();

  function pickSymbol(target) {
    state.setSymbol(target);
    if (state.analysisType() === "monitor" && state.connected()) {
      void state.runAnalysis();
    }
  }

  function primaryButtonLabel() {
    if (isScanner()) {
      return state.isRunning() ? "Scanning..." : "Scan movers";
    }
    if (state.analysisType() === "monitor") {
      return state.isRunning() ? "Updating..." : "Start monitor";
    }
    return state.isRunning() ? "Running..." : "Run analysis";
  }

  return (
    <section class="analysis-panel">
      <div class="section-heading">
        <h2>{isScanner() ? "Market movers scanner" : "Run analysis"}</h2>
        <div class="symbol-meta">
          <Show when={!isScanner() && state.selectedStockMeta()?.last_bar}>
            <span class="bar-freshness">
              CSV bar: {formatBarTimestamp(state.selectedStockMeta().last_bar)}
            </span>
          </Show>
          <Show when={isScanner() && state.scannerData()?.total_candidates}>
            <span class="bar-freshness">
              NSE matched: {state.scannerData().total_candidates}
            </span>
          </Show>
          <span class="symbol-count">{state.symbols().length} in watchlist</span>
        </div>
      </div>

      <form class="analysis-controls" onSubmit={state.runAnalysis}>
        <Show
          when={!isScanner()}
          fallback={
            <div class="field">
              <label for="scannerUniverse">Scan universe (no symbol needed)</label>
              <select
                id="scannerUniverse"
                value={state.scannerFilters().universe}
                onChange={(event) =>
                  state.updateScannerFilters({ universe: event.currentTarget.value })
                }
              >
                <option value="nse_all">All NSE live equities (auto-discover movers)</option>
                <option value="watchlist">Saved CSV watchlist ({state.symbols().length} stocks)</option>
              </select>
            </div>
          }
        >
          <div class="field">
            <label for="symbol">
              Symbol <span class="kbd-hint" aria-hidden="true">/</span>
            </label>
            <input
              id="symbol"
              ref={(el) => props.onSymbolInputReady?.(el)}
              list="symbolList"
              value={state.symbol()}
              onInput={(event) => state.setSymbol(event.currentTarget.value.toUpperCase())}
              placeholder="RELIANCE or NIFTY 50"
              autocomplete="off"
            />
            <datalist id="symbolList">
              <For each={state.symbols()}>{(item) => <option value={item} />}</For>
            </datalist>
          </div>
        </Show>
        <div class="field narrow">
          <label for="type">Mode</label>
          <select
            id="type"
            value={state.analysisType()}
            onChange={(event) => state.setAnalysisType(event.currentTarget.value)}
          >
            <option value="scanner">Market movers (live scan)</option>
            <option value="intraday">Intraday call</option>
            <option value="monitor">Live monitor (1m)</option>
            <option value="predict">Next trading session</option>
            <option value="nextbar">Next 5-min bar (beta)</option>
          </select>
        </div>
        <button
          class="button primary-button run-button"
          type="submit"
          disabled={!state.connected() || (state.isRunning() && !isLiveMode())}
        >
          {primaryButtonLabel()}
        </button>
      </form>

      <Show when={!isScanner() && state.quickSymbols().length}>
        <div class="quick-symbols" role="group" aria-label="Quick symbols">
          <For each={state.quickSymbols()}>
            {(item) => {
              const isSelected = () => state.symbol().trim().toUpperCase() === item;
              return (
                <button
                  type="button"
                  class={`symbol-chip ${isSelected() ? "active" : ""}`}
                  aria-pressed={isSelected()}
                  onClick={() => pickSymbol(item)}
                >
                  {item}
                </button>
              );
            }}
          </For>
        </div>
      </Show>

      <div class="analysis-status-row">
        <div class={`hint ${state.runHintTone()}`} aria-live="polite">{state.runHint()}</div>
        <Show when={state.runStatus()}>
          <span class={`badge ${state.runStatusTone()}`}>{state.runStatus()}</span>
        </Show>
      </div>
    </section>
  );
}
