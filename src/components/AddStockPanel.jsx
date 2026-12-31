import { createMemo, createSignal, For, Show } from "solid-js";
import { formatBarTimestamp } from "../utils/format";

export default function AddStockPanel(props) {
  const state = props.state;
  let dialog;
  const [query, setQuery] = createSignal("");
  const [behindOnly, setBehindOnly] = createSignal(false);
  const latest = createMemo(() => Object.values(state.stockCatalog()).reduce(
    (last, item) => item.last_bar > last ? item.last_bar : last, "",
  ));
  const behind = (item) => (state.stockCatalog()[item]?.last_bar || "") < latest();
  const selectedSymbol = () => state.symbol().trim().toUpperCase();
  const orderedSymbols = () => {
    const recent = state.quickSymbols();
    return [...recent, ...state.symbols().filter((item) => !recent.includes(item))]
      .filter((item) => item.includes(query().trim().toUpperCase()) && (!behindOnly() || behind(item)));
  };

  function pickSymbol(target) {
    state.setSymbol(target);
    dialog.close();
    if (state.analysisType() === "monitor" && state.connected()) {
      void state.runAnalysis();
    }
  }

  return (
    <dialog class="settings-dialog" aria-labelledby="watch-title"
      ref={(el) => { dialog = el; props.onReady(el); }}
      onClose={() => { setQuery(""); setBehindOnly(false); }}>
      <section class="watchlist-panel settings-sheet">
      <header class="settings-header">
        <h2 id="watch-title">Watchlist ({state.symbols().length})</h2>
        <button class="close-button" type="button" onClick={() => dialog.close()}>Close</button>
      </header>
      <div class="settings-content">
      <label class="field">Filter symbols
        <input autofocus type="search" value={query()} onInput={(e) => setQuery(e.currentTarget.value)} />
      </label>
      <label class="watchlist-behind"><input type="checkbox" checked={behindOnly()} onChange={(e) => setBehindOnly(e.currentTarget.checked)} /> Behind latest CSV bar only</label>
      <div class="watchlist-actions">
        <Show when={selectedSymbol() && state.symbols().includes(selectedSymbol())}>
          <button
            class="button secondary-button compact-button"
            type="button"
            disabled={!state.connected() || state.isRefreshing()}
            onClick={() => state.refreshMarketData(selectedSymbol())}
          >
            {state.isRefreshing() ? "Syncing..." : `Sync ${selectedSymbol()}`}
          </button>
        </Show>
        <button
          class="button text-button watchlist-sync-all"
          type="button"
          disabled={!state.connected() || state.isRefreshing()}
          onClick={() => state.refreshMarketData()}
        >
          {state.isRefreshing() ? "Syncing..." : "Sync all CSVs"}
        </button>
      </div>

      <Show when={state.syncNotice()}>
        {(notice) => <div class={`hint ${notice().tone}`} role="status">{notice().text}</div>}
      </Show>
      <p class="watchlist-note">5-minute data · latest CSV bar</p>
      <div class="watchlist-list" role="group" aria-label="Watchlist tickers">
        <Show
          when={state.symbols().length}
          fallback={<p class="watchlist-empty">Connect the API to load symbols.</p>}
        >
          <For each={orderedSymbols()} fallback={<p>No matching tickers.</p>}>
            {(item) => {
              const isSelected = () => selectedSymbol() === item;
              const lastBar = () => state.stockCatalog()[item]?.last_bar;
              return (
                <button
                  type="button"
                  class={`watchlist-item ${isSelected() ? "active" : ""}`}
                  aria-pressed={isSelected()}
                  onClick={() => pickSymbol(item)}
                >
                  <strong>{item}</strong>
                  <span>{behind(item) ? "Behind · " : ""}{lastBar() ? formatBarTimestamp(lastBar()) : "No CSV data"}</span>
                </button>
              );
            }}
          </For>
        </Show>
      </div>

      <form class="watchlist-add-form" onSubmit={state.addStock}>
        <div class="field">
          <label for="newSymbol">NSE ticker</label>
          <input
            id="newSymbol" aria-describedby="add-hint" aria-invalid={state.addHintTone() === "bad"}
            value={state.newSymbol()}
            onInput={(event) => state.setNewSymbol(event.currentTarget.value.toUpperCase())}
            placeholder="NYKAA"
            autocomplete="off"
          />
        </div>
        <button class="button secondary-button" type="submit" disabled={!state.connected()}>
          Add symbol
        </button>
      </form>
      <div id="add-hint" class={`hint watchlist-hint ${state.addHintTone()}`} aria-live="polite">{state.addHint()}</div>
      </div>
      </section>
    </dialog>
  );
}
