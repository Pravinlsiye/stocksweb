import { For, Show } from "solid-js";
import { directionTone, formatBarTimestamp, isNum, monitorActionTone, num, pct, rupees, tone } from "../utils/format.js";
import { MonitorTapeChart } from "./monitor/MonitorCharts.jsx";
import PositionEditor from "./monitor/PositionEditor.jsx";
import { Pane, PriceLadder } from "./reports/ReportPrimitives.jsx";

function feedLabel(report) {
  const lag = isNum(report.lag_seconds) ? ` (${report.lag_seconds}s lag)` : "";
  if (report.feed_status === "LIVE") return `Live feed${lag}`;
  if (report.feed_status === "DELAYED") return `Feed delayed${lag}`;
  if (report.feed_status === "CSV_FALLBACK") return `Offline CSV data${lag}`;
  return report.feed_status === "MARKET_CLOSED" ? "NSE closed" : "Feed status unknown";
}

function RadarLevels(props) {
  const radar = () => props.report.entry_radar || {};
  return (
    <PriceLadder label="Monitor price levels"
      entryLabel={radar().side === "NONE" ? "Breakout" : "Trigger"}
      entry={radar().trigger_price}
      entryNote={radar().entry_zone?.length === 2 ? `Zone ${radar().entry_zone.map((p) => num(p)).join(" to ")}` : ""}
      stop={radar().stop_loss}
      stopNote={`${num(radar().risk_pts)} pts risk`}
      targets={[
        { price: radar().scalp_target_1, note: "Scalp · 5-10m" },
        { price: radar().runner_target_2, note: "Runner · 15-30m" },
      ]}
      ltp={props.report.micro.ltp}
      lastNote={`${pct(props.report.micro.chg_pct)} from open`}
    />
  );
}

