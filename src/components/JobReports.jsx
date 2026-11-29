import { createSignal, For, Show } from "solid-js";

const SVG_NS = "http://www.w3.org/2000/svg";

function isNum(value) {
  return typeof value === "number" && Number.isFinite(value);
}

function num(value, digits = 2) {
  return isNum(value)
    ? value.toLocaleString("en-IN", {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
      })
    : "–";
}

function pct(value, digits = 2) {
  return isNum(value)
    ? `${value > 0 ? "+" : ""}${value.toFixed(digits)}%`
    : "–";
}

function tone(value) {
  return isNum(value) ? (value > 0 ? "up" : value < 0 ? "down" : "") : "";
}

function directionTone(value) {
  if (/BULL|LONG|UP|STRONGER/.test(value || "")) return "up";
  if (/BEAR|SHORT|DOWN|WEAKER/.test(value || "")) return "down";
  return "";
}

function rupees(value) {
  return isNum(value)
    ? `${value < 0 ? "-" : ""}₹${num(Math.abs(value), 0)}`
    : "–";
}

function Tile(props) {
  return (
    <div class="tile">
      <h3>{props.title}</h3>
      {props.children}
    </div>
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
    <div>
      <div class="muted small">{props.label}</div>
      <div class="big">{props.value}</div>
    </div>
  );
}

function PathChart(props) {
  const series = props.series.filter((item) => item.points && Object.keys(item.points).length);
  if (!series.length) return <p class="muted">No intraday path.</p>;

  const width = 600;
  const height = 150;
  const pad = 8;
  const times = [...new Set(series.flatMap((item) => Object.keys(item.points)))].sort();
  const values = series.flatMap((item) => Object.values(item.points)).concat(0);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const x = (time) => pad + (times.indexOf(time) / Math.max(times.length - 1, 1)) * (width - 2 * pad);
  const y = (value) => pad + ((max - value) / span) * (height - 2 * pad);
  const zeroY = y(0);
  const [activeTime, setActiveTime] = createSignal(times[0]);

  function handlePointer(event) {
    const rect = event.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    const index = Math.round(ratio * (times.length - 1));
    setActiveTime(times[index]);
  }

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
        onKeyDown={(event) => {
          const currentIndex = times.indexOf(activeTime());
          if (event.key === "ArrowLeft") setActiveTime(times[Math.max(0, currentIndex - 1)]);
          if (event.key === "ArrowRight") setActiveTime(times[Math.min(times.length - 1, currentIndex + 1)]);
        }}
      >
        <line x1={pad} x2={width - pad} y1={zeroY} y2={zeroY} stroke="#cbd5e1" stroke-dasharray="4 4" />
        <For each={[...series].reverse()}>
          {(item) => (
            <polyline
              points={Object.entries(item.points)
                .sort(([a], [b]) => a.localeCompare(b))
                .map(([time, value]) => `${x(time)},${y(value)}`)
                .join(" ")}
              fill="none"
              stroke={item.color}
              stroke-width="2"
              vector-effect="non-scaling-stroke"
            />
          )}
        </For>
        <Show when={activeTime()}>
          <line
            class="chart-crosshair"
            x1={x(activeTime())}
            x2={x(activeTime())}
            y1={pad}
            y2={height - pad}
            stroke="#475569"
            stroke-width="1"
            stroke-dasharray="3 3"
            vector-effect="non-scaling-stroke"
          />
        </Show>
      </svg>
      <Show when={activeTime()}>
        <div
          class="chart-tooltip"
          style={{ left: `${(x(activeTime()) / width) * 100}%` }}
        >
          <strong>{activeTime()}</strong>
          <For each={series}>
            {(item) => (
              <span>
                {item.label}: {isNum(item.points[activeTime()]) ? pct(item.points[activeTime()], 3) : "–"}
                <Show when={isNum(props.basePrice) && isNum(item.points[activeTime()])}>
                  {" "}· est. {num(props.basePrice * (1 + item.points[activeTime()] / 100))}
                </Show>
              </span>
            )}
          </For>
        </div>
      </Show>
      <div class="legend">
        <For each={series}>
          {(item) => <span style={{ "--c": item.color }}>{item.label}</span>}
        </For>
        <span class="legend-range">
          {times[0]} – {times[times.length - 1]} · range {pct(min)} to {pct(max)}
        </span>
      </div>
    </div>
  );
}

