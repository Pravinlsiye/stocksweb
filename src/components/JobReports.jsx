import { For, Show } from "solid-js";
import IntradayReport from "./reports/IntradayReport.jsx";
import NextBarReport from "./reports/NextBarReport.jsx";
import {
  PatternReport,
  PredictReport,
  RefreshReport,
} from "./reports/PatternPredictReports.jsx";

export default function JobReports(props) {
  return (
    <Show
      when={!props.error}
      fallback={
        <div class="error-box" role="alert">
          <strong>Analysis failed:</strong> {props.error}
          <Show when={(props.results || []).some((result) => result.exit_code !== 0 && result.log)}>
            <ul class="job-error-list">
              <For each={(props.results || []).filter((result) => result.exit_code !== 0 && result.log)}>
                {(result) => (
                  <li>
                    <details>
                      <summary>{result.script} output</summary>
                      <pre>{result.log}</pre>
                    </details>
                  </li>
                )}
              </For>
            </ul>
          </Show>
        </div>
      }
    >
      <For each={props.results || []}>
        {(result) => {
          const data = result.data;
          const ok = result.exit_code === 0 && data;
          if (!ok) {
            return (
              <article class="report">
                <div class="report-head">
                  <strong>{result.script}</strong>
                  <span class="muted small">exit {result.exit_code}</span>
                </div>
                <div class="report-body">
                  <div class="error-box">{result.log || "(no output)"}</div>
                </div>
              </article>
            );
          }

          const title =
            data.kind === "intraday"
              ? "Intraday call"
              : data.kind === "predict"
                ? "Next-session prediction"
                : data.kind === "nextbar"
                  ? "Next 5-min bar (beta)"
                  : data.kind === "refresh"
                    ? "Market data sync"
                    : "Weekday pattern";
          try {
            return (
              <article class="report">
                <div class="report-head">
                  <strong>
                    {title}
                    {data.symbol ? `: ${data.symbol}` : ""}
                  </strong>
                  <span class="muted small">
                    {result.script}
                    {data.generated_at ? ` (${data.generated_at.replace("T", " ")})` : ""}
                  </span>
                </div>
                <div class="report-body">
                  <Show when={data.kind === "intraday"}>
                    <IntradayReport data={data} />
                  </Show>
                  <Show when={data.kind === "pattern"}>
                    <PatternReport data={data} />
                  </Show>
                  <Show when={data.kind === "predict"}>
                    <PredictReport data={data} />
                  </Show>
                  <Show when={data.kind === "nextbar"}>
                    <NextBarReport data={data} />
                  </Show>
                  <Show when={data.kind === "refresh"}>
                    <RefreshReport data={data} />
                  </Show>
                </div>
              </article>
            );
          } catch (error) {
            return (
              <article class="report">
                <div class="report-head">
                  <strong>
                    {title}
                    {data.symbol ? `: ${data.symbol}` : ""}
                  </strong>
                  <span class="muted small">{result.script}</span>
                </div>
                <div class="report-body">
                  <div class="error-box">
                    Could not display this report:{" "}
                    {error instanceof Error ? error.message : String(error)}
                  </div>
                </div>
              </article>
            );
          }
        }}
      </For>
    </Show>
  );
}
