import { For, Show } from "solid-js";

export default function ScannerViewsBar(props) {
  const state = props.state;
  return (
    <div class="scanner-views-bar">
      <label class="sr-only" for="scannerViewSelect">Saved filter view</label>
      <select
        id="scannerViewSelect"
        class="monitor-interval-select scanner-view-select"
        value={state.scanner.scannerActiveViewId() || ""}
        disabled={!state.connected()}
        onChange={(event) => {
          const next = event.currentTarget.value;
          if (!next) {
            state.scanner.updateScannerFilters({}, { autoFetch: false, persistViewId: "" });
            return;
          }
          props.onSelect();
          if (next === "__defaults__") {
            state.scanner.resetScannerFilters();
            return;
          }
          state.scanner.applyScannerView(next);
        }}
      >
        <option value="">Custom filters</option>
        <option value="__defaults__">Default</option>
        <For each={state.scanner.scannerViews()}>
          {(view) => <option value={view.id}>{view.name}</option>}
        </For>
      </select>
      <button
        type="button"
        class="button secondary-button compact-button"
        disabled={!state.connected()}
        onClick={() => {
          const name = globalThis.prompt?.("View name (saved on server)");
          if (name?.trim()) void state.scanner.saveScannerView(name.trim());
        }}
      >
        Save view
      </button>
      <Show when={props.expanded}>
        <button type="button" class="button secondary-button compact-button"
          disabled={!state.connected()}
          onClick={() => { props.onSelect(); void state.scanner.resetScannerFiltersOnServer(); }}>
          Reset default
        </button>
        <button type="button" class="button secondary-button compact-button"
          disabled={!state.connected()}
          onClick={() => void state.scanner.saveCurrentFiltersAsDefaults()}>
          Set as default
        </button>
      </Show>
      <Show when={state.scanner.scannerActiveViewId()}>
        <button
          type="button"
          class="button secondary-button compact-button"
          disabled={!state.connected()}
          onClick={() => {
            const id = state.scanner.scannerActiveViewId();
            if (id && globalThis.confirm?.("Delete this saved view?")) {
              void state.scanner.deleteScannerView(id);
            }
          }}
        >
          Delete view
        </button>
      </Show>
    </div>
  );
}