function IntradayReport(props) {
  const d = props.data;
  const call = d.call || {};
  const score = d.score || { bull: 0, bear: 0, bull_count: 0, bear_count: 0 };
  const total = score.bull + score.bear || 1;
  const q = d.quote || {};
  const ind = d.indicators || {};

  return (
    <>
      <div class={`verdict ${directionTone(d.bias)}`}>
        <Metric label="Bias" value={d.bias || "–"} />
        <Metric label="Confidence" value={`${d.confidence_pct ?? 0}%`} />
        <Metric label="Call" value={call.direction || "–"} />
        <Metric label="Setup" value={d.setup_quality || call.setup_quality || "–"} />
        <Metric label="Risk" value={d.risk_level || call.risk_level || "–"} />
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
          <strong>{d.market_status || "–"}</strong>
        </div>
        <div>
          <span>Data</span>
          <strong class={d.data_freshness === "LIVE" ? "up" : d.data_freshness === "STALE" ? "down" : ""}>
            {d.data_freshness || "–"}
          </strong>
        </div>
        <div>
          <span>Volume</span>
          <strong class={q.volume_state === "STRONG" ? "up" : q.volume_state === "WEAK" ? "down" : ""}>
            {q.volume_state || "–"}
          </strong>
        </div>
        <div>
          <span>Confidence</span>
          <strong>{d.confidence_pct != null ? `${d.confidence_pct}%` : "–"}</strong>
        </div>
      </div>

      <Show when={(d.warning_flags || []).length}>
        <div class="warning-flags">
          <For each={d.warning_flags}>
            {(flag) => <span class="warning-chip">{flag.replaceAll("_", " ")}</span>}
          </For>
        </div>
      </Show>

      <div class="grid">
        <Tile title="Trading call">
          <Show
            when={call.entry_low}
            fallback={
              <>
                <p class="no-trade">No trade</p>
                <p class="muted small">Wait for confirmation before entering.</p>
              </>
            }
          >
            <Kv rows={[
              ["Entry", `${num(call.entry_low)} – ${num(call.entry_high)}`],
              ["Stop loss", `${num(call.stop_loss)} · risk ${num(call.risk_pts)}`],
              ["Entry distance", call.entry_distance_pts != null
                ? `${num(call.entry_distance_pts)} pts (${isNum(call.entry_distance_pct) ? `${call.entry_distance_pct}%` : "–"})`
                : "–"],
              ["Stop distance", call.stop_distance_pts != null
                ? `${num(call.stop_distance_pts)} pts (${isNum(call.stop_distance_pct) ? `${call.stop_distance_pct}%` : "–"})`
                : "–"],
              ["Risk level", call.risk_level || d.risk_level || "–"],
            ]} />
            <table>
              <thead>
                <tr><th>Target</th><th>Price</th><th>Pts</th><th>R:R</th><th>P&L /100</th></tr>
              </thead>
              <tbody>
                <For each={call.targets || []}>
                  {(target, index) => (
                    <tr>
                      <td>T{index() + 1}</td>
                      <td>{num(target.price)}</td>
                      <td>{num(target.pts)}</td>
                      <td>{isNum(target.rr) ? `1:${target.rr.toFixed(2)}` : "–"}</td>
                      <td class={target.pnl_per_100 >= 0 ? "up" : "down"}>{rupees(target.pnl_per_100)}</td>
                    </tr>
                  )}
                </For>
              </tbody>
            </table>
            <p class="footnote">SL hit: {rupees(call.sl_pnl_per_100)} per 100 shares</p>
          </Show>
        </Tile>

        <Tile title="Signals">
          <div class="scorebar">
            <div class="bull" style={{ width: `${(score.bull / total) * 100}%` }} />
            <div class="bear" style={{ width: `${(score.bear / total) * 100}%` }} />
          </div>
          <div class="score-text">
            Bull {score.bull} ({score.bull_count}) · Bear {score.bear} ({score.bear_count})
          </div>
          <ul class="signals">
            <For each={d.signals || []}>
              {(signal) => (
                <li class={signal.side}>
                  <span>{signal.label}{signal.volume ? ` [vol${signal.volume}]` : ""}</span>
                  <span class="muted">w {signal.weight}</span>
                </li>
              )}
            </For>
          </ul>
          <Show when={(d.structure || []).length}>
            <ul class="notes spaced">
              <For each={d.structure}>{(item) => <li>{item}</li>}</For>
            </ul>
          </Show>
        </Tile>
      </div>

      <div class="grid">
        <Tile title="Session">
          <Kv rows={[
            ["Open / High / Low", `${num(q.open)} / ${num(q.high)} / ${num(q.low)}`],
            ["VWAP", `${num(q.vwap)} (${q.above_vwap ? "above" : "below"})`],
            ["ATR (5m)", num(q.atr)],
            ["Volume", isNum(q.volume) ? q.volume.toLocaleString("en-IN") : "–"],
            ["Last bar vs avg", `${num(q.last_bar_volume, 0)} / ${num(q.avg_bar_volume, 0)} (${q.volume_state})`],
            ["Market", d.market_status || "–"],
            ["Data", d.data_freshness || "–"],
          ]} />
          <Show when={(d.warning_flags || []).length}>
            <div class="warning-flags">
              <For each={d.warning_flags}>
                {(flag) => <span class="warning-chip">{flag.replaceAll("_", " ")}</span>}
              </For>
            </div>
          </Show>
        </Tile>

        <Tile title="Indicators">
          <Kv rows={[
            ["EMA 9 / 21 / 50", `${num(ind.ema9)} / ${num(ind.ema21)} / ${num(ind.ema50)}`],
            ["EMA 200 daily", num(ind.ema200_daily)],
            ["RSI 14", num(ind.rsi14, 1)],
            ["MACD / signal", `${num(ind.macd, 3)} / ${num(ind.macd_signal, 3)}`],
            ["Bollinger", ind.bb ? `${num(ind.bb.lower)} – ${num(ind.bb.upper)} (${ind.bb.position_pct}%)` : "–"],
            ["Supertrend", ind.supertrend || "–"],
          ]} />
        </Tile>

        <Tile title="Levels">
          <Levels pivots={d.pivots} price={q.ltp} />
          <Show when={(d.magnets || []).length}>
            <p class="footnote">
              Round numbers: {(d.magnets || []).map((item) =>
                `${num(item.level, 0)} (${item.distance > 0 ? "+" : ""}${num(item.distance)})`
              ).join(", ")}
            </p>
          </Show>
        </Tile>
      </div>

      <div class="grid">
        <Tile title={`${d.pattern?.day || ""} pattern`}>
          <div class="pattern-summary">
            <div class="pattern-summary-head">
              <span class={`pattern-badge ${directionTone(d.pattern?.current_bias)}`}>
                {d.pattern?.weekend_fallback ? "Weekend fallback" : d.pattern?.day || "Pattern"}
              </span>
              <span class="pattern-session-count">
                {d.pattern?.historical_sessions || 0} sessions
              </span>
            </div>
            <div class="pattern-metrics">
              <div>
                <span>Current slot</span>
                <strong>{d.pattern?.current_slot || "–"}</strong>
              </div>
              <div>
                <span>Avg at slot</span>
                <strong class={tone(d.pattern?.cum_at_slot)}>
                  {pct(d.pattern?.cum_at_slot, 3)}
                </strong>
              </div>
              <div>
                <span>Path range</span>
                <strong>
                  {d.pattern?.path_low && d.pattern?.path_high
                    ? `${pct(d.pattern.path_low.cum_pct, 2)} → ${pct(d.pattern.path_high.cum_pct, 2)}`
                    : "–"}
                </strong>
              </div>
              <div>
                <span>Bias at slot</span>
                <strong class={d.pattern?.current_bias === "UP" ? "up" : d.pattern?.current_bias === "DOWN" ? "down" : ""}>
                  {d.pattern?.current_bias || "FLAT"}
                </strong>
              </div>
              <div>
                <span>Lowest at</span>
                <strong>{d.pattern?.path_low ? `${d.pattern.path_low.time} · ${pct(d.pattern.path_low.cum_pct, 2)}` : "–"}</strong>
              </div>
              <div>
                <span>Highest at</span>
                <strong>{d.pattern?.path_high ? `${d.pattern.path_high.time} · ${pct(d.pattern.path_high.cum_pct, 2)}` : "–"}</strong>
              </div>
              <div>
                <span>Buy zones</span>
                <strong>{d.pattern?.buy_zone_count ?? d.pattern?.buy_windows?.length ?? "–"}</strong>
              </div>
              <div>
                <span>Sell zones</span>
                <strong>{d.pattern?.sell_zone_count ?? d.pattern?.sell_windows?.length ?? "–"}</strong>
              </div>
            </div>
            <div class="pattern-next">
              <div class="pattern-next-item buy">
                <span>Next buy</span>
                <strong>{d.pattern?.next_buy ? d.pattern.next_buy.time : "–"}</strong>
                <small>{d.pattern?.next_buy ? pct(d.pattern.next_buy.cum_pct, 3) : "No zone"}</small>
                <small>{d.pattern?.next_buy?.minutes_from_now != null ? `in ${d.pattern.next_buy.minutes_from_now}m` : ""}</small>
              </div>
              <div class="pattern-next-item sell">
                <span>Next sell</span>
                <strong>{d.pattern?.next_sell ? d.pattern.next_sell.time : "–"}</strong>
                <small>{d.pattern?.next_sell ? pct(d.pattern.next_sell.cum_pct, 3) : "No zone"}</small>
                <small>{d.pattern?.next_sell?.minutes_from_now != null ? `in ${d.pattern.next_sell.minutes_from_now}m` : ""}</small>
              </div>
            </div>
          </div>
          <WindowList label="Buy zones" items={d.pattern?.buy_windows || []} tone="buy" />
          <WindowList label="Sell zones" items={d.pattern?.sell_windows || []} tone="sell" />
        </Tile>
        <Tile title="Last candles">
          <table>
            <thead><tr><th>Time</th><th>O</th><th>H</th><th>L</th><th>C</th><th>Vol</th></tr></thead>
            <tbody>
              <For each={d.candles || []}>
                {(candle) => (
                  <tr>
                    <td>{candle.time}</td>
                    <td>{num(candle.open)}</td>
                    <td>{num(candle.high)}</td>
                    <td>{num(candle.low)}</td>
                    <td class={candle.close >= candle.open ? "up" : "down"}>{num(candle.close)}</td>
                    <td>{isNum(candle.volume) ? candle.volume.toLocaleString("en-IN") : "–"}</td>
                  </tr>
                )}
              </For>
            </tbody>
          </table>
        </Tile>
      </div>
    </>
  );
}

