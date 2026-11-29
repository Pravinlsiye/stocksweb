import { createSignal, For, Show } from "solid-js";
import { isNum, num, pct } from "../../utils/format.js";

export function Pane(props) {
  return (
    <section class={`report-pane ${props.wide ? "wide" : ""}`}>
      <h3>{props.title}</h3>
      {props.children}
    </section>
  );
}

export function Kv(props) {
  return (
    <dl class="kv">
      <For each={props.rows}>
        {(row) => (
          <>
            <dt>{row[0]}</dt>
            <dd>{row[1]}</dd>
          </>
        )}
      </For>
    </dl>
  );
}

export function Metric(props) {
  return (
    <div class="verdict-metric">
      <div class="muted small">{props.label}</div>
      <div class={`big ${props.tone || ""}`}>{props.value}</div>
    </div>
  );
}

export function PathChart(props) {
  const series = () =>
    (props.series || []).filter((item) => item.points && Object.keys(item.points).length > 1);

  return (
    <Show when={series().length} fallback={<p class="muted small">No intraday path data.</p>}>
      {() => {
        const items = series();
        const width = 640;
        const height = 164;
        const padX = 10;
        const padY = 14;
        const times = [...new Set(items.flatMap((item) => Object.keys(item.points)))].sort();
        const values = items.flatMap((item) => Object.values(item.points)).concat(0);
        const min = Math.min(...values);
        const max = Math.max(...values);
        const span = max - min || 1;
        const x = (time) =>
          padX + (times.indexOf(time) / Math.max(times.length - 1, 1)) * (width - 2 * padX);
        const y = (value) => padY + ((max - value) / span) * (height - 2 * padY);
        const zeroY = y(0);
        const [activeTime, setActiveTime] = createSignal(null);

        function handlePointer(event) {
          const rect = event.currentTarget.getBoundingClientRect();
          const ratio = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
          const index = Math.round(ratio * (times.length - 1));
          setActiveTime(times[index]);
        }

        const clampedLeftPct = () => {
          const current = activeTime();
          if (!current) return 50;
          const raw = (x(current) / width) * 100;
          return Math.max(14, Math.min(86, raw));
        };

        return (
          <div class="chart">
            <svg
              viewBox={`0 0 ${width} ${height}`}
              preserveAspectRatio="none"
              onPointerMove={handlePointer}
              onPointerLeave={() => setActiveTime(null)}
              tabIndex="0"
              role="img"
              aria-label={`Intraday path from ${times[0]} to ${times[times.length - 1]}, range ${pct(min)} to ${pct(max)}`}
              onFocus={() => {
                if (!activeTime()) setActiveTime(times[times.length - 1]);
              }}
              onBlur={() => setActiveTime(null)}
              onKeyDown={(event) => {
                const current = activeTime() || times[0];
                const currentIndex = times.indexOf(current);
                if (event.key === "ArrowLeft") {
                  event.preventDefault();
                  setActiveTime(times[Math.max(0, currentIndex - 1)]);
                }
                if (event.key === "ArrowRight") {
                  event.preventDefault();
                  setActiveTime(times[Math.min(times.length - 1, currentIndex + 1)]);
                }
              }}
            >
              <line
                x1={padX}
                x2={width - padX}
                y1={zeroY}
                y2={zeroY}
                stroke="var(--chart-grid)"
                stroke-dasharray="4 4"
                vector-effect="non-scaling-stroke"
              />
              <For each={[...items].reverse()}>
                {(item) => (
                  <polyline
                    points={Object.entries(item.points)
                      .sort(([a], [b]) => a.localeCompare(b))
                      .map(([time, value]) => `${x(time)},${y(value)}`)
                      .join(" ")}
                    fill="none"
                    stroke={item.color}
                    stroke-width={item.primary ? "2.25" : "1.6"}
                    stroke-dasharray={item.dashed ? "4 3" : undefined}
                    vector-effect="non-scaling-stroke"
                  />
                )}
              </For>
              <Show when={activeTime()}>
                <line
                  class="chart-crosshair"
                  x1={x(activeTime())}
                  x2={x(activeTime())}
                  y1={padY / 2}
                  y2={height - padY / 2}
                  stroke="var(--chart-crosshair)"
                  stroke-width="1"
                  stroke-dasharray="3 3"
                  vector-effect="non-scaling-stroke"
                />
                <For each={items}>
                  {(item) => (
                    <Show when={isNum(item.points[activeTime()])}>
                      <circle
                        cx={x(activeTime())}
                        cy={y(item.points[activeTime()])}
                        r="3.5"
                        fill={item.color}
                      />
                    </Show>
                  )}
                </For>
              </Show>
            </svg>
            <Show when={activeTime()}>
              <div
                class="chart-tooltip"
                style={{ left: `${clampedLeftPct()}%` }}
              >
                <strong>{activeTime()} IST</strong>
                <For each={items}>
                  {(item) => (
                    <span>
                      {item.label}: {isNum(item.points[activeTime()]) ? pct(item.points[activeTime()], 3) : "-"}
                      <Show when={isNum(props.basePrice) && isNum(item.points[activeTime()])}>
                        {` (${num(props.basePrice * (1 + item.points[activeTime()] / 100))})`}
                      </Show>
                    </span>
                  )}
                </For>
              </div>
            </Show>
            <div class="legend">
              <For each={items}>
                {(item) => <span style={{ "--c": item.color }}>{item.label}</span>}
              </For>
              <span class="legend-range">
                {times[0]} to {times[times.length - 1]} ({pct(min)} to {pct(max)})
              </span>
            </div>
          </div>
        );
      }}
    </Show>
  );
}

