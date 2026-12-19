import { onCleanup, onMount, Show } from "solid-js";
import { createStocksState } from "./state/createStocksState";
import AppHeader from "./components/AppHeader";
import AnalysisPanel from "./components/AnalysisPanel";
import AddStockPanel from "./components/AddStockPanel";
import ResultsSection from "./components/ResultsSection";
import SettingsDialog from "./components/SettingsDialog";
import ActivityDialog from "./components/ActivityDialog";

export default function App() {
  const state = createStocksState();
  let settingsDialog;
  let activityDialog;
  let symbolInput;

  function handleGlobalKeyDown(event) {
    if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey) return;
    const tag = document.activeElement?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    if (settingsDialog?.open || activityDialog?.open) return;
    event.preventDefault();
    symbolInput?.focus();
    symbolInput?.select();
  }

  onMount(async () => {
    window.addEventListener("keydown", handleGlobalKeyDown);
    void state.refreshHealth();
    if (!state.key().trim()) {
      settingsDialog.showModal();
      return;
    }

    const connected = await state.connect();
    if (!connected) settingsDialog.showModal();
  });

  onCleanup(() => {
    window.removeEventListener("keydown", handleGlobalKeyDown);
    state.dispose();
  });

  async function openActivity() {
    activityDialog.showModal();
    await state.refreshJobs();
  }

  return (
    <>
      <AppHeader
        state={state}
        onSettings={() => settingsDialog.showModal()}
        onActivity={openActivity}
      />

      <main class="workspace">
        <section class="workspace-heading">
          <div>
            <p class="eyebrow">NSE 5-minute workstation</p>
            <h1>Market signals</h1>
          </div>
          <div class="workspace-actions">
            <Show when={state.symbol().trim() && state.symbols().includes(state.symbol().trim().toUpperCase())}>
              <button
                class="button secondary-button compact-button"
                type="button"
                disabled={!state.connected() || state.isRefreshing()}
                onClick={() => state.refreshMarketData(state.symbol())}
              >
                {state.isRefreshing() ? "Syncing..." : `Sync ${state.symbol().trim().toUpperCase()}`}
              </button>
            </Show>
            <button
              class="button secondary-button compact-button"
              type="button"
              disabled={!state.connected() || state.isRefreshing()}
              onClick={() => state.refreshMarketData()}
            >
              {state.isRefreshing() ? "Syncing..." : "Sync all CSVs"}
            </button>
          </div>
        </section>

        <div class="workspace-grid">
          <AnalysisPanel
            state={state}
            onSymbolInputReady={(element) => {
              symbolInput = element;
            }}
          />
          <AddStockPanel state={state} />
        </div>

        <ResultsSection state={state} />
      </main>

      <SettingsDialog
        state={state}
        onReady={(element) => {
          settingsDialog = element;
        }}
      />
      <ActivityDialog
        state={state}
        onReady={(element) => {
          activityDialog = element;
        }}
      />
    </>
  );
}
