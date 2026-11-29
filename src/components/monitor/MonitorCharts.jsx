import { createSignal, For, Show } from "solid-js";
import { isNum, num } from "../../utils/format.js";

export function MonitorPriceLadder(props) {
  const points = () => {
    const raw = [];
    if (isNum(props.stopLoss)) raw.push({ kind: "sl", label: "SL", price: props.stopLoss });
    if (isNum(props.trigger)) raw.push({ kind: "entry", label: props.triggerLabel || "Trigger", price: props.trigger });
    if (isNum(props.ltp)) raw.push({ kind: "ltp", label: "LTP", price: props.ltp });
    if (isNum(props.t1)) raw.push({ kind: "tp", label: "T1", price: props.t1 });
    if (isNum(props.t2)) raw.push({ kind: "tp", label: "T2", price: props.t2 });
    return raw.sort((a, b) => a.price - b.price);
  };

  return (
    <Show when={points().length >= 3}>
      {() => {
        const items = points();
        const min = items[0].price;
        const max = items[items.length - 1].price;
        const span = max - min || 1;
        const pos = (price) => Math.max(3, Math.min(97, ((price - min) / span) * 100));

        return (
          <div class="price-ladder" aria-label="Entry and target price ladder">
            <div class="price-ladder-track">
              <For each={items}>
                {(pt) => (
                  <span
                    class={`ladder-dot ${pt.kind}`}
                    style={{ left: `${pos(pt.price)}%` }}
                    title={`${pt.label}: ${num(pt.price)}`}
                  />
                )}
              </For>
            </div>
            <div class="price-ladder-labels">
              <For each={items}>
                {(pt) => (
                  <span class={`ladder-tag ${pt.kind}`}>
                    <b>{pt.label}</b> {num(pt.price)}
                  </span>
                )}
              </For>
            </div>
          </div>
        );
      }}
    </Show>
  );
}

