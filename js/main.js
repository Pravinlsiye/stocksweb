import { createApi } from "./api.js";
import { badge } from "./dom.js";
import { renderJob } from "./components/report.js";

const $ = (id) => document.getElementById(id);
const POLL_MS = 3000;
const DEFAULT_URL = location.protocol.startsWith("http") ? location.origin : "http://129.225.79.63:8000";
const STORE = { url: "stockapi.url", key: "stockapi.key" };

const api = createApi(() => ({ url: $("apiUrl").value, key: $("apiKey").value }));
let symbols = new Set();
let connected = false;

function setConn(state, text) {
  $("conn").className = state;
  $("conn").textContent = text;
}

function hint(id, text, kind = "") {
  $(id).className = `hint ${kind}`;
  $(id).textContent = text;
}

function updateButtons() {
  $("run").disabled = !connected;
  $("add").disabled = !connected;
}

async function connect() {
  localStorage.setItem(STORE.url, $("apiUrl").value.trim());
  localStorage.setItem(STORE.key, $("apiKey").value);
  setConn("", "connecting...");
  try {
    const list = await api("/symbols");
    symbols = new Set(list);
    $("symbolList").replaceChildren(...list.map((s) => new Option(s)));
    connected = true;
    setConn("ok", `connected · ${list.length} stocks`);
    $("settings").open = false;
    hint("runHint", "");
  } catch (error) {
    connected = false;
    setConn("bad", "not connected");
    $("settings").open = true;
    hint("runHint", `Could not connect: ${error.message}`, "bad");
  }
  updateButtons();
}

async function waitForJob(id, startedAt) {
  for (;;) {
    const job = await api(`/jobs/${id}`);
    if (job.status === "succeeded" || job.status === "failed") return job;
    const seconds = Math.round((Date.now() - startedAt) / 1000);
    $("runStatus").replaceChildren(badge("run", `${job.status} · ${seconds}s`));
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
  }
}

async function runAnalysis() {
  const symbol = $("symbol").value.trim().toUpperCase();
  if (!symbols.has(symbol)) {
    hint("runHint", `"${symbol}" is not in the list. Add it below first.`, "bad");
    return;
  }
  hint("runHint", "");
  $("results").replaceChildren();
  $("run").disabled = true;
  const startedAt = Date.now();
  try {
    const accepted = await api("/jobs", { method: "POST", body: JSON.stringify({ type: $("type").value, symbol }) });
    $("runStatus").replaceChildren(badge("run", "queued"));
    const job = await waitForJob(accepted.id, startedAt);
    const seconds = Math.round((Date.now() - startedAt) / 1000);
    $("runStatus").replaceChildren(
      job.status === "succeeded" ? badge("up", `done in ${seconds}s`) : badge("down", `failed after ${seconds}s`));
    $("results").replaceChildren(...renderJob(job));
  } catch (error) {
    $("runStatus").replaceChildren(badge("down", "error"));
    hint("runHint", error.message, "bad");
  } finally {
    updateButtons();
  }
}

async function addStock() {
  const symbol = $("newSymbol").value.trim().toUpperCase();
  if (!symbol) {
    hint("addHint", "Enter a symbol first.", "bad");
    return;
  }
  $("add").disabled = true;
  hint("addHint", `Fetching ${symbol} from Yahoo Finance...`);
  try {
    const stock = await api("/stocks", { method: "POST", body: JSON.stringify({ symbol }) });
    symbols.add(stock.symbol);
    $("symbolList").append(new Option(stock.symbol));
    $("symbol").value = stock.symbol;
    hint("addHint", `Added ${stock.symbol}: ${stock.bars} bars, ${stock.first} to ${stock.last}.`, "ok");
    $("newSymbol").value = "";
  } catch (error) {
    if (error.status === 409) {
      symbols.add(symbol);
      $("symbol").value = symbol;
      hint("addHint", `${symbol} is already available and selected.`, "ok");
    } else {
      hint("addHint", error.message, "bad");
    }
  } finally {
    updateButtons();
  }
}

$("run").addEventListener("click", runAnalysis);
$("symbol").addEventListener("keydown", (event) => { if (event.key === "Enter" && connected) runAnalysis(); });
$("add").addEventListener("click", addStock);
$("connect").addEventListener("click", connect);
$("apiKey").addEventListener("keydown", (event) => { if (event.key === "Enter") connect(); });

$("apiUrl").value = localStorage.getItem(STORE.url) || DEFAULT_URL;
$("apiKey").value = localStorage.getItem(STORE.key) || "";
if ($("apiKey").value) connect();
else $("settings").open = true;
