// All data goes through textContent / append(string), never innerHTML.
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key === "class") node.className = value;
    else if (key === "style") node.style.cssText = value;
    else node.setAttribute(key, value);
  }
  for (const child of children.flat()) {
    if (child !== null && child !== undefined && child !== false) {
      node.append(child instanceof Node ? child : String(child));
    }
  }
  return node;
}

export const isNum = (v) => typeof v === "number" && Number.isFinite(v);
export const num = (v, d = 2) => (isNum(v) ? v.toLocaleString("en-IN", { minimumFractionDigits: d, maximumFractionDigits: d }) : "–");
export const pct = (v, d = 2) => (isNum(v) ? `${v > 0 ? "+" : ""}${v.toFixed(d)}%` : "–");
export const tone = (v) => (isNum(v) ? (v > 0 ? "up" : v < 0 ? "down" : "") : "");
export const signed = (v, d = 2) => el("span", { class: tone(v) }, pct(v, d));
export const directionTone = (text) =>
  /BULL|LONG|UP|STRONGER/.test(text || "") ? "up" : /BEAR|SHORT|DOWN|WEAKER/.test(text || "") ? "down" : "";

export function kv(pairs) {
  return el("dl", { class: "kv" }, pairs.filter(Boolean).flatMap(([k, v]) => [el("dt", {}, k), el("dd", {}, v)]));
}

export function tile(title, ...content) {
  return el("div", { class: "tile" }, el("h3", {}, title), ...content);
}

export function table(headers, rows) {
  return el("table", {},
    el("thead", {}, el("tr", {}, headers.map((h) => el("th", {}, h)))),
    el("tbody", {}, rows.map((r) => el("tr", {}, r.map((c) => el("td", {}, c))))));
}

export function badge(kind, text) {
  return el("span", { class: `badge ${kind}` }, text);
}

export function metric(label, value) {
  return el("div", {}, el("div", { class: "muted" }, label), el("div", { class: "big" }, value));
}
