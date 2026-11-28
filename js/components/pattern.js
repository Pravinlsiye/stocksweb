import { directionTone, el, metric, pct, signed, table, tile } from "../dom.js";
import { windowsList } from "./common.js";
import { pathChart } from "./pathChart.js";

function statsRow(label, s) {
  return s
    ? [label, s.n, `${s.win_pct}%`, signed(s.avg_pct, 3), signed(s.best_pct), signed(s.worst_pct)]
    : [label, "–", "–", "–", "–", "–"];
}

function todayVerdict(t) {
  return el("div", { class: `verdict ${directionTone(t.verdict)}` },
    metric(`Today @ ${t.slot}`, pct(t.chg_pct)),
    t.pattern_pct !== null && metric("Typical", pct(t.pattern_pct)),
    t.verdict && metric("Vs typical", `${t.verdict} (${pct(t.delta_pct)})`));
}

export function renderPattern(d) {
  if (d.note) return [el("p", {}, d.note)];
  return [
    d.today ? todayVerdict(d.today) : null,
    tile(`${d.day} sessions`, table(["", "N", "Win", "Avg", "Best", "Worst"],
      [statsRow("All-time", d.stats.all_time), statsRow("Recent 3M", d.stats.recent_3m)])),
    tile("Average intraday path (cum % from open, recency-weighted)", pathChart([
      { label: "Recent 3M", points: d.path.recent_3m, color: "#1d4ed8" },
      { label: "All-time", points: d.path.all_time, color: "#94a3b8" },
    ])),
    el("div", { class: "grid" },
      tile("Buy windows (avg dips)", windowsList(d.buy_windows)),
      tile("Sell windows (avg peaks)", windowsList(d.sell_windows))),
  ].filter(Boolean);
}
