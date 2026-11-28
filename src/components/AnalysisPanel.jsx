import { For, Show } from "solid-js";

export default function AnalysisPanel(props) {
  const state = props.state;
  return (
    <section class="analysis-panel">
      <div class="section-heading">
        <div>
          <p class="section-kicker">Run</p>
          <h2>Analysis</h2>
        </div>
        <span class="symbol-count">{state.symbols().length} symbols</span>
      </div>
      <form class="analysis-controls" onSubmit={state.runAnalysis}>
        <div class="field">
          <label for="symbol">Stock</label>
          <input
            id="symbol"
            list="symbolList"
            value={state.symbol()}
            onInput={(event) => state.setSymbol(event.currentTarget.value.toUpperCase())}
            placeholder="e.g. ADANIGREEN"
            autocomplete="off"
          />
          <datalist id="symbolList">
            <For each={state.symbols()}>{(item) => <option value={item} />}</For>
          </datalist>
        </div>
        <div class="field narrow">
          <label for="type">Analysis type</label>
          <select
            id="type"
            value={state.analysisType()}
            onChange={(event) => state.setAnalysisType(event.currentTarget.value)}
          >
            <option value="intraday">Intraday call</option>
            <option value="predict">Predict next trading day</option>
          </select>
        </div>
        <button class="button primary-button run-button" type="submit" disabled={!state.connected()}>
          Run analysis
        </button>
      </form>
      <div class={`hint ${state.runHintTone()}`} aria-live="polite">{state.runHint()}</div>
      <Show when={state.runStatus()}>
        <span class={`badge ${state.runStatusTone()}`}>{state.runStatus()}</span>
      </Show>
    </section>
  );
}
