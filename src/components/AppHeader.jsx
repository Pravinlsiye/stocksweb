export default function AppHeader(props) {
  const state = props.state;
  return (
    <header class="app-header">
      <div class="brand">
        <span class="brand-mark" aria-hidden="true">S</span>
        <div>
          <span class="brand-name">Stocks Analysis</span>
          <span class="brand-subtitle">Market workstation</span>
        </div>
      </div>
      <div class="header-actions">
        <span class={`connection-status ${state.connected() ? "ok" : "bad"}`}>
          <span class="status-dot" aria-hidden="true" />
          {state.connected() ? `Connected · ${state.symbols().length} stocks` : "Offline"}
        </span>
        <button class="icon-button" type="button" onClick={props.onActivity} disabled={!state.connected()}>
          Activity
        </button>
        <button class="icon-button" type="button" onClick={props.onSettings}>
          Settings
        </button>
      </div>
    </header>
  );
}
