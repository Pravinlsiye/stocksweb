import { directionTone, el, isNum, kv, metric, num, pct, signed, table, tile, tone } from "../dom.js";
import { levels } from "./common.js";

const rupees = (v) => (isNum(v) ? `${v < 0 ? "-" : ""}₹${num(Math.abs(v), 0)}` : "–");

function verdict(d) {
  return el("div", { class: `verdict ${directionTone(d.bias)}` },
    metric("Bias", d.bias),
    metric("Confidence", `${d.confidence_pct}%`),
    metric("Call", d.call.direction),
    el("div", { class: "verdict-end" },
      el("div", { class: "verdict-date" }, d.session_date),
      el("div", { class: "big" }, num(d.quote.ltp)),
      signed(d.quote.chg_pct)));
}

function tradingCall(call) {
  if (!call.entry_low) return tile("Trading call",
    el("p", { class: "no-trade" }, "No trade"),
    el("p", { class: "muted small" }, "Wait for confirmation before entering."));
  return tile("Trading call",
    kv([
      ["Entry", `${num(call.entry_low)} – ${num(call.entry_high)}`],
      ["Stop loss", el("span", { class: "down" }, `${num(call.stop_loss)}  (risk ${num(call.risk_pts)})`)],
    ]),
    table(["Target", "Price", "Pts", "R:R", "P&L /100"],
      call.targets.map((t, i) => [
        `T${i + 1}`, num(t.price), num(t.pts), isNum(t.rr) ? `1:${t.rr.toFixed(2)}` : "–",
        el("span", { class: tone(t.pnl_per_100) }, rupees(t.pnl_per_100)),
      ])),
    el("p", { class: "footnote" }, `SL hit: ${rupees(call.sl_pnl_per_100)} per 100 shares`));
}

function signals(d) {
  const total = d.score.bull + d.score.bear || 1;
  return tile("Signals",
    el("div", { class: "scorebar" },
      el("div", { class: "bull", style: `width: ${(d.score.bull / total) * 100}%` }),
      el("div", { class: "bear", style: `width: ${(d.score.bear / total) * 100}%` })),
    el("div", { class: "score-text" },
      `Bull ${d.score.bull} (${d.score.bull_count})  ·  Bear ${d.score.bear} (${d.score.bear_count})`),
    el("ul", { class: "signals" }, d.signals.map((s) =>
      el("li", { class: s.side },
        el("span", {}, s.label, s.volume ? ` [vol${s.volume}]` : ""),
        el("span", { class: "muted" }, `w ${s.weight}`)))),
    d.structure.length ? el("ul", { class: "notes spaced" }, d.structure.map((n) => el("li", {}, n))) : null);
}

function session(q) {
  return tile("Session", kv([
    ["Open / High / Low", `${num(q.open)} / ${num(q.high)} / ${num(q.low)}`],
    ["VWAP", el("span", { class: q.above_vwap ? "up" : "down" }, `${num(q.vwap)} (${q.above_vwap ? "above" : "below"})`)],
    ["ATR (5m)", num(q.atr)],
    ["Volume", q.volume.toLocaleString("en-IN")],
    ["Last bar vs avg", `${num(q.last_bar_volume, 0)} / ${num(q.avg_bar_volume, 0)} (${q.volume_state})`],
  ]));
}

function indicators(ind) {
  return tile("Indicators", kv([
    ["EMA 9 / 21 / 50", `${num(ind.ema9)} / ${num(ind.ema21)} / ${num(ind.ema50)}`],
    ["EMA 200 daily", num(ind.ema200_daily)],
    ["RSI 14", num(ind.rsi14, 1)],
    ["MACD / signal", `${num(ind.macd, 3)} / ${num(ind.macd_signal, 3)}`],
    ind.bb && ["Bollinger", `${num(ind.bb.lower)} – ${num(ind.bb.upper)} (${ind.bb.position_pct}%)`],
    ["Supertrend", el("span", { class: directionTone(ind.supertrend) }, ind.supertrend || "–")],
  ]));
}

function levelsTile(d) {
  return tile("Levels", levels(d.pivots, d.quote.ltp),
    d.magnets.length
      ? el("p", { class: "footnote" }, "Round numbers: ",
          d.magnets.map((m) => `${num(m.level, 0)} (${m.distance > 0 ? "+" : ""}${num(m.distance)})`).join(", "))
      : null);
}

function pattern(p) {
  return tile(`${p.day} pattern`, kv([
    ["Current slot", p.current_slot],
    ["Avg cum at slot", signed(p.cum_at_slot, 3)],
    ["Next buy window", p.next_buy ? `${p.next_buy.time} (${pct(p.next_buy.cum_pct, 3)})` : "–"],
    ["Next sell window", p.next_sell ? `${p.next_sell.time} (${pct(p.next_sell.cum_pct, 3)})` : "–"],
  ]),
  p.buy_windows?.length
    ? el("div", { class: "window-list" },
        el("span", { class: "window-label" }, "Buy"),
        p.buy_windows.map((w) => el("span", { class: "window-chip buy" }, `${w.time} ${pct(w.cum_pct, 2)}`)))
    : null,
  p.sell_windows?.length
    ? el("div", { class: "window-list" },
        el("span", { class: "window-label" }, "Sell"),
        p.sell_windows.map((w) => el("span", { class: "window-chip sell" }, `${w.time} ${pct(w.cum_pct, 2)}`)))
    : null);
}

function candles(list) {
  return tile("Last candles", table(["Time", "O", "H", "L", "C", "Vol"],
    list.map((c) => [
      c.time, num(c.open), num(c.high), num(c.low),
      el("span", { class: c.close >= c.open ? "up" : "down" }, num(c.close)),
      c.volume.toLocaleString("en-IN"),
    ])));
}

export function renderIntraday(d) {
  return [
    verdict(d),
    el("div", { class: "grid" }, tradingCall(d.call), signals(d)),
    el("div", { class: "grid" }, session(d.quote), indicators(d.indicators), levelsTile(d)),
    el("div", { class: "grid" }, pattern(d.pattern), candles(d.candles)),
  ];
}
