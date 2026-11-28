import { el, isNum, num, signed, table } from "../dom.js";

export function levels(pivots, price, priceLabel = "LTP") {
  const items = Object.entries(pivots || {})
    .filter(([, v]) => isNum(v))
    .map(([k, v]) => ({ k, v, cls: /^R/.test(k) ? "r" : /^S/.test(k) ? "s" : "" }));
  if (isNum(price)) items.push({ k: priceLabel, v: price, cls: "ltp" });
  items.sort((a, b) => b.v - a.v);
  return el("div", { class: "levels" }, items.map((i) => el("span", { class: `level ${i.cls}` }, `${i.k} ${num(i.v)}`)));
}

export function windowsList(items) {
  return items && items.length
    ? table(["Time", "Avg cum %"], items.map((w) => [w.time, signed(w.cum_pct, 3)]))
    : el("p", { class: "muted" }, "None found.");
}