export function MonitorTapeChart(props) {
  const tape = () => props.report?.tape || [];

  return (
    <Show when={tape().length > 1} fallback={<p class="muted small">Waiting for intraday bars...</p>}>
      {() => {
        const bars = tape();
        const forecast = props.report?.forecast || {};
        const pos = props.report?.position_advisor;
        const radar = props.report?.entry_radar || {};

        const f5 = forecast.horizon_5m;
        const f10 = forecast.horizon_10m;
        const f15 = forecast.horizon_15m;
        const hasCone = f5 && f10 && f15 && isNum(f15.p25) && isNum(f15.p75);

        const futureSteps = hasCone ? 3 : 0;
        const totalSlots = bars.length + futureSteps;
        const width = 680;
        const height = 196;
        const padX = 12;
        const padY = 16;

        const refLines = [];
        if (pos) {
          if (isNum(pos.entry_price)) refLines.push({ label: `${pos.side} Entry`, price: pos.entry_price, kind: "entry" });
          if (isNum(pos.trailing_sl)) refLines.push({ label: "Trail SL", price: pos.trailing_sl, kind: "sl" });
          if (isNum(pos.next_target)) refLines.push({ label: "Target", price: pos.next_target, kind: "tp" });
        } else {
          if (isNum(radar.trigger_price)) refLines.push({ label: "Trigger", price: radar.trigger_price, kind: "entry" });
          if (isNum(radar.stop_loss)) refLines.push({ label: "SL", price: radar.stop_loss, kind: "sl" });
          if (isNum(radar.scalp_target_1)) refLines.push({ label: "T1", price: radar.scalp_target_1, kind: "tp" });
        }

        const pricePool = [
          ...bars.map((b) => b.close),
          ...bars.map((b) => b.vwap).filter(isNum),
          ...bars.map((b) => b.ema9).filter(isNum),
          ...refLines.map((r) => r.price),
        ];
        if (hasCone) {
          pricePool.push(f5.p25, f5.p75, f10.p25, f10.p75, f15.p25, f15.p75);
        }

        const minP = Math.min(...pricePool);
        const maxP = Math.max(...pricePool);
        const span = maxP - minP || 1;

        const xAt = (idx) => padX + (idx / Math.max(totalSlots - 1, 1)) * (width - 2 * padX);
        const yAt = (val) => padY + ((maxP - val) / span) * (height - 2 * padY);

        const closePath = bars
          .map((b, i) => `${i === 0 ? "M" : "L"}${xAt(i).toFixed(1)},${yAt(b.close).toFixed(1)}`)
          .join(" ");

        const emaPath = bars
          .filter((b) => isNum(b.ema9))
          .map((b, i) => `${i === 0 ? "M" : "L"}${xAt(bars.indexOf(b)).toFixed(1)},${yAt(b.ema9).toFixed(1)}`)
          .join(" ");

        const vwapBars = bars.map((b, idx) => ({ idx, vwap: b.vwap })).filter((item) => isNum(item.vwap));
        const vwapPath = vwapBars
          .map((item, i) => `${i === 0 ? "M" : "L"}${xAt(item.idx).toFixed(1)},${yAt(item.vwap).toFixed(1)}`)
          .join(" ");

        const lastIdx = bars.length - 1;
        const lastClose = bars[lastIdx].close;

        let conePolygon = "";
        let medianForecastPath = "";
        if (hasCone) {
          const cPts = [
            [xAt(lastIdx), yAt(lastClose)],
            [xAt(lastIdx + 1), yAt(f5.p75)],
            [xAt(lastIdx + 2), yAt(f10.p75)],
            [xAt(lastIdx + 3), yAt(f15.p75)],
            [xAt(lastIdx + 3), yAt(f15.p25)],
            [xAt(lastIdx + 2), yAt(f10.p25)],
            [xAt(lastIdx + 1), yAt(f5.p25)],
          ];
          conePolygon = cPts.map(([px, py]) => `${px.toFixed(1)},${py.toFixed(1)}`).join(" ");
          medianForecastPath = [
            `M${xAt(lastIdx).toFixed(1)},${yAt(lastClose).toFixed(1)}`,
            `L${xAt(lastIdx + 1).toFixed(1)},${yAt(f5.median).toFixed(1)}`,
            `L${xAt(lastIdx + 2).toFixed(1)},${yAt(f10.median).toFixed(1)}`,
            `L${xAt(lastIdx + 3).toFixed(1)},${yAt(f15.median).toFixed(1)}`,
          ].join(" ");
        }

        const [hoverIdx, setHoverIdx] = createSignal(null);

        function handlePointer(event) {
          const rect = event.currentTarget.getBoundingClientRect();
          const ratio = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
          const idx = Math.min(bars.length - 1, Math.round(ratio * (totalSlots - 1)));
          setHoverIdx(idx);
        }

        const clampedLeftPct = () => {
          const idx = hoverIdx();
          if (idx === null) return 50;
          const raw = (xAt(idx) / width) * 100;
          return Math.max(14, Math.min(86, raw));
        };

        return (
          <div class="chart monitor-chart">
            <svg
              viewBox={`0 0 ${width} ${height}`}
              preserveAspectRatio="none"
              tabIndex="0"
              role="img"
              aria-label={`Live ${props.report.granularity} price tape from ${bars[0].time} to ${bars[lastIdx].time} with 15 minute forecast cone`}
              onPointerMove={handlePointer}
              onPointerLeave={() => setHoverIdx(null)}
              onFocus={() => {
                if (hoverIdx() === null) setHoverIdx(lastIdx);
              }}
              onBlur={() => setHoverIdx(null)}
              onKeyDown={(event) => {
                const cur = hoverIdx() ?? lastIdx;
                if (event.key === "ArrowLeft") {
                  event.preventDefault();
                  setHoverIdx(Math.max(0, cur - 1));
                } else if (event.key === "ArrowRight") {
                  event.preventDefault();
                  setHoverIdx(Math.min(lastIdx, cur + 1));
                }
              }}
            >
              <For each={refLines}>
                {(ref) => (
                  <line
                    x1={padX}
                    x2={width - padX}
                    y1={yAt(ref.price)}
                    y2={yAt(ref.price)}
                    class={`monitor-ref-line ${ref.kind}`}
                  />
                )}
              </For>

              <Show when={hasCone}>
                <line
                  x1={xAt(lastIdx)}
                  x2={xAt(lastIdx)}
                  y1={padY}
                  y2={height - padY}
                  class="zero-line"
                />
                <polygon points={conePolygon} class="forecast-cone" />
                <path d={medianForecastPath} class="forecast-median-line" />
              </Show>

              <Show when={vwapPath}>
                <path d={vwapPath} class="monitor-vwap-line" />
              </Show>
              <Show when={emaPath}>
                <path d={emaPath} class="monitor-ema-line" />
              </Show>
              <path d={closePath} class="monitor-close-line" />

              <circle
                cx={xAt(lastIdx)}
                cy={yAt(lastClose)}
                r="3.8"
                class="chart-dot live"
              />

              <Show when={hoverIdx() !== null && bars[hoverIdx()]}>
                {(bar) => (
                  <>
                    <line
                      x1={xAt(hoverIdx())}
                      x2={xAt(hoverIdx())}
                      y1={padY}
                      y2={height - padY}
                      class="chart-crosshair"
                    />
                    <circle
                      cx={xAt(hoverIdx())}
                      cy={yAt(bar().close)}
                      r="3.5"
                      class="chart-dot primary"
                    />
                  </>
                )}
              </Show>
            </svg>

            <Show when={hoverIdx() !== null && bars[hoverIdx()]}>
              {(bar) => (
                <div class="chart-tooltip" style={{ left: `${clampedLeftPct()}%` }}>
                  <strong>{bar().time}</strong>
                  <span>Close: {num(bar().close)}</span>
                  <Show when={isNum(bar().vwap)}>
                    <span>VWAP: {num(bar().vwap)}</span>
                  </Show>
                  <span>Vol: {num(bar().volume, 0)}</span>
                </div>
              )}
            </Show>

            <div class="chart-legend monitor-legend">
              <span><i class="swatch live" /> Price ({props.report.granularity})</span>
              <Show when={vwapBars.length > 0}>
                <span><i class="swatch primary" /> Session VWAP</span>
              </Show>
              <span><i class="swatch secondary" /> EMA 9</span>
              <Show when={hasCone}>
                <span><i class="swatch cone" /> +5m / +10m / +15m 25-75% Cone</span>
              </Show>
              <span class="chart-axis">
                {bars[0].time} to {bars[lastIdx].time} (+15m horizon)
              </span>
            </div>
          </div>
        );
      }}
    </Show>
  );
}
