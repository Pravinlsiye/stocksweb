import { For, Show } from "solid-js";
import {
  directionTone,
  isNum,
  num,
  pct,
  rupees,
  tone,
  warningTone,
} from "../../utils/format.js";
import {
  Kv,
  Levels,
  Metric,
  Pane,
  PathChart,
  PriceLadder,
  WindowList,
} from "./ReportPrimitives.jsx";

export default function IntradayReport(props) {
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
