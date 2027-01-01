import { createSignal, For, Show } from "solid-js";

const MODES = [
  { id: "scanner", label: "Movers" },
  { id: "intraday", label: "Intraday" },
  { id: "predict", label: "Next session" },
  { id: "nextbar", label: "Next bar beta" },
  { id: "monitor", label: "Monitor" },
];

export default function AppHeader(props) {
  const state = props.state;
  const modeRefs = {};
  const [focused, setFocused] = createSignal("");

  function moveModeFocus(event, index) {
    let nextIndex = index;
    if (event.key === "ArrowRight") nextIndex = (index + 1) % MODES.length;
    else if (event.key === "ArrowLeft") nextIndex = (index + MODES.length - 1) % MODES.length;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = MODES.length - 1;
    else return;
    event.preventDefault();
    const nextMode = MODES[nextIndex];
    modeRefs[nextMode.id]?.focus();
  }

  return (
    <header class="app-header">
      <h1>StocksWeb</h1>
      <div class="mode-tabs" role="tablist" aria-label="Analysis mode">
        <For each={MODES}>
          {(mode, index) => {
            const active = () => state.analysisType() === mode.id;
            return (
              <button
                id={`mode-${mode.id}`}
                ref={(element) => {
                  modeRefs[mode.id] = element;
                }}
                class={`mode-tab ${active() ? "active" : ""}`}
                type="button"
                role="tab"
                aria-selected={active()}
                aria-controls="mode-panel"
                tabIndex={(focused() || state.analysisType()) === mode.id ? 0 : -1}
                onFocus={() => setFocused(mode.id)}
                onBlur={() => setFocused("")}
                onKeyDown={(event) => moveModeFocus(event, index())}
                onClick={() => state.setAnalysisType(mode.id)}
              >
                {mode.label}
              </button>
            );
          }}
        </For>
      </div>

      <nav class="header-actions" aria-label="Workspace controls">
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
          class="header-button"
          type="button"
          onClick={props.onActivity}
          disabled={!state.connected()}
          aria-haspopup="dialog"
        >
          Activity
          <Show when={state.jobs().some((job) => job.status === "queued" || job.status === "running")}>
            <span class="header-count-dot" aria-hidden="true" />
          </Show>
        </button>
        <button class="header-button" type="button" aria-haspopup="dialog" onClick={props.onSettings}>
          Settings
        </button>
      </nav>
    </header>
  );
}
