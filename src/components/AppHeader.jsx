import { Show } from "solid-js";
import { formatBuildVersionLine } from "../appVersion.js";

function themeLabel(mode) {
  if (mode === "light") return "Theme: Light";
  if (mode === "dark") return "Theme: Dark";
  return "Theme: Auto";
}

export default function AppHeader(props) {
  const state = props.state;
  return (
    <header class="app-header">
      <div class="brand">
        <span class="brand-mark" aria-hidden="true">SA</span>
        <div>
          <span class="brand-name">StocksAOI</span>
          <span class="brand-subtitle">Intraday & session analytics</span>
          <span class="brand-version muted small">
            {formatBuildVersionLine(state.apiBuildLabel(), state.apiScannerSchemaVersion())}
          </span>
        </div>
      </div>
      <div class="header-actions">
        <span class={`connection-status ${state.connected() ? "ok" : "bad"}`}>
          <span class="status-dot" aria-hidden="true" />
          <span>
            {state.connected() ? `${state.symbols().length} symbols` : "Offline"}
            <Show when={state.connected() && state.marketStatus()}>
              {` (${state.marketStatus()})`}
            </Show>
          </span>
        </span>
        <button
          class="icon-button"
          type="button"
          onClick={state.cycleTheme}
          title="Switch color theme (Auto, Light, Dark)"
        >
          {themeLabel(state.theme())}
        </button>
        <button
          class="icon-button"
          type="button"
          onClick={props.onActivity}
          disabled={!state.connected()}
        >
          Queue
          <Show when={state.jobs().some((job) => job.status === "queued" || job.status === "running")}>
            <span class="header-count-dot" aria-hidden="true" />
          </Show>
        </button>
        <button class="icon-button" type="button" onClick={props.onSettings}>
          Settings
        </button>
      </div>
    </header>
  );
}
