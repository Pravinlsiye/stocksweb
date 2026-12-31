import { createMemo, createSignal, For, Show } from "solid-js";
import { isNum, num } from "../../utils/format.js";

const width = 680;
const height = 196;
const pad = 14;

function tapeGeometry(report) {
  const bars = (report.tape || []).filter((bar) => isNum(bar.close));
  if (bars.length < 2) return null;
  const pos = report.position_advisor;
  const radar = report.entry_radar || {};
  const lines = (pos ? [
    ["Entry", pos.entry_price, "entry"],
    ["Trailing SL", pos.trailing_sl, "sl"],
    ["Next target", pos.next_target, "tp"],
  ] : [
    ["Trigger", radar.trigger_price, "entry"],
    ["SL", radar.stop_loss, "sl"],
    ["T1", radar.scalp_target_1, "tp"],
  ]).filter(([, value]) => isNum(value) && value > 0);
  const horizons = [5, 10, 15].map((min) => report.forecast?.[`horizon_${min}m`]);
  const cone = horizons.every((h) => isNum(h?.p25) && isNum(h.median) && isNum(h.p75));
  const prices = [
    ...bars.flatMap((bar) => [bar.close, bar.ema9, bar.vwap]).filter(isNum),
    ...lines.map(([, price]) => price),
    ...(cone ? horizons.flatMap((h) => [h.p25, h.median, h.p75]) : []),
  ];
  const min = Math.min(...prices);
  const range = Math.max(...prices) - min;
  const last = bars.length - 1;
  const slots = last + (cone ? 3 : 0);
  const x = (index) => pad + (index / slots) * (width - 2 * pad);
  const y = (price) => range ? height - pad - (price - min) / range * (height - 2 * pad) : height / 2;
  const point = (index, price) => `${x(index).toFixed(1)},${y(price).toFixed(1)}`;
  const series = (key) => bars.map((bar, i) => isNum(bar[key]) ? point(i, bar[key]) : "").filter(Boolean).join(" ");
  const end = point(last, bars[last].close);
  const forecast = (key) => horizons.map((h, i) => point(last + 1 + i, h[key]));
  return {
    bars, last, slots, lines, x, y,
    close: series("close"),
    vwap: series("vwap"),
    ema: series("ema9"),
    cone: cone ? [end, ...forecast("p75"), ...forecast("p25").reverse()].join(" ") : "",
    median: cone ? [end, ...forecast("median")].join(" ") : "",
  };
}

export function MonitorTapeChart(props) {
  const chart = createMemo(() => tapeGeometry(props.report));
  const [hover, setHover] = createSignal(null);
  const index = () => Math.min(hover(), chart().last);
  const bar = () => hover() === null ? null : chart().bars[index()];

  function move(event) {
    const rect = event.currentTarget.getBoundingClientRect();
    const ratio = ((event.clientX - rect.left) / rect.width * width - pad) / (width - pad * 2);
    setHover(Math.max(0, Math.min(chart().last, Math.round(ratio * chart().slots))));
  }

  function navigate(event) {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    setHover(Math.max(0, Math.min(chart().last, index() + (event.key === "ArrowRight" ? 1 : -1))));
  }

  return (
    <Show when={chart()} fallback={<p class="muted">Waiting for intraday bars...</p>}>
      {(c) => (
        <div class="chart monitor-chart">
          <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" tabIndex="0" role="img"
            aria-label={`Live ${props.report.granularity} price tape from ${c().bars[0].time} to ${c().bars[c().last].time}${c().cone ? " with 15 minute forecast cone" : ""}`}
            onPointerMove={move}
            onPointerLeave={(event) => { if (!event.currentTarget.matches(":focus")) setHover(null); }}
            onFocus={() => setHover(c().last)} onBlur={() => setHover(null)} onKeyDown={navigate}>
            <For each={c().lines}>
              {([, price, kind]) => (
                <line x1={pad} x2={width - pad} y1={c().y(price)} y2={c().y(price)} class={`monitor-ref-line ${kind}`} />
              )}
            </For>
            <Show when={c().cone}>
              <polygon points={c().cone} class="forecast-cone" />
              <polyline points={c().median} class="forecast-median-line" />
            </Show>
            <polyline points={c().vwap} class="monitor-vwap-line" />
            <polyline points={c().ema} class="monitor-ema-line" />
            <polyline points={c().close} class="monitor-close-line" />
            <circle cx={c().x(c().last)} cy={c().y(c().bars[c().last].close)} r="3.8" fill="var(--ink)" />
            <Show when={bar()}>
              <line x1={c().x(index())} x2={c().x(index())} y1={pad} y2={height - pad} stroke="var(--chart-crosshair)" />
              <circle cx={c().x(index())} cy={c().y(bar().close)} r="4" fill="var(--chart-primary)" />
            </Show>
          </svg>
          <Show when={bar()}>
            <div class="chart-tooltip" style={{ left: `clamp(76px, ${c().x(index()) / width * 100}%, 100% - 76px)` }}>
              <strong>{bar().time} IST</strong>
              <span>Close: {num(bar().close)}</span>
              <Show when={isNum(bar().vwap)}><span>VWAP: {num(bar().vwap)}</span></Show>
              <span>Vol: {num(bar().volume, 0)}</span>
            </div>
          </Show>
          <div class="legend monitor-legend">
            <span style={{ "--c": "var(--ink)" }}>Price ({props.report.granularity})</span>
            <Show when={c().vwap}><span style={{ "--c": "var(--chart-primary)" }}>Session VWAP</span></Show>
            <Show when={c().ema}><span style={{ "--c": "var(--chart-secondary)" }}>EMA 9</span></Show>
            <For each={c().lines}>
              {([name, , kind]) => <span class={kind}>{name}</span>}
            </For>
            <Show when={c().cone}><span class="cone">15m forecast · 25th to 75th percentile</span></Show>
            <span class="legend-range">{c().bars[0].time} to {c().bars[c().last].time} IST</span>
          </div>
        </div>
      )}
    </Show>
  );
}