function Levels(props) {
  const pivots = Object.entries(props.pivots || {})
    .filter(([, value]) => isNum(value))
    .map(([key, value]) => ({ key, value, tone: key.startsWith("R") ? "r" : key.startsWith("S") ? "s" : "" }));
  if (isNum(props.price)) pivots.push({ key: "LTP", value: props.price, tone: "ltp" });
  pivots.sort((a, b) => b.value - a.value);
  return (
    <div class="levels">
      <For each={pivots}>
        {(level) => <span class={`level ${level.tone}`}>{level.key} {num(level.value)}</span>}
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

function PatternReport(props) {
  const d = props.data;
  return (
    <>
      <Show when={d.today}>
        <div class={`verdict ${directionTone(d.today?.verdict)}`}>
          <Metric label={`Today @ ${d.today?.slot}`} value={pct(d.today?.chg_pct)} />
          <Show when={d.today?.pattern_pct !== null && d.today?.pattern_pct !== undefined}>
            <Metric label="Typical" value={pct(d.today.pattern_pct)} />
          </Show>
        </div>
      </Show>
      <Tile title={`${d.day} sessions`}>
        <div class="pattern-metrics">
          <div>
            <span>Historical sessions</span>
            <strong>{d.historical_sessions || d.stats?.all_time?.n || "–"}</strong>
          </div>
          <div>
            <span>Buy zones</span>
            <strong>{d.buy_zone_count ?? d.buy_windows?.length ?? "–"}</strong>
          </div>
          <div>
            <span>Sell zones</span>
            <strong>{d.sell_zone_count ?? d.sell_windows?.length ?? "–"}</strong>
          </div>
          <div>
            <span>Path low</span>
            <strong>{d.path_low ? `${d.path_low.time} · ${pct(d.path_low.cum_pct, 2)}` : "–"}</strong>
          </div>
          <div>
            <span>Path high</span>
            <strong>{d.path_high ? `${d.path_high.time} · ${pct(d.path_high.cum_pct, 2)}` : "–"}</strong>
          </div>
        </div>
        <div class="pattern-summary compact">
          <div class="pattern-metrics">
            <div>
              <span>Historical sessions</span>
              <strong>{d.historical_sessions || d.stats?.all_time?.n || "–"}</strong>
            </div>
            <div>
              <span>Buy zones</span>
              <strong>{d.buy_zone_count ?? d.buy_windows?.length ?? "–"}</strong>
            </div>
            <div>
              <span>Sell zones</span>
              <strong>{d.sell_zone_count ?? d.sell_windows?.length ?? "–"}</strong>
            </div>
            <div>
              <span>Recent path</span>
              <strong>
                {d.path_low && d.path_high
                  ? `${d.path_low.time} → ${d.path_high.time}`
                  : "–"}
              </strong>
            </div>
          </div>
        </div>
        <table>
          <thead><tr><th></th><th>N</th><th>Win</th><th>Avg</th><th>Best</th><th>Worst</th></tr></thead>
          <tbody>
            <tr><td>All-time</td><td>{d.stats?.all_time?.n ?? "–"}</td><td>{d.stats?.all_time?.win_pct ?? "–"}%</td><td>{pct(d.stats?.all_time?.avg_pct, 3)}</td><td>{pct(d.stats?.all_time?.best_pct)}</td><td>{pct(d.stats?.all_time?.worst_pct)}</td></tr>
            <tr><td>Recent 3M</td><td>{d.stats?.recent_3m?.n ?? "–"}</td><td>{d.stats?.recent_3m?.win_pct ?? "–"}%</td><td>{pct(d.stats?.recent_3m?.avg_pct, 3)}</td><td>{pct(d.stats?.recent_3m?.best_pct)}</td><td>{pct(d.stats?.recent_3m?.worst_pct)}</td></tr>
          </tbody>
        </table>
      </Tile>
      <Tile title="Average intraday path">
        <PathChart series={[
          { label: "Recent 3M", points: d.path?.recent_3m, color: "#1d4ed8" },
          { label: "All-time", points: d.path?.all_time, color: "#94a3b8" },
        ]} basePrice={d.today?.open} />
      </Tile>
    </>
  );
}

function PredictReport(props) {
  const d = props.data;
  const outlook = d.outlook;
  return (
    <>
      <Show
        when={outlook}
        fallback={<div class="verdict"><Metric label={`${d.target_day} ${d.target_date || ""}`} value="No matching history" /></div>}
      >
        <div class={`verdict ${directionTone(outlook.direction)}`}>
          <Metric label={`${d.target_day} ${d.target_date || ""}`} value={outlook.direction} />
          <Metric label="Confidence" value={outlook.confidence} />
          <Metric label="Up rate" value={`${outlook.up_rate_pct}%`} />
          <div class="verdict-end muted small">
            {outlook.basis === "recent_3m" ? "Recent 3M" : "All-time"}, N={outlook.n}, z={outlook.z}<br />
            Avg change {pct(outlook.avg_chg_pct, 3)} · avg gap {pct(outlook.avg_gap_pct, 3)}
          </div>
        </div>
      </Show>
      <Show when={(d.notes || []).length}>
        <ul class="notes"><For each={d.notes}>{(note) => <li>{note}</li>}</For></ul>
      </Show>
    </>
  );
}

export default function JobReports(props) {
  if (props.error) {
    return <div class="error-box">Analysis failed: {props.error}</div>;
  }

  return (
    <For each={props.results || []}>
      {(result) => {
        const data = result.data;
        const ok = result.exit_code === 0 && data;
        if (!ok) {
          return (
            <article class="report">
              <div class="report-head"><strong>{result.script}</strong><span class="muted small">exit {result.exit_code}</span></div>
              <div class="report-body"><div class="error-box">{result.log || "(no output)"}</div></div>
            </article>
          );
        }

        const title = data.kind === "intraday"
          ? "Intraday call"
          : data.kind === "predict"
            ? "Next-day prediction"
            : "Weekday pattern";
        try {
          return (
            <article class="report">
              <div class="report-head">
                <strong>{title} · {data.symbol}</strong>
                <span class="muted small">{result.script} · {data.generated_at}</span>
              </div>
              <div class="report-body">
                <Show when={data.kind === "intraday"}><IntradayReport data={data} /></Show>
                <Show when={data.kind === "pattern"}><PatternReport data={data} /></Show>
                <Show when={data.kind === "predict"}><PredictReport data={data} /></Show>
              </div>
            </article>
          );
        } catch (error) {
          return (
            <article class="report">
              <div class="report-head">
                <strong>{title} · {data.symbol}</strong>
                <span class="muted small">{result.script}</span>
              </div>
              <div class="report-body">
                <div class="error-box">
                  Could not display this report: {error instanceof Error ? error.message : String(error)}
                </div>
              </div>
            </article>
          );
        }
      }}
    </For>
  );
}
