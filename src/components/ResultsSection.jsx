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
  const reportHeading = () => {
    if (isScannerMode()) return "NSE market movers & intraday calls";
    if (isMonitorMode()) return "Live stock monitor";
    const kind = (state.jobResults() || []).find((result) => result?.data?.kind)?.data?.kind;
    if (kind === "refresh") return "Market data refresh";
    if (kind === "pattern") return "Weekday pattern";
    if (kind === "predict") return "Next session outlook";
    if (kind === "nextbar") return "Next bar outcomes";
    if (kind === "intraday") return "Intraday report";
    if (state.jobError()) return "Analysis status";
    if (state.analysisType() === "predict") return "Next session outlook";
    if (state.analysisType() === "nextbar") return "Next bar outcomes";
    return "Intraday report";
  };
  const reportContextNote = () => {
    if (state.isRunning() || isScannerMode() || isMonitorMode()) return "";
    const report = (state.jobResults() || []).find((result) => result?.data?.symbol);
    if (!report || report.data.kind === "refresh") return "";
    const data = report.data;
    const reportSymbol = String(data.symbol || "").trim().toUpperCase();
    const selectedSymbol = String(state.symbol() || "").trim().toUpperCase();
    const reportMode = data.kind === "pattern" ? "intraday" : data.kind;
    const modeMismatch = reportMode !== state.analysisType();
    const symbolMismatch = reportSymbol && selectedSymbol && reportSymbol !== selectedSymbol;
    if (!modeMismatch && !symbolMismatch) return "";
    const reportLabel = {
      intraday: "Intraday",
      predict: "Next session",
      nextbar: "Next bar",
      pattern: "Weekday pattern",
    }[data.kind] || "Analysis";
    const selectedMode = {
      intraday: "Intraday",
      predict: "Next session",
      nextbar: "Next bar",
    }[state.analysisType()] || "selected";
    const reportContext = `${reportLabel} report${reportSymbol ? ` for ${reportSymbol}` : ""}`;
    const selectedContext = selectedSymbol ? `${selectedSymbol} is selected` : "No symbol is selected";
    const modeContext = modeMismatch ? ` in ${selectedMode} mode` : "";
    return `Showing ${reportContext}; ${selectedContext}${modeContext}. Run ${selectedMode} to update it.`;
  };

  return (
    <section
      class="results-section"
      id="mode-panel"
      role="tabpanel"
      aria-labelledby={`mode-${state.analysisType()}`}
      tabIndex={0}
    >
      <div class="section-heading results-heading">
        <h2 id="resultsHeading">{reportHeading()}</h2>
        <Show when={state.isRunning() && state.hasActiveOutput()}>
          <span class="badge run">Updating ({state.runStatus()})</span>
        </Show>
      </div>
      <Show when={reportContextNote()}>
        <p class="report-context-note" role="status">{reportContextNote()}</p>
      </Show>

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
                      ? "Choose a ticker and start the monitor to track price, risk, and exit changes."
                      : "Select a ticker from the watchlist, then run an intraday, next-session, or next-bar report."}
                  </p>
                  <Show when={state.quickSymbols().length}>
                    <div class="empty-quick-actions" role="group" aria-label="Recent symbols">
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
