import { onMount } from "solid-js";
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

  onMount(async () => {
    if (!state.key().trim()) {
      settingsDialog.showModal();
      return;
    }

    const connected = await state.connect();
    if (!connected) settingsDialog.showModal();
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
            <p class="eyebrow">Analysis workspace</p>
            <h1>Market signals</h1>
          </div>
          <button
            class="button secondary-button"
            type="button"
            disabled={!state.connected()}
            onClick={state.refreshMarketData}
          >
            Refresh market data
          </button>
        </section>

        <div class="workspace-grid">
          <AnalysisPanel state={state} />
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
