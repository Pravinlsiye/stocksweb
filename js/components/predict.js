import { directionTone, el, kv, metric, num, signed, table, tile } from "../dom.js";
import { levels } from "./common.js";
import { pathChart } from "./pathChart.js";

function outlook(d) {
  const o = d.outlook;
  if (!o) return el("div", { class: "verdict" }, metric(`${d.target_day} ${d.target_date || ""}`, "No matching history"));
  return el("div", { class: `verdict ${directionTone(o.direction)}` },
    metric(`${d.target_day} ${d.target_date || ""}`, o.direction),
    metric("Confidence", o.confidence),
    metric("Up rate", `${o.up_rate_pct}%`),
    el("div", { class: "verdict-end muted small" },
      `${o.basis === "recent_3m" ? "Recent 3M" : "All-time"}, N=${o.n}, z=${o.z}`, el("br"),
      "Avg change ", signed(o.avg_chg_pct, 3), " · avg gap ", signed(o.avg_gap_pct, 3)));
}

function categoryRow(label, s) {
  return s
    ? [label, s.n, signed(s.avg_gap_pct, 3), signed(s.avg_chg_pct, 3), `${s.up_rate_pct}%`, signed(s.best_pct), signed(s.worst_pct)]
    : [label, "–", "–", "–", "–", "–", "–"];
}

function prevSession(prev) {
  return tile(`${prev.day} ${prev.date} close`, kv([
    ["Open / Close", `${num(prev.open)} / ${num(prev.close)}`],
    ["High / Low", `${num(prev.high)} / ${num(prev.low)}`],
    ["Change", signed(prev.chg_pct)],
    ["Range", `${num(prev.range_pts)} pts`],
  ]));
}

function recentPairs(d) {
  if (!d.recent_pairs.length) return null;
  return tile(`Recent ${d.prev_session.day} → ${d.target_day} pairs`,
    table(["Prev date", "Prev %", "Prev close", "Open", "Gap", "Close", "Day %", "Range"],
      d.recent_pairs.map((p) => [
        p.prev_date, signed(p.prev_chg_pct), num(p.prev_close), num(p.next_open),
        signed(p.gap_pct), num(p.next_close), signed(p.next_chg_pct), `${num(p.next_range_pct)}%`,
      ])));
}

export function renderPredict(d) {
  const prev = d.prev_session;
  const cat = d.category;
  return [
    outlook(d),
    d.notes.length ? el("ul", { class: "notes" }, d.notes.map((n) => el("li", {}, n))) : null,
    el("div", { class: "grid" }, prevSession(prev), tile(`${d.target_day} levels (pivots)`, levels(d.pivots, prev.close, "Close"))),
    tile(`After ${cat.label}`, table(["", "N", "Avg gap", "Avg chg", "Up rate", "Best", "Worst"],
      [categoryRow("All-time", cat.all_time), categoryRow("Recent 3M", cat.recent_3m)])),
    recentPairs(d),
    tile(`Recent ${d.target_day} intraday path`, pathChart([{ label: "Recent 3M", points: d.path, color: "#1d4ed8" }])),
  ].filter(Boolean);
}
