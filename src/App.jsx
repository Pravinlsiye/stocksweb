import { onCleanup, onMount } from "solid-js";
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
  let watchlist;

  function handleGlobalKeyDown(event) {
    if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey) return;
    const tag = document.activeElement?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    if (document.querySelector("dialog[open]") || !symbolInput?.isConnected) return;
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
      <a class="skip-link" href="#workspace-main">Skip to market workspace</a>
      <AppHeader
        state={state}
        onSettings={() => settingsDialog.showModal()}
        onActivity={openActivity}
      />

      <main class="workspace" id="workspace-main" tabindex="-1">
        <AnalysisPanel
          state={state}
          onWatchlist={() => watchlist.showModal()}
          onSymbolInputReady={(element) => { symbolInput = element; }}
        />
        <ResultsSection state={state} />
      </main>

      <AddStockPanel state={state} onReady={(element) => { watchlist = element; }} />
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
