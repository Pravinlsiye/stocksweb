import { el, pct } from "../dom.js";

const SVG_NS = "http://www.w3.org/2000/svg";
const W = 600;
const H = 150;
const PAD = 8;

// series: [{ label, color, points: { "HH:MM": cumPct } }]
export function pathChart(series) {
  const live = series.filter((s) => s.points && Object.keys(s.points).length);
  if (!live.length) return el("p", { class: "muted" }, "No intraday path.");

  const times = [...new Set(live.flatMap((s) => Object.keys(s.points)))].sort();
  const values = live.flatMap((s) => Object.values(s.points)).concat(0);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const x = (t) => PAD + (times.indexOf(t) / Math.max(times.length - 1, 1)) * (W - 2 * PAD);
  const y = (v) => PAD + ((max - v) / span) * (H - 2 * PAD);

  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  svg.setAttribute("preserveAspectRatio", "none");
  const draw = (tag, attrs) => {
    const node = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    svg.append(node);
  };

  draw("line", { x1: PAD, x2: W - PAD, y1: y(0), y2: y(0), stroke: "#cbd5e1", "stroke-dasharray": "4 4" });
  // Reverse so the first (primary) series is painted last, on top.
  for (const s of [...live].reverse()) {
    const points = Object.entries(s.points)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([t, v]) => `${x(t)},${y(v)}`)
      .join(" ");
    draw("polyline", { points, fill: "none", stroke: s.color, "stroke-width": 2, "vector-effect": "non-scaling-stroke" });
  }

  return el("div", { class: "chart" }, svg,
    el("div", { class: "legend" },
      live.map((s) => el("span", { style: `--c: ${s.color}` }, s.label)),
      el("span", { class: "legend-range" }, `${times[0]} – ${times[times.length - 1]}  ·  range ${pct(min)} to ${pct(max)}`)));
}