export function PriceLadder(props) {
  const call = () => props.call || {};
  const points = () => {
    const c = call();
    if (!isNum(c.stop_loss) || !isNum(c.entry_low) || !isNum(c.entry_high)) return [];
    const list = [
      { label: "SL", price: c.stop_loss, kind: "sl" },
      { label: "Entry", price: (c.entry_low + c.entry_high) / 2, kind: "entry" },
    ];
    if (isNum(props.ltp)) {
      list.push({ label: "LTP", price: props.ltp, kind: "ltp" });
    }
    (c.targets || []).forEach((t, idx) => {
      if (isNum(t.price)) list.push({ label: `T${idx + 1}`, price: t.price, kind: "tp" });
    });
    return list.sort((a, b) => a.price - b.price);
  };

  return (
    <Show when={points().length >= 3}>
      {() => {
        const ordered = points();
        const minP = ordered[0].price;
        const maxP = ordered[ordered.length - 1].price;
        const span = maxP - minP || 1;
        return (
          <div class="price-ladder" aria-label="Trade price levels">
            <div class="price-ladder-track">
              <For each={ordered}>
                {(pt) => (
                  <span
                    class={`ladder-dot ${pt.kind}`}
                    style={{ left: `${((pt.price - minP) / span) * 100}%` }}
                    title={`${pt.label}: ${num(pt.price)}`}
                  />
                )}
              </For>
            </div>
            <div class="price-ladder-labels">
              <For each={ordered}>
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

export function Levels(props) {
  const pivots = () => {
    const entries = Object.entries(props.pivots || {})
      .filter(([, value]) => isNum(value))
      .map(([key, value]) => ({
        key,
        value,
        tone: key.startsWith("R") ? "r" : key.startsWith("S") ? "s" : "",
      }));
    if (isNum(props.price)) entries.push({ key: "LTP", value: props.price, tone: "ltp" });
    return entries.sort((a, b) => b.value - a.value);
  };

  return (
    <div class="levels">
      <For each={pivots()}>
        {(level) => (
          <span class={`level ${level.tone}`}>
            <b>{level.key}</b> {num(level.value)}
          </span>
        )}
      </For>
    </div>
  );
}

export function WindowList(props) {
  return (
    <Show when={(props.items || []).length}>
      <div class="window-list">
        <span class="window-label">{props.label}</span>
        <For each={props.items}>
          {(item, index) => (
            <span class={`window-chip ${props.tone}`}>
              <span class="window-rank">#{index() + 1}</span>
              <strong>{item.time}</strong>
              <small>{pct(item.cum_pct, 2)}</small>
            </span>
          )}
        </For>
      </div>
    </Show>
  );
}
