import { createApi } from "./api.js";
import { badge } from "./dom.js";
import { renderJob } from "./components/report.js";

const $ = (id) => document.getElementById(id);
const POLL_MS = 3000;
const API_URL = "https://api.y2ksaas.com";

const api = createApi(() => ({ url: API_URL, key: $("apiKey").value }));
let symbols = new Set();
let connected = false;

function setConn(state, text) {
  $("conn").className = state;
  $("connText").textContent = text;
}

function hint(id, text, kind = "") {
  $(id).className = `hint ${kind}`;
  $(id).textContent = text;
}

function updateButtons() {
  $("run").disabled = !connected;
  $("add").disabled = !connected;
  $("refresh").disabled = !connected;
}

async function connect() {
  if (!$("apiKey").value.trim()) {
    hint("settingsHint", "Enter the API key.", "bad");
    return;
  }

  setConn("", "connecting...");
  hint("settingsHint", "Checking the API endpoint...");
  try {
    const list = await api("/symbols");
    symbols = new Set(list);
    $("symbolList").replaceChildren(...list.map((s) => new Option(s)));
    connected = true;
    setConn("ok", `connected · ${list.length} stocks`);
    $("symbolCount").textContent = `${list.length} symbols`;
    hint("settingsHint", "Connected.", "ok");
    hint("runHint", "");
    $("settingsDialog").close();
  } catch (error) {
    connected = false;
    setConn("bad", "not connected");
    $("symbolCount").textContent = "0 symbols";
    hint("settingsHint", `Could not connect: ${error.message}`, "bad");
  }
  updateButtons();
}

function disconnect() {
  $("apiKey").value = "";
  $("apiKey").type = "password";
  $("showKey").textContent = "Show";
  symbols = new Set();
  connected = false;
  $("symbolList").replaceChildren();
  $("symbolCount").textContent = "0 symbols";
  setConn("bad", "Disconnected");
  hint("settingsHint", "Disconnected.");
  hint("runHint", "Connect in Settings to run analysis.", "bad");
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

async function refreshMarketData() {
  $("refresh").disabled = true;
  hint("runHint", "Starting market data refresh...");
  try {
    const accepted = await api("/refresh", { method: "POST" });
    const job = await waitForJob(accepted.id, Date.now());
    if (job.status === "succeeded") {
      const result = job.results?.[0]?.data;
      const updated = result?.updated?.length ?? 0;
      hint("runHint", `Refresh complete · ${updated} symbols updated.`, "ok");
    } else {
      hint("runHint", `Refresh failed: ${job.error || "Unknown error"}`, "bad");
    }
  } catch (error) {
    hint("runHint", `Refresh failed: ${error.message}`, "bad");
  } finally {
    updateButtons();
  }
}

$("run").addEventListener("click", runAnalysis);
$("symbol").addEventListener("keydown", (event) => { if (event.key === "Enter" && connected) runAnalysis(); });
$("addForm").addEventListener("submit", (event) => {
  event.preventDefault();
  addStock();
});
$("refresh").addEventListener("click", refreshMarketData);
$("connectionForm").addEventListener("submit", (event) => {
  event.preventDefault();
  connect();
});
$("settingsButton").addEventListener("click", () => $("settingsDialog").showModal());
$("closeSettings").addEventListener("click", () => $("settingsDialog").close());
$("disconnect").addEventListener("click", disconnect);
$("showKey").addEventListener("click", () => {
  const showing = $("apiKey").type === "text";
  $("apiKey").type = showing ? "password" : "text";
  $("showKey").textContent = showing ? "Show" : "Hide";
  $("showKey").setAttribute("aria-label", showing ? "Show API key" : "Hide API key");
});

$("settingsDialog").addEventListener("click", (event) => {
  if (event.target === $("settingsDialog")) $("settingsDialog").close();
});

setConn("", "Offline");
hint("runHint", "Connect in Settings to run analysis.", "bad");
$("settingsDialog").showModal();
