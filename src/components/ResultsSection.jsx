import { For, Show } from "solid-js";
import JobReports from "./JobReports";
import LiveMonitorReport from "./LiveMonitorReport";
import MarketScannerReport from "./MarketScannerReport";
import AgentPromptPanel from "./AgentPromptPanel";
import NewsColumn from "./NewsColumn";

function AnalysisSkeleton(props) {
  return (
    <div class="skeleton-report" aria-live="polite" aria-busy="true">
      <div class="skeleton-head">
        <span class="skeleton-bar w-40" />
        <span class="badge run">{props.status || "Running analysis..."}</span>
      </div>
      <div class="skeleton-verdict">
        <span class="skeleton-bar w-24 h-lg" />
        <span class="skeleton-bar w-28 h-lg" />
        <span class="skeleton-bar w-32 h-lg" />
      </div>
      <div class="skeleton-columns">
        <div class="skeleton-pane">
          <span class="skeleton-bar w-32" />
          <span class="skeleton-bar w-full" />
          <span class="skeleton-bar w-80" />
          <span class="skeleton-bar w-90" />
        </div>
        <div class="skeleton-pane">
          <span class="skeleton-bar w-28" />
          <span class="skeleton-bar w-full" />
          <span class="skeleton-bar w-90" />
          <span class="skeleton-bar w-70" />
        </div>
      </div>
    </div>
  );
}

export default function ResultsSection(props) {
  const state = props.state;
  const isMonitorMode = () => state.analysisType() === "monitor";
  const isScannerMode = () => state.analysisType() === "scanner";
  const isIntradayMode = () => state.analysisType() === "intraday";
  const reportSymbol = () => {
    const hit = (state.jobResults() || []).find((result) => result?.data?.symbol);
    return String(hit?.data?.symbol || state.symbol() || "").trim().toUpperCase();
  };
  const monitorSymbol = () => String(
    state.monitor.monitorData()?.symbol || state.symbol() || "",
  ).trim().toUpperCase();

  return (
    <section class="results-section" aria-labelledby="resultsHeading">
      <div class="section-heading results-heading">
        <h2 id="resultsHeading">
          {isScannerMode()
            ? "NSE market movers & intraday calls"
            : isMonitorMode()
              ? "Live stock monitor"
              : "Analysis output"}
        </h2>
        <Show when={state.isRunning() && state.hasActiveOutput()}>
          <span class="badge run">Updating ({state.runStatus()})</span>
        </Show>
      </div>

      <Show
        when={!isScannerMode()}
        fallback={<MarketScannerReport state={state} />}
      >
        <Show
          when={!state.isRunning() || state.hasActiveOutput()}
          fallback={<AnalysisSkeleton status={state.runStatus()} />}
        >
          <Show
            when={
              isMonitorMode()
                ? Boolean(state.monitor.monitorData())
                : Boolean(state.jobResults().length || state.jobError())
            }
            fallback={
              <div class="results-empty">
                <div class="empty-state">
                  <p class="empty-title">
                    {isMonitorMode() ? "Live monitor is idle" : "No report loaded yet"}
                  </p>
                  <p class="empty-copy">
                    {isMonitorMode()
                      ? "Pick an NSE symbol and start the 1-minute monitor for 5-15m horizon forecasts, Entry Radar, and live Exit tracking."
                      : "Choose an NSE symbol above and run an intraday call, a next-session view, or the beta next-bar prediction."}
                  </p>
                  <Show when={state.quickSymbols().length}>
                    <div class="empty-quick-actions">
                      <For each={state.quickSymbols().slice(0, 4)}>
                        {(sym) => (
                          <button
                            type="button"
                            class="symbol-chip"
                            onClick={() => {
                              state.setSymbol(sym);
                              void state.runAnalysis();
                            }}
                          >
                            {isMonitorMode() ? `Monitor ${sym}` : `Analyze ${sym}`}
                          </button>
                        )}
                      </For>
                    </div>
                  </Show>
                </div>
              </div>
            }
          >
            <Show
              when={isMonitorMode()}
              fallback={
                <Show
                  when={isIntradayMode()}
                  fallback={
                    <div class="reports-stack">
                      <JobReports results={state.jobResults()} error={state.jobError()} />
                    </div>
                  }
                >
                  <div class="insight-layout">
                    <div class="reports-stack">
                      <JobReports results={state.jobResults()} error={state.jobError()} />
                    </div>
                    <NewsColumn state={state} symbol={reportSymbol()} />
                  </div>
                </Show>
              }
            >
              <div class="insight-layout">
                <LiveMonitorReport state={state} />
                <NewsColumn state={state} symbol={monitorSymbol()} />
              </div>
            </Show>
          </Show>
        </Show>
      </Show>

      <AgentPromptPanel state={state} />
    </section>
  );
}
