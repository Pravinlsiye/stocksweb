import { createSignal, For, Show } from "solid-js";
import {
  directionTone,
  isNum,
  num,
  pct,
  rupees,
  tone,
  warningTone,
} from "../utils/format";

function Pane(props) {
  return (
    <section class={`report-pane ${props.wide ? "wide" : ""}`}>
      <h3>{props.title}</h3>
      {props.children}
    </section>
  );
}

function Kv(props) {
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

function Metric(props) {
  return (
    <div class="verdict-metric">
      <div class="muted small">{props.label}</div>
      <div class={`big ${props.tone || ""}`}>{props.value}</div>
    </div>
  );
}

function PathChart(props) {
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

function PriceLadder(props) {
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

function Levels(props) {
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

function WindowList(props) {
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

function IntradayReport(props) {
  const d = props.data;
  const call = d.call || {};
  const score = d.score || { bull: 0, bear: 0, bull_count: 0, bear_count: 0 };
  const total = score.bull + score.bear || 1;
  const q = d.quote || {};
  const ind = d.indicators || {};
  const pat = d.pattern || {};

  const intradaySeries = () => {
    const out = [];
    if (pat.today_path && Object.keys(pat.today_path).length > 1) {
      out.push({
        label: "Session live",
        points: pat.today_path,
        color: "var(--chart-live)",
        primary: true,
      });
    }
    if (pat.path && Object.keys(pat.path).length > 1) {
      out.push({
        label: `${pat.pattern_dow || "Weekday"} avg`,
        points: pat.path,
        color: "var(--chart-secondary)",
        dashed: true,
      });
    }
    return out;
  };

  return (
    <>
      <div class={`verdict ${directionTone(d.bias)}`}>
        <div class="verdict-metrics">
          <Metric label="Bias" value={d.bias || "-"} tone={directionTone(d.bias)} />
          <Metric label="Call" value={call.direction || "-"} />
          <Metric label="Setup" value={d.setup_quality || call.setup_quality || "-"} />
          <Metric label="Risk" value={d.risk_level || call.risk_level || "-"} />
        </div>
        <div class="verdict-end">
          <div class="verdict-date">{d.session_date || ""}</div>
          <div class="big">{num(q.ltp)}</div>
          <span class={q.chg_pct > 0 ? "up" : q.chg_pct < 0 ? "down" : ""}>
            {pct(q.chg_pct)}
          </span>
        </div>
      </div>

      <div class="decision-strip">
        <div>
          <span>Market</span>
          <strong>{d.market_status || "-"}</strong>
        </div>
        <div>
          <span>Feed</span>
          <strong class={d.data_freshness === "LIVE" ? "up" : d.data_freshness === "STALE" ? "down" : ""}>
            {d.data_freshness || "-"}
          </strong>
        </div>
        <div>
          <span>Volume</span>
          <strong class={q.volume_state === "STRONG" ? "up" : q.volume_state === "WEAK" ? "down" : ""}>
            {q.volume_state || "-"}
          </strong>
        </div>
        <div>
          <span>Conviction</span>
          <strong>{d.confidence_pct != null ? `${d.confidence_pct}%` : "-"}</strong>
        </div>
      </div>

      <Show when={(d.warning_flags || []).length}>
        <div class="warning-flags">
          <For each={d.warning_flags}>
            {(flag) => (
              <span class={`warning-chip ${warningTone(flag)}`}>
                {flag.replaceAll("_", " ")}
              </span>
            )}
          </For>
        </div>
      </Show>

      <div class="report-columns two-col">
        <Pane title="Execution plan">
          <Show
            when={isNum(call.entry_low)}
            fallback={
              <div class="no-trade-block">
                <p class="no-trade">Stand aside (no trade)</p>
                <p class="muted small">
                  Directional score advantage is below the 20% threshold. Wait for a confirmed breakout above VWAP or pivot structure.
                </p>
              </div>
            }
          >
            <PriceLadder call={call} ltp={q.ltp} />
            <Kv
              rows={[
                ["Entry zone", `${num(call.entry_low)} to ${num(call.entry_high)}`],
                ["Stop loss", `${num(call.stop_loss)} (risk ${num(call.risk_pts)} pts / ${isNum(d.risk_pct) ? `${d.risk_pct}%` : "-"})`],
                [
                  "Distance from LTP",
                  call.entry_distance_pts != null
                    ? `${num(call.entry_distance_pts)} pts (${isNum(call.entry_distance_pct) ? `${call.entry_distance_pct}%` : "-"})`
                    : "-",
                ],
                [
                  "Stop buffer",
                  call.stop_distance_pts != null
                    ? `${num(call.stop_distance_pts)} pts (${isNum(call.stop_distance_pct) ? `${call.stop_distance_pct}%` : "-"})`
                    : "-",
                ],
              ]}
            />
            <table>
              <thead>
                <tr>
                  <th>Target</th>
                  <th>Price</th>
                  <th>Move</th>
                  <th>R:R</th>
                  <th>P&amp;L /100</th>
                </tr>
              </thead>
              <tbody>
                <For each={call.targets || []}>
                  {(target, index) => (
                    <tr>
                      <td>T{index() + 1}</td>
                      <td>{num(target.price)}</td>
                      <td>+{num(target.pts)}</td>
                      <td>{isNum(target.rr) ? `1:${target.rr.toFixed(2)}` : "-"}</td>
                      <td class={target.pnl_per_100 >= 0 ? "up" : "down"}>
                        {rupees(target.pnl_per_100)}
                      </td>
                    </tr>
                  )}
                </For>
              </tbody>
            </table>
            <p class="footnote">Stop-loss impact: {rupees(call.sl_pnl_per_100)} per 100 shares</p>
          </Show>
        </Pane>

        <Pane title="Weighted signal breakdown">
          <div class="scorebar" role="img" aria-label={`Bull ${score.bull} vs Bear ${score.bear}`}>
            <div class="bull" style={{ width: `${(score.bull / total) * 100}%` }} />
            <div class="bear" style={{ width: `${(score.bear / total) * 100}%` }} />
          </div>
          <div class="score-text">
            Bull {score.bull} pts ({score.bull_count}) vs Bear {score.bear} pts ({score.bear_count})
          </div>
          <ul class="signals">
            <For each={d.signals || []}>
              {(signal) => (
                <li class={signal.side}>
                  <span>
                    {signal.label}
                    {signal.volume ? ` [vol ${signal.volume}]` : ""}
                  </span>
                  <span class="muted">w {signal.weight}</span>
                </li>
              )}
            </For>
          </ul>
        </Pane>
      </div>

      <div class="report-columns three-col">
        <Pane title="Session quote">
          <Kv
            rows={[
              ["Open / High / Low", `${num(q.open)} / ${num(q.high)} / ${num(q.low)}`],
              [
                "VWAP",
                isNum(q.vwap)
                  ? `${num(q.vwap)} (${q.above_vwap ? "above" : "below"})`
                  : "n/a (index)",
              ],
              ["ATR (14, 5m)", num(q.atr)],
              ["Session volume", q.volume > 0 ? q.volume.toLocaleString("en-IN") : "n/a (index)"],
              [
                "Completed bar vs 20-avg",
                q.volume_state === "N/A"
                  ? "n/a"
                  : `${num(q.last_bar_volume, 0)} vs ${num(q.avg_bar_volume, 0)} (${q.volume_state})`,
              ],
            ]}
          />
        </Pane>

        <Pane title="Technicals">
          <Kv
            rows={[
              ["EMA 9 / 21 / 50", `${num(ind.ema9)} / ${num(ind.ema21)} / ${num(ind.ema50)}`],
              ["EMA 200 (daily)", num(ind.ema200_daily)],
              ["RSI (14)", num(ind.rsi14, 1)],
              ["MACD / Signal", `${num(ind.macd, 3)} / ${num(ind.macd_signal, 3)}`],
              ["MACD histogram", isNum(ind.macd_hist) ? `${ind.macd_hist > 0 ? "+" : ""}${ind.macd_hist.toFixed(3)}` : "-"],
              [
                "Bollinger (20, 2)",
                ind.bb ? `${num(ind.bb.lower)} to ${num(ind.bb.upper)} (${ind.bb.position_pct}%)` : "-",
              ],
              ["Supertrend (7, 3)", ind.supertrend || "-"],
            ]}
          />
        </Pane>

        <Pane title="Pivots & round magnets">
          <Levels pivots={d.pivots} price={q.ltp} />
          <Show when={(d.magnets || []).length}>
            <p class="footnote">
              Magnets:{" "}
              {(d.magnets || [])
                .map((item) => `${num(item.level, 0)} (${item.distance > 0 ? "+" : ""}${num(item.distance)})`)
                .join(", ")}
            </p>
          </Show>
        </Pane>
      </div>

      <Show when={intradaySeries().length}>
        <div class="report-columns one-col">
          <Pane title={`Session trajectory vs ${pat.pattern_dow || "weekday"} historical path`} wide>
            <PathChart series={intradaySeries()} basePrice={q.open} />
          </Pane>
        </div>
      </Show>

      <div class="report-columns two-col">
        <Pane title={`${pat.day || "Weekday"} timing windows`}>
          <div class="pattern-summary">
            <div class="pattern-summary-head">
              <span class={`pattern-badge ${directionTone(pat.current_bias)}`}>
                Slot {pat.current_slot || "-"} bias: {pat.current_bias || "FLAT"}
              </span>
              <span class="pattern-session-count">
                {pat.historical_sessions || 0} sessions
              </span>
            </div>
            <div class="pattern-metrics">
              <div>
                <span>Avg at {pat.current_slot || "slot"}</span>
                <strong class={tone(pat.cum_at_slot)}>{pct(pat.cum_at_slot, 3)}</strong>
              </div>
              <div>
                <span>Avg trough</span>
                <strong>{pat.path_low ? `${pat.path_low.time} (${pct(pat.path_low.cum_pct, 2)})` : "-"}</strong>
              </div>
              <div>
                <span>Avg peak</span>
                <strong>{pat.path_high ? `${pat.path_high.time} (${pct(pat.path_high.cum_pct, 2)})` : "-"}</strong>
              </div>
              <div>
                <span>Zones</span>
                <strong>{pat.buy_zone_count ?? 0} buy / {pat.sell_zone_count ?? 0} sell</strong>
              </div>
            </div>
            <Show when={pat.next_buy || pat.next_sell}>
              <div class="pattern-next">
                <div class="pattern-next-item buy">
                  <span>Next dip</span>
                  <strong>{pat.next_buy ? pat.next_buy.time : "Passed"}</strong>
                  <small>
                    {pat.next_buy
                      ? `${pct(pat.next_buy.cum_pct, 3)}${pat.next_buy.minutes_from_now != null ? ` in ${pat.next_buy.minutes_from_now}m` : ""}`
                      : "No remaining buy window today"}
                  </small>
                </div>
                <div class="pattern-next-item sell">
                  <span>Next peak</span>
                  <strong>{pat.next_sell ? pat.next_sell.time : "Passed"}</strong>
                  <small>
                    {pat.next_sell
                      ? `${pct(pat.next_sell.cum_pct, 3)}${pat.next_sell.minutes_from_now != null ? ` in ${pat.next_sell.minutes_from_now}m` : ""}`
                      : "No remaining sell window today"}
                  </small>
                </div>
              </div>
            </Show>
          </div>
          <WindowList label="Buy dips" items={pat.buy_windows || []} tone="buy" />
          <WindowList label="Sell peaks" items={pat.sell_windows || []} tone="sell" />
        </Pane>

        <Pane title="Last 8 five-minute candles">
          <table>
            <thead>
              <tr>
                <th>Time</th>
                <th>Open</th>
                <th>High</th>
                <th>Low</th>
                <th>Close</th>
                <th>Vol</th>
              </tr>
            </thead>
            <tbody>
              <For each={d.candles || []}>
                {(candle) => (
                  <tr>
                    <td>{candle.time}</td>
                    <td>{num(candle.open)}</td>
                    <td>{num(candle.high)}</td>
                    <td>{num(candle.low)}</td>
                    <td class={candle.close >= candle.open ? "up" : "down"}>
                      {num(candle.close)}
                    </td>
                    <td>{candle.volume > 0 ? candle.volume.toLocaleString("en-IN") : "-"}</td>
                  </tr>
                )}
              </For>
            </tbody>
          </table>
        </Pane>
      </div>
    </>
  );
}

function PatternReport(props) {
  const d = props.data;
  const chartSeries = () => {
    const list = [
      { label: "Recent 3M", points: d.path?.recent_3m, color: "var(--chart-primary)", primary: true },
      { label: "All-time", points: d.path?.all_time, color: "var(--chart-secondary)", dashed: true },
    ];
    if (d.today?.path && Object.keys(d.today.path).length > 1) {
      list.unshift({
        label: `Today (${d.today.slot})`,
        points: d.today.path,
        color: "var(--chart-live)",
        primary: true,
      });
    }
    return list;
  };

  return (
    <>
      <Show when={d.today}>
        <div class={`verdict ${directionTone(d.today?.verdict)}`}>
          <div class="verdict-metrics">
            <Metric label={`Today at ${d.today?.slot}`} value={pct(d.today?.chg_pct)} tone={tone(d.today?.chg_pct)} />
            <Show when={isNum(d.today?.pattern_pct)}>
              <Metric label="3M typical" value={pct(d.today.pattern_pct)} />
            </Show>
            <Show when={isNum(d.today?.delta_pct)}>
              <Metric label="Delta vs pattern" value={pct(d.today.delta_pct)} tone={tone(d.today.delta_pct)} />
            </Show>
            <Show when={d.today?.verdict}>
              <Metric label="Session pace" value={d.today.verdict} tone={directionTone(d.today.verdict)} />
            </Show>
          </div>
          <div class="verdict-end">
            <div class="verdict-date">{d.today?.date || ""}</div>
            <div class="small muted">
              Open {num(d.today?.open)} to {num(d.today?.close)}
            </div>
          </div>
        </div>
      </Show>

      <div class="decision-strip">
        <div>
          <span>Sessions</span>
          <strong>{d.historical_sessions || d.stats?.all_time?.n || "-"}</strong>
        </div>
        <div>
          <span>Avg trough</span>
          <strong>{d.path_low ? `${d.path_low.time} (${pct(d.path_low.cum_pct, 2)})` : "-"}</strong>
        </div>
        <div>
          <span>Avg peak</span>
          <strong>{d.path_high ? `${d.path_high.time} (${pct(d.path_high.cum_pct, 2)})` : "-"}</strong>
        </div>
        <div>
          <span>Timing zones</span>
          <strong>{d.buy_zone_count ?? 0} buy / {d.sell_zone_count ?? 0} sell</strong>
        </div>
      </div>

      <div class="report-columns two-col">
        <Pane title={`${d.day} historical win rate`}>
          <table>
            <thead>
              <tr>
                <th>Sample</th>
                <th>N</th>
                <th>Win rate</th>
                <th>Avg</th>
                <th>Best</th>
                <th>Worst</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Recent 3M</td>
                <td>{d.stats?.recent_3m?.n ?? "-"}</td>
                <td>{isNum(d.stats?.recent_3m?.win_pct) ? `${d.stats.recent_3m.win_pct}%` : "-"}</td>
                <td class={tone(d.stats?.recent_3m?.avg_pct)}>{pct(d.stats?.recent_3m?.avg_pct, 3)}</td>
                <td class="up">{pct(d.stats?.recent_3m?.best_pct)}</td>
                <td class="down">{pct(d.stats?.recent_3m?.worst_pct)}</td>
              </tr>
              <tr>
                <td>All-time</td>
                <td>{d.stats?.all_time?.n ?? "-"}</td>
                <td>{isNum(d.stats?.all_time?.win_pct) ? `${d.stats.all_time.win_pct}%` : "-"}</td>
                <td class={tone(d.stats?.all_time?.avg_pct)}>{pct(d.stats?.all_time?.avg_pct, 3)}</td>
                <td class="up">{pct(d.stats?.all_time?.best_pct)}</td>
                <td class="down">{pct(d.stats?.all_time?.worst_pct)}</td>
              </tr>
            </tbody>
          </table>
          <WindowList label="Buy dips" items={d.buy_windows || []} tone="buy" />
          <WindowList label="Sell peaks" items={d.sell_windows || []} tone="sell" />
        </Pane>

        <Pane title="Average cumulative intraday curve">
          <PathChart series={chartSeries()} basePrice={d.today?.open} />
        </Pane>
      </div>
    </>
  );
}

function PredictReport(props) {
  const d = props.data;
  const outlook = d.outlook;
  const prev = d.prev_session || {};
  const cat = d.category || {};

  return (
    <>
      <Show
        when={outlook}
        fallback={
          <div class="verdict">
            <Metric label={`${d.target_day} ${d.target_date || ""}`} value="Insufficient matching history" />
          </div>
        }
      >
        <div class={`verdict ${directionTone(outlook.direction)}`}>
          <div class="verdict-metrics">
            <Metric label={`${d.target_day} outlook`} value={outlook.direction} tone={directionTone(outlook.direction)} />
            <Metric label="Confidence" value={outlook.confidence} />
            <Metric label="Up rate" value={`${outlook.up_rate_pct}%`} />
            <Metric label="Z-score" value={`${outlook.z > 0 ? "+" : ""}${outlook.z}`} />
          </div>
          <div class="verdict-end">
            <div class="verdict-date">Target: {d.target_date || d.target_day}</div>
            <div class="muted small">
              {outlook.basis === "recent_3m" ? "Recent 3M" : "All-time"} (N={outlook.n})
            </div>
            <div class="muted small">
              Avg move {pct(outlook.avg_chg_pct, 3)}, gap {pct(outlook.avg_gap_pct, 3)}
            </div>
          </div>
        </div>
      </Show>

      <Show when={(d.notes || []).length}>
        <ul class="notes">
          <For each={d.notes}>{(note) => <li>{note}</li>}</For>
        </ul>
      </Show>

      <div class="report-columns two-col">
        <Pane title={`Lead-in session (${prev.actual_day || prev.day || "Prev"} ${prev.date || ""})`}>
          <Kv
            rows={[
              ["Open / Close", `${num(prev.open)} / ${num(prev.close)}`],
              ["High / Low", `${num(prev.high)} / ${num(prev.low)}`],
              ["Session move", pct(prev.chg_pct)],
              ["Range", `${num(prev.range_pts)} pts`],
              ["Regime bucket", cat.label || "-"],
            ]}
          />
          <Show when={cat.all_time || cat.recent_3m}>
            <table>
              <thead>
                <tr>
                  <th>Regime sample</th>
                  <th>N</th>
                  <th>Avg gap</th>
                  <th>Up rate</th>
                  <th>Avg move</th>
                </tr>
              </thead>
              <tbody>
                <Show when={cat.recent_3m}>
                  <tr>
                    <td>Recent 3M</td>
                    <td>{cat.recent_3m.n}</td>
                    <td class={tone(cat.recent_3m.avg_gap_pct)}>{pct(cat.recent_3m.avg_gap_pct, 2)}</td>
                    <td>{cat.recent_3m.up_rate_pct}%</td>
                    <td class={tone(cat.recent_3m.avg_chg_pct)}>{pct(cat.recent_3m.avg_chg_pct, 2)}</td>
                  </tr>
                </Show>
                <Show when={cat.all_time}>
                  <tr>
                    <td>All-time</td>
                    <td>{cat.all_time.n}</td>
                    <td class={tone(cat.all_time.avg_gap_pct)}>{pct(cat.all_time.avg_gap_pct, 2)}</td>
                    <td>{cat.all_time.up_rate_pct}%</td>
                    <td class={tone(cat.all_time.avg_chg_pct)}>{pct(cat.all_time.avg_chg_pct, 2)}</td>
                  </tr>
                </Show>
              </tbody>
            </table>
          </Show>
        </Pane>

        <Pane title={`${d.target_day} pivot levels & expected curve`}>
          <Levels pivots={d.pivots} price={prev.close} />
          <Show when={d.path && Object.keys(d.path).length > 1}>
            <div class="spaced-chart">
              <PathChart
                series={[
                  {
                    label: `Recent ${d.target_day} avg`,
                    points: d.path,
                    color: "var(--chart-primary)",
                    primary: true,
                  },
                ]}
                basePrice={prev.close}
              />
            </div>
          </Show>
        </Pane>
      </div>

      <Show when={(d.recent_pairs || []).length}>
        <div class="report-columns one-col">
          <Pane title={`Recent ${prev.day || "prev"} to ${d.target_day} session pairs (last 90 days)`} wide>
            <table>
              <thead>
                <tr>
                  <th>Lead date</th>
                  <th>Lead chg</th>
                  <th>Lead close</th>
                  <th>Next open</th>
                  <th>Gap</th>
                  <th>Next close</th>
                  <th>{d.target_day} chg</th>
                  <th>Range</th>
                </tr>
              </thead>
              <tbody>
                <For each={d.recent_pairs}>
                  {(pair) => (
                    <tr>
                      <td>{pair.prev_date}</td>
                      <td class={tone(pair.prev_chg_pct)}>{pct(pair.prev_chg_pct)}</td>
                      <td>{num(pair.prev_close)}</td>
                      <td>{num(pair.next_open)}</td>
                      <td class={tone(pair.gap_pct)}>{pct(pair.gap_pct)}</td>
                      <td>{num(pair.next_close)}</td>
                      <td class={tone(pair.next_chg_pct)}>{pct(pair.next_chg_pct)}</td>
                      <td>{pct(pair.next_range_pct)}</td>
                    </tr>
                  )}
                </For>
              </tbody>
            </table>
          </Pane>
        </div>
      </Show>
    </>
  );
}

function RefreshReport(props) {
  const d = props.data;
  return (
    <div class="report-columns one-col">
      <Pane title={`CSV sync summary (${d.scope || "ALL"})`} wide>
        <Kv
          rows={[
            ["Updated symbols", String((d.updated || []).length)],
            ["Already current", String((d.unchanged || []).length)],
            ["Failed symbols", String((d.failed || []).length)],
          ]}
        />
      </Pane>
    </div>
  );
}

export default function JobReports(props) {
  return (
    <Show
      when={!props.error}
      fallback={<div class="error-box">Analysis failed: {props.error}</div>}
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
