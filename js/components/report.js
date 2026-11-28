import { el } from "../dom.js";
import { renderIntraday } from "./intraday.js";
import { renderPattern } from "./pattern.js";
import { renderPredict } from "./predict.js";

const RENDERERS = { intraday: renderIntraday, pattern: renderPattern, predict: renderPredict };
const TITLES = { intraday: "Intraday call", pattern: "Weekday pattern", predict: "Next-day prediction" };

function renderResult(result) {
  const data = result.data;
  const render = data && RENDERERS[data.kind];
  const ok = result.exit_code === 0 && render;
  // `output` is the pre-JSON job format still present in old job files.
  const log = result.log ?? result.output ?? "";
  let body;
  try {
    body = ok ? render(data) : [el("div", { class: "error-box" }, log || "(no output)")];
  } catch (error) {
    body = [el("div", { class: "error-box" }, `Could not display this report: ${error.message}`)];
  }
  if (ok && log.trim()) {
    body.push(el("details", { class: "log" }, el("summary", {}, "Script log"), el("pre", {}, log)));
  }
  return el("article", { class: "report" },
    el("div", { class: "report-head" },
      el("strong", {}, ok ? `${TITLES[data.kind]} · ${data.symbol}` : result.script),
      el("span", { class: "muted small" }, ok ? `${result.script} · ${data.generated_at}` : `exit ${result.exit_code}`)),
    el("div", { class: "report-body" }, body));
}

export function renderJob(job) {
  const error = job.error ? [el("div", { class: "error-box" }, `Analysis failed: ${job.error}`)] : [];
  return [...error, ...job.results.map(renderResult)];
}