export default function LiveMonitorReport(props) {
  const monitor = props.state.monitor;
  const report = monitor.monitorData;
  const micro = () => report().micro;
  const levels = () => report().levels || {};
  const forecast = () => report().forecast || {};
  const radar = () => report().entry_radar || {};
  const pos = () => report().position_advisor;
  const action = () => pos()?.exit_action || radar().action || "Snapshot";
  const pauseNote = () => {
    const reason = monitor.monitorPausedReason();
    if (reason === "manual") return "Auto-refresh paused";
    if (reason === "tab-hidden") return "Paused while this tab is in the background.";
    if (reason === "market-closed") {
      return report().feed_status === "CSV_FALLBACK" || report().feed_status === "DELAYED"
        ? "Live data unavailable. Refresh paused." : "NSE closed. Refresh paused.";
    }
    return "";
  };

  return (
    <article class="report monitor-report">
      <header class="report-head">
        <h2>{report().symbol} Live Monitor</h2>
        <span class="muted small">
          {report().generated_at ? `As of ${formatBarTimestamp(report().generated_at)} IST` : report().session_date}
        </span>
      </header>
      <div class="report-body">
        <div class="sr-only" aria-live="assertive" aria-atomic="true">
          {monitor.urgentMonitorAlert()?.text}
        </div>
        <div class="decision">
          <div>
            <span class="muted">{pos() ? "Position Exit Call" : "Entry Radar"}</span>
            <strong class={`decision-value ${monitorActionTone(action())}`}>{action()}</strong>
            <div class="decision-copy">
              <Show when={pos()} fallback={radar().trigger_condition}>
                {(p) => <span>{p().side} {p().quantity} qty @ ₹{num(p().entry_price)}</span>}
              </Show>
            </div>
          </div>
          <div class="verdict-end">
            <Show when={pos()} fallback={
              <>
                <span class="muted">Last price</span>
                <strong class="decision-value">{num(micro().ltp)}</strong>
                <span class={tone(micro().chg_pct)}>{pct(micro().chg_pct)}</span> from open
              </>
            }>
              {(p) => (
                <>
                  <span class="muted">Live Net P&amp;L</span>
                  <strong class={`decision-value ${tone(p().net_pnl)}`}>{rupees(p().net_pnl)}</strong>
                  <span>{pct(p().pnl_pct)} · {num(p().r_multiple)}R</span>
                </>
              )}
            </Show>
          </div>
        </div>
        <For each={pos()?.reasons}>{(reason) => <p class="monitor-condition">{reason}</p>}</For>
        <div class="decision-meta">
          <span class={["CSV_FALLBACK", "DELAYED"].includes(report().feed_status) ? "down" : ""}>
            {monitor.monitorRefreshError() ? "Last snapshot" : feedLabel(report())}
          </span>
          <span>{report().granularity} bar {report().last_bar_time}</span>
          <Show when={report().forming_bar_in_progress && report().indicator_last_closed_at}>
            <span>Indicators through {report().indicator_last_closed_at}</span>
          </Show>
          <span>Checked {monitor.lastMonitorSuccessAt()} IST</span>
          <For each={report().degraded_reasons}>{(reason) => <span class="warn">{reason.replaceAll("_", " ")}</span>}</For>
          <div class="monitor-controls">
            <Show when={pauseNote()}><span role="status">{pauseNote()}</span></Show>
            <select class="monitor-interval-select" aria-label="Refresh cadence"
              value={String(monitor.monitorIntervalSec())}
              onChange={(event) => monitor.setMonitorIntervalSec(Number(event.currentTarget.value))}>
              <For each={[5, 10, 15, 30, 0]}>
                {(seconds) => <option value={String(seconds)}>{seconds ? `Every ${seconds}s` : "Paused"}</option>}
              </For>
            </select>
            <button type="button" class="button secondary-button compact-button"
              aria-pressed={monitor.monitorSoundEnabled()}
              onClick={() => monitor.setMonitorSoundEnabled(!monitor.monitorSoundEnabled())}>
              Chime: {monitor.monitorSoundEnabled() ? "On" : "Off"}
            </button>
          </div>
        </div>
        <Show when={pos()} fallback={<RadarLevels report={report()} />}>
          {(p) => (
            <dl class="price-ladder-labels position-levels">
              <div class="ladder-tag sl">
                <dt>Trailing SL</dt><dd>{num(p().trailing_sl)}</dd>
                <dd class="level-note">Initial {num(p().initial_sl)}</dd>
              </div>
              <div class="ladder-tag">
                <dt>Last price</dt><dd>{num(micro().ltp)}</dd>
                <dd class="level-note">{pct(micro().chg_pct)} from open</dd>
              </div>
              <div class="ladder-tag tp">
                <dt>Next target</dt><dd>{num(p().next_target)}</dd>
                <dd class="level-note">Costs {rupees(p().est_cost)}</dd>
              </div>
              <div class="ladder-tag">
                <dt>Peak since entry</dt><dd>{num(p().peak_favorable_price)}</dd>
                <dd class="level-note">{num(p().peak_r_multiple)}R</dd>
              </div>
            </dl>
          )}
        </Show>
        <PositionEditor monitor={monitor} />
        <section class="tape-section">
          <h3>Price tape and 15-minute outlook</h3>
          <MonitorTapeChart report={report()} />
        </section>
        <Show when={pos()}>
          <h3>Entry radar: {radar().action}</h3>
          <p class="monitor-condition">{radar().trigger_condition}</p>
          <RadarLevels report={report()} />
        </Show>
        <div class="decision-strip">
          <div><span>1m / 3m / 5m velocity</span><strong class={tone(micro().roc_5m_pct)}>
            {pct(micro().roc_1m_pct)} / {pct(micro().roc_3m_pct)} / {pct(micro().roc_5m_pct)}
          </strong></div>
          <div><span>VWAP stretch</span><strong>
            {isNum(micro().vwap) ? `₹${num(micro().vwap)} (${num(micro().vwap_dist_atr)} ATR)` : "No volume"}
          </strong></div>
          <div><span>Slot RVOL</span><strong>
            {isNum(micro().rvol_tod) ? `${num(micro().rvol_tod)}x median` : "n/a"}
          </strong></div>
          <div><span>3-bar candle pressure</span><strong>
            {num(micro().candle_pressure?.buy_pressure_pct, 0)}% {micro().candle_pressure?.state?.replaceAll("_", " ")}
          </strong></div>
        </div>
        <div class="report-columns two-col">
          <Pane title="Entry radar · risk and costs">
            <dl class="kv">
              <dt>Day range</dt><dd>{num(micro().low)} to {num(micro().high)}</dd>
              <dt>Entry zone</dt><dd>{num(radar().entry_zone?.[0])} to {num(radar().entry_zone?.[1])}</dd>
              <dt>Net T1 reward per risk</dt><dd>{num(radar().net_rr_t1)}</dd>
              <Show when={isNum(radar().p_target_first) && radar().side !== "NONE"}>
                <dt>15m first-passage odds</dt>
                <dd>T1 {num(radar().p_target_first, 1)}% / SL {num(radar().p_stop_first, 1)}%</dd>
                <dt>Net EV ({radar().quantity} qty)</dt>
                <dd class={tone(radar().net_ev_per_share)}>{rupees(radar().net_ev_total)} (₹{num(radar().net_ev_per_share)}/sh)</dd>
              </Show>
              <dt>Round-trip friction</dt>
              <dd class={radar().cost_pct_of_risk > 30 ? "warn" : ""}>
                {isNum(radar().cost_pct_of_risk) ? `${num(radar().cost_pct_of_risk, 1)}% of risk · ` : ""}
                ₹{num(radar().est_roundtrip_cost)} fees
              </dd>
            </dl>
            <Show when={radar().reasons?.length}>
              <ul class="monitor-reasons"><For each={radar().reasons}>{(reason) => <li>{reason}</li>}</For></ul>
            </Show>
          </Pane>
          <Pane title={`Next 15 minutes · ${forecast().independent_sessions ?? forecast().sample_size ?? 0} historical sessions`}>
            <p>
              <strong class={directionTone(forecast().horizon_bias)}>
                {forecast().horizon_bias?.replaceAll("_", " ")} ({forecast().confidence ?? "-"}%)
              </strong>
              {` · Micro-impulse ${num(forecast().impulse_score, 0)}`}
            </p>
            <div class="prob-bar" aria-hidden="true">
              <For each={["up", "flat", "down"]}>
                {(dir) => <span class={`prob-seg ${dir}`} style={{ width: `${forecast()[`p_${dir}`] ?? 0}%` }} />}
              </For>
            </div>
            <div class="prob-labels">
              <span class="up">Up {num(forecast().p_up, 1)}%</span>
              <span>Flat {num(forecast().p_flat, 1)}%</span>
              <span class="down">Down {num(forecast().p_down, 1)}%</span>
            </div>
            <div class="table-scroll">
              <table class="compact-table">
                <thead><tr><th>Horizon</th><th>25th pct</th><th>Median</th><th>75th pct</th></tr></thead>
                <tbody>
                  <For each={[5, 10, 15]}>
                    {(min) => {
                      const h = () => forecast()[`horizon_${min}m`];
                      return (
                        <tr>
                          <td>+{min} min</td><td>₹{num(h()?.p25)}</td>
                          <td>₹{num(h()?.median)} ({pct(h()?.median_pct)})</td><td>₹{num(h()?.p75)}</td>
                        </tr>
                      );
                    }}
                  </For>
                </tbody>
              </table>
            </div>
          </Pane>
          <Pane title="Session technicals">
            <dl class="kv">
              <dt>1m / 5m Supertrend</dt><dd>{micro().supertrend_1m} / {micro().supertrend_5m}</dd>
              <dt>RSI (1m / 5m)</dt><dd>{num(micro().rsi_1m, 1)} / {num(micro().rsi_5m, 1)}</dd>
              <dt>MACD slope</dt><dd>{micro().macd_slope?.replaceAll("_", " ")}</dd>
              <dt>EMA 9 / 21</dt><dd>{num(micro().ema9)} / {num(micro().ema21)}</dd>
              <dt>15m box</dt><dd>{num(levels().box_15m_low)} to {num(levels().box_15m_high)}</dd>
              <dt>ORB (09:15-09:30)</dt><dd>{num(levels().orb_low)} to {num(levels().orb_high)}</dd>
              <dt>Support / resistance</dt><dd>{num(levels().nearest_support)} / {num(levels().nearest_resistance)}</dd>
            </dl>
          </Pane>
          <Pane title="Session signal feed">
            <ul class="monitor-event-list">
              <For each={monitor.monitorEvents()}>
                {(event) => (
                  <li class="monitor-event-item">
                    <span class="monitor-event-time">{event.time}</span>
                    <span class={`warning-chip ${event.tone}`}>{event.tag}</span>
                    <span class="monitor-event-msg">{event.text}</span>
                  </li>
                )}
              </For>
            </ul>
          </Pane>
        </div>
      </div>
    </article>
  );
}
