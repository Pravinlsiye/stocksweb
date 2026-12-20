import { For, Show } from "solid-js";
import { directionTone, isNum, pct } from "../../utils/format.js";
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

function mixSummary(stats) {
  if (!stats) return "";
  return `Bull ${share(stats.bull_share)}, Hold ${share(stats.hold_share)}, Fall ${share(stats.fall_share)}`;
}

function typicalMoves(stats) {
  const parts = [];
  if (isNum(stats?.bull_median_pct)) parts.push(`typical bull ${pct(stats.bull_median_pct * 100, 1)}`);
  if (isNum(stats?.fall_median_pct)) parts.push(`typical fall ${pct(stats.fall_median_pct * 100, 1)}`);
  return parts.join(", ");
}

function hasShare(stats) {
  return Boolean(stats) && [stats.bull_share, stats.hold_share, stats.fall_share].some(isNum);
}

function OutcomeMix(props) {
  const stats = () => props.stats || {};
  const moves = () => typicalMoves(stats());
  return (
    <>
      <dl class="kv">
        <dt>Bull</dt>
        <dd>{share(stats().bull_share)}</dd>
        <dt>Hold</dt>
        <dd>{share(stats().hold_share)}</dd>
        <dt>Fall</dt>
        <dd>{share(stats().fall_share)}</dd>
      </dl>
      <Show when={moves()}>
        <p class="muted small">{moves()}</p>
      </Show>
    </>
  );
}

function ShareChart(props) {
  const items = () => [
    { name: "Bull", value: props.stats?.bull_share, cls: "nextbar-bar-bull" },
    { name: "Hold", value: props.stats?.hold_share, cls: "nextbar-bar-hold" },
    { name: "Fall", value: props.stats?.fall_share, cls: "nextbar-bar-fall" },
  ];
  const summary = () => mixSummary(props.stats);
  const width = 320;
  const plotBottom = 102;
  const plotTop = 16;
  const barWidth = 56;
  return (
    <div class="nextbar-share">
      <svg viewBox={`0 0 ${width} 128`} role="img" aria-label={summary()}>
        <title>{summary()}</title>
        <line class="nextbar-zero" x1="16" x2={width - 16} y1={plotBottom} y2={plotBottom} vector-effect="non-scaling-stroke" />
        <For each={items()}>
          {(item, index) => {
            const ratio = isNum(item.value) ? Math.max(0, Math.min(1, item.value)) : 0;
            const height = ratio * (plotBottom - plotTop);
            const x = 40 + index() * 92;
            return (
              <g>
                <rect class={item.cls} x={x} y={plotBottom - height} width={barWidth} height={height} rx="2" />
                <text x={x + barWidth / 2} y="120" text-anchor="middle">{item.name}</text>
              </g>
            );
          }}
        </For>
      </svg>
      <p class="sr-only">{summary()}</p>
    </div>
  );
}

function MoveChart(props) {
  const summary = () => props.summary || "Recent next-bar moves";
  const geometry = () => {
    const moves = (props.moves || []).filter((move) =>
      move && (move.outcome === "bull" || move.outcome === "hold" || move.outcome === "fall")
    );
    const width = 640;
    const height = 160;
    const padX = 8;
    const padY = 14;
    const mid = height / 2;
    const magnitudes = moves.map((move) => (isNum(move.change_pct) ? Math.abs(move.change_pct) : 0));
    const maxAbs = Math.max(0.000001, ...magnitudes);
    const slot = (width - padX * 2) / Math.max(moves.length, 1);
    const barWidth = Math.max(1, slot - 1);
    const columns = moves.map((move, index) => {
      const value = isNum(move.change_pct) ? move.change_pct : 0;
      const x = padX + index * slot + (slot - barWidth) / 2;
      if (move.outcome === "hold") {
        return { x, y: mid - 1.5, width: barWidth, height: 3, cls: "nextbar-tick-hold" };
      }
      const extent = Math.max(1, (Math.abs(value) / maxAbs) * (mid - padY));
      if (move.outcome === "fall") {
        return { x, y: mid, width: barWidth, height: extent, cls: "nextbar-bar-fall" };
      }
      return { x, y: mid - extent, width: barWidth, height: extent, cls: "nextbar-bar-bull" };
    });
    return { width, height, mid, padX, columns };
  };

  return (
    <Show when={geometry().columns.length}>
      <div class="nextbar-moves">
        <svg
          viewBox={`0 0 ${geometry().width} ${geometry().height}`}
          role="img"
          aria-label={summary()}
        >
          <title>{summary()}</title>
          <line
            class="nextbar-zero"
            x1={geometry().padX}
            x2={geometry().width - geometry().padX}
            y1={geometry().mid}
            y2={geometry().mid}
            vector-effect="non-scaling-stroke"
          />
          <For each={geometry().columns}>
            {(column) => (
              <rect
                class={column.cls}
                x={column.x}
                y={column.y}
                width={column.width}
                height={column.height}
              />
            )}
          </For>
        </svg>
        <p class="sr-only">{summary()}</p>
      </div>
    </Show>
  );
}

export default function NextBarReport(props) {
  const data = () => props.data || {};
  const latest = () => data().latest || {};
  const scored = () => data().walk_forward || {};
  const bucket = () => latest().bucket;
  const outcomes = () => scored().outcomes;
  const chartStats = () => {
    const current = bucket();
    if (isNum(current?.count) && current.count > 0 && hasShare(current)) return current;
    if (isNum(current?.count) && current.count === 0 && hasShare(outcomes())) return outcomes();
    return null;
  };
  const chartUsesRecent = () => isNum(bucket()?.count) && bucket().count === 0 && chartStats() === outcomes();
  const showMix = () => Boolean(bucket()) || Boolean(outcomes());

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

      <Show when={reasonLabel(latest().abstain_reason) || isNum(bucket()?.count)}>
        <p class="muted small">
          <Show when={reasonLabel(latest().abstain_reason)}>
            {reasonLabel(latest().abstain_reason)}
          </Show>
          <Show when={isNum(bucket()?.count)}>
            {`${reasonLabel(latest().abstain_reason) ? " " : ""}Pattern bucket: ${bucket().count} scored ${bucket().count === 1 ? "bar" : "bars"}.`}
          </Show>
        </p>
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

      <Show when={showMix()}>
        <div class={`report-columns ${bucket() && outcomes() ? "two-col" : "one-col"}`}>
          <Show when={bucket()}>
            <Pane title="This pattern">
              <OutcomeMix stats={bucket()} />
              <Show when={chartUsesRecent()}>
                <p class="muted small">No scored bars in this pattern yet. The chart uses the recent window.</p>
              </Show>
              <Show when={chartStats()}>
                <ShareChart stats={chartStats()} />
              </Show>
            </Pane>
          </Show>
          <Show when={outcomes()}>
            <Pane title="Recent bars">
              <OutcomeMix stats={outcomes()} />
              <Show when={data().recent_moves?.length}>
                <MoveChart moves={data().recent_moves} summary={mixSummary(outcomes())} />
              </Show>
            </Pane>
          </Show>
        </div>
      </Show>

      <Show when={data().notes?.length}>
        <ul class="muted small">
          <For each={data().notes}>{(note) => <li>{note}</li>}</For>
        </ul>
      </Show>
    </>
  );
}
