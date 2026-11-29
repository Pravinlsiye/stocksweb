import { createEffect, createSignal, For, Show } from "solid-js";
import {
  directionTone,
  isNum,
  monitorActionTone,
  num,
  pct,
  rupees,
  tone,
} from "../utils/format";

const INTERVAL_OPTIONS = [
  { value: 5, label: "5s" },
  { value: 10, label: "10s" },
  { value: 15, label: "15s" },
  { value: 30, label: "30s" },
  { value: 0, label: "Paused" },
];

function MonitorPriceLadder(props) {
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

function MonitorTapeChart(props) {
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

export default function LiveMonitorReport(props) {
  const state = props.state;
  const r = () => state.monitorData();

  const [draftSymbol, setDraftSymbol] = createSignal("");
  const [draftSide, setDraftSide] = createSignal("LONG");
  const [draftEntry, setDraftEntry] = createSignal("");
  const [draftQty, setDraftQty] = createSignal("100");

  createEffect(() => {
    const activePos = state.activeTrackedPosition();
    const currentReport = r();
    const sym = currentReport?.symbol || "";
    if (activePos) {
      setDraftSymbol(sym);
      setDraftSide(activePos.side);
      setDraftEntry(String(activePos.entry_price));
      setDraftQty(String(activePos.quantity || 100));
    } else if (currentReport?.micro?.ltp && (sym !== draftSymbol() || !draftEntry())) {
      setDraftSymbol(sym);
      setDraftEntry(String(currentReport.micro.ltp));
    }
  });

  function submitCustomPosition(event) {
    event.preventDefault();
    const price = Number(draftEntry());
    const qty = Math.max(1, Math.round(Number(draftQty()) || 100));
    if (!Number.isFinite(price) || price <= 0) return;
    void state.trackPosition(draftSide(), price, qty);
  }

  return (
    <Show when={r()}>
      {(rep) => {
        const micro = () => rep().micro || {};
        const levels = () => rep().levels || {};
        const forecast = () => rep().forecast || {};
        const radar = () => rep().entry_radar || {};
        const pos = () => rep().position_advisor;

        const bannerTone = () =>
          pos()
            ? monitorActionTone(pos().exit_action)
            : monitorActionTone(radar().action);

        const pauseNote = () => {
          const reason = state.monitorPausedReason();
          if (state.monitorIntervalSec() === 0) return "Auto-refresh paused";
          if (reason === "market-closed") return "NSE closed - auto-poll paused";
          if (reason === "tab-hidden") return "Paused in background tab";
          return `Every ${state.monitorIntervalSec()}s`;
        };

        return (
          <article class="report monitor-report">
            <header class="report-head monitor-head">
              <div class="monitor-title-group">
                <span
                  class={`live-indicator ${rep().market_open && state.monitorIntervalSec() > 0 ? "active" : "idle"}`}
                  aria-hidden="true"
                />
                <strong>{rep().symbol} Live Monitor</strong>
                <span class="muted small">
                  {rep().session_date} LTP {rep().last_bar_time}
                  {rep().forming_bar_in_progress && rep().indicator_last_closed_at
                    ? ` | Closed ind ${rep().indicator_last_closed_at}`
                    : ""}{" "}
                  ({rep().granularity})
                </span>
              </div>

              <div class="monitor-controls">
                <span class="muted small monitor-cadence-note">{pauseNote()}</span>
                <button
                  type="button"
                  class={`symbol-chip sound-toggle-chip ${state.monitorSoundEnabled() ? "active" : ""}`}
                  aria-pressed={state.monitorSoundEnabled()}
                  onClick={() => state.setMonitorSoundEnabled(!state.monitorSoundEnabled())}
                  title="Toggle audio chime on urgent Entry or Exit transitions"
                >
                  {state.monitorSoundEnabled() ? "Chime: On" : "Chime: Off"}
                </button>
                <label class="sr-only" for="monitorCadence">Refresh cadence</label>
                <select
                  id="monitorCadence"
                  class="monitor-interval-select"
                  value={String(state.monitorIntervalSec())}
                  onChange={(e) => state.setMonitorIntervalSec(Number(e.currentTarget.value))}
                >
                  <For each={INTERVAL_OPTIONS}>
                    {(opt) => <option value={String(opt.value)}>{opt.label}</option>}
                  </For>
                </select>
                <button
                  type="button"
                  class="button secondary-button compact-button"
                  onClick={() => state.refreshMonitorNow()}
                >
                  {state.isRunning() ? "Updating..." : "Refresh now"}
                </button>
              </div>
            </header>

            <div class="report-body">
              <Show when={state.monitorRefreshError()}>
                {(errMsg) => (
                  <div class="monitor-stale-banner" role="alert">
                    <div>
                      <strong>LIVE REFRESH FAILED - DATA MAY BE STALE:</strong> {errMsg()}. Displaying last snapshot from{" "}
                      <b>{state.lastMonitorSuccessAt() || rep().last_bar_time}</b>. Verify live quotes on your broker terminal.
                    </div>
                    <button
                      type="button"
                      class="button secondary-button compact-button"
                      onClick={() => state.refreshMonitorNow()}
                    >
                      Retry now
                    </button>
                  </div>
                )}
              </Show>

              <div class="sr-only" aria-live="assertive" aria-atomic="true">
                {state.urgentMonitorAlert() ? `${state.urgentMonitorAlert().tag}: ${state.urgentMonitorAlert().text}` : ""}
              </div>
              <div class={`verdict ${bannerTone() === "warn" ? "" : bannerTone()}`}>
                <div class="verdict-metrics">
                  <div class="verdict-metric">
                    <div class="muted small">{pos() ? "Position Exit Call" : "Entry Radar"}</div>
                    <div class={`big ${bannerTone() === "warn" ? "" : bannerTone()}`}>
                      {pos() ? pos().exit_action : radar().action}
                    </div>
                  </div>
                  <div class="verdict-metric">
                    <div class="muted small">LTP</div>
                    <div class={`big ${tone(micro().chg_pct)}`}>
                      ₹{num(micro().ltp)} <span class="verdict-sub">({pct(micro().chg_pct)})</span>
                    </div>
                  </div>
                  <div class="verdict-metric">
                    <div class="muted small">Micro-Impulse</div>
                    <div class={`big ${tone(forecast().impulse_score)}`}>
                      {isNum(forecast().impulse_score)
                        ? `${forecast().impulse_score > 0 ? "+" : ""}${forecast().impulse_score.toFixed(0)}`
                        : "-"}
                    </div>
                  </div>
                  <div class="verdict-metric">
                    <div class="muted small">Next 15m Bias</div>
                    <div class={`big ${directionTone(forecast().horizon_bias)}`}>
                      {String(forecast().horizon_bias || "-").replace(/_/g, " ")} ({forecast().confidence ?? 0}%)
                    </div>
                  </div>
                  <Show when={pos()}>
                    {(p) => (
                      <div class="verdict-metric">
                        <div class="muted small">Net P&L ({p().quantity} qty)</div>
                        <div class={`big ${tone(p().net_pnl)}`}>
                          {rupees(p().net_pnl)} ({p().r_multiple > 0 ? "+" : ""}{num(p().r_multiple)}R)
                        </div>
                      </div>
                    )}
                  </Show>
                </div>

                <div class="verdict-end">
                  <div class="verdict-date">
                    <span
                      class={`warning-chip ${
                        rep().feed_status === "LIVE"
                          ? "up"
                          : rep().feed_status === "DELAYED" || rep().feed_status === "CSV_FALLBACK"
                            ? "down"
                            : "neutral"
                      }`}
                    >
                      {rep().feed_status === "LIVE"
                        ? `LIVE FEED${isNum(rep().lag_seconds) ? ` (${rep().lag_seconds}s lag)` : ""}`
                        : rep().feed_status === "DELAYED"
                          ? `FEED DELAYED${isNum(rep().lag_seconds) ? ` (${rep().lag_seconds}s)` : ""}`
                          : rep().feed_status === "CSV_FALLBACK"
                            ? "OFFLINE CSV FALLBACK"
                            : "NSE CLOSED"}
                    </span>
                  </div>
                  <div>
                    Day range: <b>{num(micro().low)}</b> to <b>{num(micro().high)}</b>
                  </div>
                </div>
              </div>

              <div class="decision-strip">
                <div>
                  <span>1m / 3m / 5m Velocity</span>
                  <strong class={tone(micro().roc_5m_pct)}>
                    {pct(micro().roc_1m_pct)} / {pct(micro().roc_3m_pct)} / {pct(micro().roc_5m_pct)}
                  </strong>
                </div>
                <div>
                  <span>VWAP Stretch</span>
                  <strong class={tone(micro().vwap_dist_pts)}>
                    {isNum(micro().vwap)
                      ? `₹${num(micro().vwap)} (${micro().vwap_dist_atr > 0 ? "+" : ""}${num(micro().vwap_dist_atr)} ATR)`
                      : "Index (no vol)"}
                  </strong>
                </div>
                <div>
                  <span>Slot RVOL</span>
                  <strong class={isNum(micro().rvol_tod) && micro().rvol_tod >= 1.25 ? "up" : ""}>
                    {isNum(micro().rvol_tod) ? `${num(micro().rvol_tod)}x median` : "n/a"}
                  </strong>
                </div>
                <div>
                  <span>Candle Pressure (3-bar)</span>
                  <strong class={micro().candle_pressure?.buy_pressure_pct >= 62 ? "up" : micro().candle_pressure?.buy_pressure_pct <= 38 ? "down" : ""}>
                    {num(micro().candle_pressure?.buy_pressure_pct, 0)}% ({String(micro().candle_pressure?.state || "BALANCED").replace(/_/g, " ")})
                  </strong>
                </div>
              </div>

              <div class="report-columns one-col">
                <section class="report-pane">
                  <h3>Live {rep().granularity} Price Tape, Session VWAP &amp; Next 15m Cone</h3>
                  <MonitorTapeChart report={rep()} />
                </section>
              </div>

              <div class="report-columns two-col">
                <section class="report-pane">
                  <h3>Entry Radar (Next 5-15m Setup)</h3>
                  <MonitorPriceLadder
                    stopLoss={radar().stop_loss}
                    trigger={radar().trigger_price}
                    triggerLabel={radar().side === "NONE" ? "Breakout" : "Trigger"}
                    ltp={micro().ltp}
                    t1={radar().scalp_target_1}
                    t2={radar().runner_target_2}
                  />
                  <p class="monitor-condition">{radar().trigger_condition}</p>
                  <dl class="kv">
                    <dt>Entry zone</dt>
                    <dd>₹{num(radar().entry_zone?.[0])} to ₹{num(radar().entry_zone?.[1])}</dd>
                    <dt>Protective stop-loss</dt>
                    <dd class="down">₹{num(radar().stop_loss)} ({num(radar().risk_pts)} pts risk)</dd>
                    <dt>Scalp T1 (5-10m)</dt>
                    <dd class="up">₹{num(radar().scalp_target_1)} (Net 1:{num(radar().net_rr_t1)})</dd>
                    <dt>Runner T2 (15-30m)</dt>
                    <dd class="up">₹{num(radar().runner_target_2)}</dd>
                    <Show when={isNum(radar().p_target_first) && radar().side !== "NONE"}>
                      <dt>15m first-passage odds</dt>
                      <dd>
                        <span class="up">P(T1) {num(radar().p_target_first, 1)}%</span>
                        {" vs "}
                        <span class="down">P(SL) {num(radar().p_stop_first, 1)}%</span>
                      </dd>
                      <dt>Cost-adjusted Net EV ({radar().quantity} qty)</dt>
                      <dd class={tone(radar().net_ev_per_share)}>
                        <b>{rupees(radar().net_ev_total)}</b> ({radar().net_ev_per_share > 0 ? "+" : ""}₹{num(radar().net_ev_per_share, 2)}/sh)
                      </dd>
                    </Show>
                    <dt>Round-trip friction (% of 1R)</dt>
                    <dd class={isNum(radar().cost_pct_of_risk) && radar().cost_pct_of_risk > 30 ? "down" : ""}>
                      {isNum(radar().cost_pct_of_risk) ? `${num(radar().cost_pct_of_risk, 1)}% | ` : ""}₹{num(radar().est_roundtrip_cost)} fees
                    </dd>
                  </dl>
                  <Show when={radar().reasons?.length}>
                    <ul class="monitor-reasons">
                      <For each={radar().reasons}>{(item) => <li>{item}</li>}</For>
                    </ul>
                  </Show>
                </section>

                <section class="report-pane">
                  <h3>Interactive Position &amp; Exit Advisor</h3>
                  <Show
                    when={pos()}
                    fallback={
                      <div class="position-empty">
                        <p class="muted small">
                          Mark a live or paper entry to get real-time trailing stop ratchets, partial-booking alerts, and net P&amp;L after NSE brokerage/STT.
                        </p>
                        <div class="quick-track-buttons">
                          <button
                            type="button"
                            class="button primary-button compact-button"
                            onClick={() => state.trackPosition("LONG", micro().ltp, Number(draftQty()) || 100)}
                          >
                            Track Long @ ₹{num(micro().ltp)}
                          </button>
                          <button
                            type="button"
                            class="button secondary-button compact-button"
                            onClick={() => state.trackPosition("SHORT", micro().ltp, Number(draftQty()) || 100)}
                          >
                            Track Short @ ₹{num(micro().ltp)}
                          </button>
                        </div>
                      </div>
                    }
                  >
                    {(p) => (
                      <div class="active-position-box">
                        <div class="active-position-head">
                          <span class={`warning-chip ${monitorActionTone(p().exit_action) || "neutral"}`}>
                            {p().exit_action}
                          </span>
                          <span class="muted small">
                            {p().side} {p().quantity} qty @ ₹{num(p().entry_price)}
                          </span>
                          <button
                            type="button"
                            class="job-remove-button"
                            onClick={() => state.clearTrackedPosition()}
                          >
                            Close trade
                          </button>
                        </div>

                        <dl class="kv">
                          <dt>Live Net P&amp;L (after ₹{num(p().est_cost)} cost)</dt>
                          <dd class={tone(p().net_pnl)}>
                            <b>{rupees(p().net_pnl)}</b> ({pct(p().pnl_pct)} / {p().r_multiple > 0 ? "+" : ""}{num(p().r_multiple)}R)
                          </dd>
                          <Show when={isNum(p().peak_favorable_price)}>
                            <dt>Post-entry peak excursion</dt>
                            <dd>
                              ₹{num(p().peak_favorable_price)} ({p().peak_r_multiple > 0 ? "+" : ""}{num(p().peak_r_multiple)}R)
                            </dd>
                          </Show>
                          <dt>Ratcheted trailing stop</dt>
                          <dd class="down">
                            <b>₹{num(p().trailing_sl)}</b>
                            {isNum(p().initial_sl) ? ` (Init ₹${num(p().initial_sl)})` : ""}
                          </dd>
                          <dt>Next exit target</dt>
                          <dd class="up"><b>₹{num(p().next_target)}</b></dd>
                        </dl>

                        <Show when={p().reasons?.length}>
                          <ul class="monitor-reasons">
                            <For each={p().reasons}>{(item) => <li>{item}</li>}</For>
                          </ul>
                        </Show>
                      </div>
                    )}
                  </Show>

                  <form class="position-form" onSubmit={submitCustomPosition}>
                    <div class="field">
                      <label for="posSide">Side</label>
                      <select
                        id="posSide"
                        value={draftSide()}
                        onChange={(e) => setDraftSide(e.currentTarget.value)}
                      >
                        <option value="LONG">LONG</option>
                        <option value="SHORT">SHORT</option>
                      </select>
                    </div>
                    <div class="field">
                      <label for="posEntry">Entry (₹)</label>
                      <input
                        id="posEntry"
                        type="number"
                        step="0.05"
                        min="0.05"
                        value={draftEntry()}
                        onInput={(e) => setDraftEntry(e.currentTarget.value)}
                      />
                    </div>
                    <div class="field">
                      <label for="posQty">Qty</label>
                      <input
                        id="posQty"
                        type="number"
                        step="1"
                        min="1"
                        value={draftQty()}
                        onInput={(e) => setDraftQty(e.currentTarget.value)}
                      />
                    </div>
                    <button type="submit" class="button secondary-button compact-button pos-apply-btn">
                      {pos() ? "Update" : "Set"}
                    </button>
                  </form>
                </section>
              </div>

              <div class="report-columns two-col">
                <section class="report-pane">
                  <h3>Next 5-15m Historical Analogues (N={forecast().independent_sessions ?? forecast().sample_size ?? 0} sessions)</h3>
                  <div class="prob-bar" aria-label="15 minute directional probabilities">
                    <div class="prob-seg up" style={{ width: `${forecast().p_up || 33}%` }} title={`Up: ${forecast().p_up}%`} />
                    <div class="prob-seg flat" style={{ width: `${forecast().p_flat || 34}%` }} title={`Flat: ${forecast().p_flat}%`} />
                    <div class="prob-seg down" style={{ width: `${forecast().p_down || 33}%` }} title={`Down: ${forecast().p_down}%`} />
                  </div>
                  <div class="prob-labels">
                    <span class="up">Up {num(forecast().p_up, 1)}%</span>
                    <span class="muted">Flat {num(forecast().p_flat, 1)}%</span>
                    <span class="down">Down {num(forecast().p_down, 1)}%</span>
                  </div>

                  <table class="data-table compact-table">
                    <thead>
                      <tr>
                        <th>Horizon</th>
                        <th>25th Pct</th>
                        <th>Median</th>
                        <th>75th Pct</th>
                      </tr>
                    </thead>
                    <tbody>
                      <For
                        each={[
                          ["+5 min", forecast().horizon_5m],
                          ["+10 min", forecast().horizon_10m],
                          ["+15 min", forecast().horizon_15m],
                        ]}
                      >
                        {([label, h]) => (
                          <tr>
                            <td>{label}</td>
                            <td>₹{num(h?.p25)}</td>
                            <td class={tone(h?.median_pct)}>
                              ₹{num(h?.median)} ({pct(h?.median_pct)})
                            </td>
                            <td>₹{num(h?.p75)}</td>
                          </tr>
                        )}
                      </For>
                    </tbody>
                  </table>

                  <dl class="kv monitor-tech-kv">
                    <dt>1m / 5m Supertrend</dt>
                    <dd>
                      <b class={micro().supertrend_1m === "BULL" ? "up" : "down"}>{micro().supertrend_1m}</b>
                      {" / "}
                      <b class={micro().supertrend_5m === "BULL" ? "up" : "down"}>{micro().supertrend_5m}</b>
                    </dd>
                    <dt>RSI (1m fast / 5m std)</dt>
                    <dd>{num(micro().rsi_1m, 1)} / {num(micro().rsi_5m, 1)}</dd>
                    <dt>MACD slope &amp; EMA9/21</dt>
                    <dd>{String(micro().macd_slope || "").replace(/_/g, " ")} ({num(micro().ema9)} / {num(micro().ema21)})</dd>
                    <dt>15m Box &amp; ORB (09:15-09:30)</dt>
                    <dd>{num(levels().box_15m_low)}-{num(levels().box_15m_high)} | ORB {num(levels().orb_low)}-{num(levels().orb_high)}</dd>
                    <dt>Nearest Support / Resistance</dt>
                    <dd>S: ₹{num(levels().nearest_support)} | R: ₹{num(levels().nearest_resistance)}</dd>
                  </dl>
                </section>

                <section class="report-pane">
                  <h3>Session Signal Feed</h3>
                  <Show
                    when={state.monitorEvents().length}
                    fallback={<p class="muted small">Watching for key level breaks and momentum transitions...</p>}
                  >
                    <ul class="monitor-event-list">
                      <For each={state.monitorEvents()}>
                        {(ev) => (
                          <li class="monitor-event-item">
                            <span class="monitor-event-time">{ev.time}</span>
                            <span class={`warning-chip ${ev.tone || "neutral"}`}>{ev.tag}</span>
                            <span class="monitor-event-msg">{ev.text}</span>
                          </li>
                        )}
                      </For>
                    </ul>
                  </Show>
                </section>
              </div>
            </div>
          </article>
        );
      }}
    </Show>
  );
}
