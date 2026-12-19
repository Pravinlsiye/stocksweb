import { For, Show } from "solid-js";
import { directionTone, isNum } from "../../utils/format.js";
import { Metric, Pane } from "./ReportPrimitives.jsx";

function predictionLabel(value) {
  if (value === "up") return "Up";
  if (value === "down") return "Down";
  if (value === "abstain") return "Abstain";
  return value || "-";
}

function share(value) {
  return isNum(value) ? `${(value * 100).toFixed(1)}%` : "-";
}

function reasonLabel(reason) {
  if (reason === "near_50") return "Probability is too close to 50%.";
  if (reason === "thin_bucket") return "Not enough past bars in this pattern bucket yet.";
  if (reason === "conflicting") return "Bullish and bearish patterns fired on the same bar.";
  return "";
}

export default function NextBarReport(props) {
  const data = () => props.data || {};
  const latest = () => data().latest || {};
  const scored = () => data().walk_forward || {};

  return (
    <>
      <div class={`verdict ${directionTone(latest().prediction)}`}>
        <div class="verdict-metrics">
          <Metric label="Beta call" value={predictionLabel(latest().prediction)} tone={directionTone(latest().prediction)} />
          <Metric
            label="P(next close up)"
            value={share(latest().probability_up)}
          />
          <Metric label="As of bar" value={latest().as_of_bar || "-"} />
        </div>
        <div class="verdict-end">
          <span class="badge">Beta</span>
          <div class="small muted">Next 5-minute close versus this close</div>
        </div>
      </div>

      <Show when={reasonLabel(latest().abstain_reason)}>
        <p class="muted small">{reasonLabel(latest().abstain_reason)}</p>
      </Show>

      <div class="report-columns two-col">
        <Pane title="Patterns on the last bar">
          <Show
            when={latest().patterns?.length}
            fallback={<p class="muted small">No engulfing, pin, or inside-bar pattern on this candle.</p>}
          >
            <ul>
              <For each={latest().patterns}>{(name) => <li>{name.replaceAll("_", " ")}</li>}</For>
            </ul>
          </Show>
        </Pane>
        <Pane title="Recent walk-forward">
          <dl class="kv">
            <dt>Bars scored</dt>
            <dd>{scored().bars_scored ?? "-"}</dd>
            <dt>Calls made</dt>
            <dd>{scored().non_abstain ?? "-"}</dd>
            <dt>Coverage</dt>
            <dd>{share(scored().coverage)}</dd>
            <dt>Accuracy</dt>
            <dd>{share(scored().accuracy)}</dd>
            <dt>Majority baseline</dt>
            <dd>{share(scored().baseline_majority)}</dd>
          </dl>
        </Pane>
      </div>

      <Show when={data().notes?.length}>
        <ul class="muted small">
          <For each={data().notes}>{(note) => <li>{note}</li>}</For>
        </ul>
      </Show>
    </>
  );
}
