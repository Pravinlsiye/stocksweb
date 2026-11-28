export default function AddStockPanel(props) {
  const state = props.state;
  return (
    <aside class="add-panel">
      <div class="section-heading compact">
        <div>
          <p class="section-kicker">Data</p>
          <h2>Add stock</h2>
        </div>
      </div>
      <p class="panel-copy">Add an NSE symbol and download 60 days of 5-minute history.</p>
      <form class="add-form" onSubmit={state.addStock}>
        <div class="field">
          <label for="newSymbol">NSE symbol</label>
          <input
            id="newSymbol"
            value={state.newSymbol()}
            onInput={(event) => state.setNewSymbol(event.currentTarget.value.toUpperCase())}
            placeholder="e.g. NYKAA"
            autocomplete="off"
          />
        </div>
        <button class="button secondary-button" type="submit" disabled={!state.connected()}>
          Fetch 60 days
        </button>
      </form>
      <div class={`hint ${state.addHintTone()}`} aria-live="polite">{state.addHint()}</div>
    </aside>
  );
}
