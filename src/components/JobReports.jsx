import { ErrorBoundary, For, Show } from "solid-js";
import { formatBarTimestamp } from "../utils/format.js";
import IntradayReport from "./reports/IntradayReport.jsx";
import NextBarReport from "./reports/NextBarReport.jsx";
import {
  PatternReport,
  PredictReport,
  RefreshReport,
} from "./reports/PatternPredictReports.jsx";

const titles = {
  intraday: "Intraday call",
  predict: "Next-session prediction",
  nextbar: "Next 5-min bar (beta)",
  refresh: "Market data sync",
  pattern: "Weekday pattern",
};

function Report(props) {
  const { data, script } = props.result;
  return (
    <article class="report">
      <header class="report-head">
        <h2>{titles[data.kind] || script}{data.symbol ? `: ${data.symbol}` : ""}</h2>
        <span class="muted small">
          {data.generated_at ? `As of ${formatBarTimestamp(data.generated_at)} IST` : script}
        </span>
      </header>
      <div class="report-body">
        <ErrorBoundary fallback={(error) => <div class="error-box" role="alert">Could not display {script}: {error.message}</div>}>
          <Show when={data.kind === "intraday"}><IntradayReport data={data} /></Show>
          <Show when={data.kind === "pattern"}><PatternReport data={data} /></Show>
          <Show when={data.kind === "predict"}><PredictReport data={data} /></Show>
          <Show when={data.kind === "nextbar"}><NextBarReport data={data} /></Show>
          <Show when={data.kind === "refresh"}><RefreshReport data={data} /></Show>
        </ErrorBoundary>
      </div>
    </article>
  );
}

export default function JobReports(props) {
  const ok = (result) => result.exit_code === 0 && result.data;
  const reports = () => props.results.filter(ok);
  const errors = () => props.results.filter((result) => !ok(result));
  return (
    <>
      <Show when={props.error || errors().length}>
        <div class="error-box" role="alert">
          <strong>{reports().length ? "Partial report:" : "Analysis failed:"}</strong> {props.error}
          <Show when={errors().length}>
            <ul class="job-error-list">
              <For each={errors()}>
                {(result) => (
                  <li>
                    <details>
                      <summary>{result.script} output</summary>
                      <pre>{result.log || `No output (exit ${result.exit_code})`}</pre>
                    </details>
                  </li>
                )}
              </For>
            </ul>
          </Show>
        </div>
      </Show>
      <For each={reports()}>
        {(result, index) => (
          <Show when={index() > 0 && result.data.kind === "pattern"} fallback={<Report result={result} />}>
            <details class="secondary-report">
              <summary>Weekday pattern for {result.data.symbol} ({result.data.day})</summary>
              <Report result={result} />
            </details>
          </Show>
        )}
      </For>
    </>
  );
}
