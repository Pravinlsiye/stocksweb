import { Match, Show, Switch } from "solid-js";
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

function FeedError(props) {
  const state = props.state;
  const lastSuccess = () => props.monitor
    ? state.monitor.lastMonitorSuccessAt()
    : state.scanner.lastScannerSuccessAt();
  return (
    <div class="monitor-stale-banner" role="alert">
      <div>
        <strong>{props.monitor ? "Live refresh failed." : "Scanner refresh failed."}</strong>{" "}
        {props.error}
        <Show when={lastSuccess()} fallback=" No snapshot available.">
          {" "}Data may be stale. Last successful snapshot: {lastSuccess()} IST.
        </Show>
        <Show when={props.monitor}> Verify quotes on your broker terminal.</Show>
      </div>
      <button type="button" class="button secondary-button compact-button"
        disabled={state.isRunning()}
        onClick={() => props.monitor ? state.monitor.refreshMonitorNow() : state.scanner.refreshScannerNow()}>
        {props.monitor ? "Retry now" : "Retry scan"}
      </button>
    </div>
  );
}

export default function ResultsSection(props) {
  const state = props.state;
  const isMonitor = () => state.analysisType() === "monitor";
  const isScanner = () => state.analysisType() === "scanner";
  const newsSymbol = () => {
    if (isMonitor()) return state.monitor.monitorData()?.symbol;
    const report = state.primaryReport();
    return report?.kind === "intraday" ? report.symbol : "";
  };
  const feedError = () => isMonitor() ? state.monitor.monitorRefreshError()
    : isScanner() ? state.scanner.scannerRefreshError() : "";

  return (
    <section
      class="results-section"
      classList={{ "with-news": Boolean(newsSymbol()) }}
      id="mode-panel"
      role="tabpanel"
      aria-labelledby={`mode-${state.analysisType()}`}
      tabIndex={0}
    >
      <div class="reports-stack">
        <Show when={feedError()}>
          <FeedError state={state} monitor={isMonitor()} error={feedError()} />
        </Show>
        <Switch>
          <Match when={isScanner()}><MarketScannerReport state={state} /></Match>
          <Match when={state.isRunning() && !state.hasActiveOutput()}>
            <AnalysisSkeleton status={isMonitor() ? "Updating monitor..." : state.runStatus()} />
          </Match>
          <Match when={isMonitor() && state.monitor.monitorData()}>
            <LiveMonitorReport state={state} />
          </Match>
          <Match when={state.jobResults().length || state.jobError()}>
            <Show when={state.isRunning()}><span class="badge run">{state.runStatus()}</span></Show>
            <JobReports results={state.jobResults()} error={state.jobError()} />
          </Match>
          <Match when={!feedError()}>
            <div class="results-empty">
              <h2>{isMonitor() ? "Live monitor is idle" : "No report loaded yet"}</h2>
              <p class="empty-copy">
                {isMonitor()
                  ? "Choose a ticker and start the monitor to track price, risk, and exit changes."
                  : "Run analysis for the selected ticker or choose a recent symbol to open its report."}
              </p>
            </div>
          </Match>
        </Switch>
      </div>
      <div class="report-extras">
        <Show when={newsSymbol()}><NewsColumn state={state} symbol={newsSymbol()} /></Show>
        <AgentPromptPanel state={state} />
      </div>
    </section>
  );
}
