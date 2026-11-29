export default function AddStockPanel(props) {
  const state = props.state;
  return (
    <aside class="add-panel">
      <div class="section-heading compact">
        <h2>Expand catalog</h2>
      </div>
      <p class="panel-copy">Download 60 days of 5-minute NSE bars from Yahoo Finance.</p>
      <form class="add-form" onSubmit={state.addStock}>
        <div class="field">
          <label for="newSymbol">NSE ticker</label>
          <input
            id="newSymbol"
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
      <div class={`hint ${state.addHintTone()}`} aria-live="polite">{state.addHint()}</div>
    </aside>
  );
}
