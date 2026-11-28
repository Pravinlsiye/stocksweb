import { createSignal } from "solid-js";
import { GoogleGenAI } from "@google/genai";
import { apiRequest } from "../api";

const POLL_MS = 3000;

export function createStocksState() {
  const [key, setKey] = createSignal("");
  const [showKey, setShowKey] = createSignal(false);
  const [geminiKey, setGeminiKey] = createSignal("");
  const [showGeminiKey, setShowGeminiKey] = createSignal(false);
  const [geminiModel, setGeminiModel] = createSignal("gemini-4-hydrogen");
  const [connected, setConnected] = createSignal(false);
  const [symbols, setSymbols] = createSignal([]);
  const [symbol, setSymbol] = createSignal("");
  const [analysisType, setAnalysisType] = createSignal("intraday");
  const [newSymbol, setNewSymbol] = createSignal("");
  const [runStatus, setRunStatus] = createSignal("");
  const [runStatusTone, setRunStatusTone] = createSignal("");
  const [runHint, setRunHint] = createSignal("Connect in Settings to run analysis.");
  const [runHintTone, setRunHintTone] = createSignal("bad");
  const [addHint, setAddHint] = createSignal("");
  const [addHintTone, setAddHintTone] = createSignal("");
  const [settingsHint, setSettingsHint] = createSignal("");
  const [settingsHintTone, setSettingsHintTone] = createSignal("");
  const [jobs, setJobs] = createSignal([]);
  const [jobResults, setJobResults] = createSignal([]);
  const [jobError, setJobError] = createSignal("");
  const [aiQuestion, setAiQuestion] = createSignal("");
  const [aiAnswer, setAiAnswer] = createSignal("");
  const [aiSources, setAiSources] = createSignal([]);
  const [aiError, setAiError] = createSignal("");
  const [aiLoading, setAiLoading] = createSignal(false);

  async function connect(event) {
    event?.preventDefault();
    if (!key().trim()) {
      setSettingsHint("Enter the Stocks API key.");
      setSettingsHintTone("bad");
      return false;
    }
    setSettingsHint("Checking the API endpoint...");
    setSettingsHintTone("");
    try {
      const list = await apiRequest(key().trim(), "/symbols");
      setSymbols(list);
      setConnected(true);
      setRunHint("");
      setSettingsHint("Connected.");
      setSettingsHintTone("ok");
      return true;
    } catch (error) {
      setConnected(false);
      setSettingsHint(`Could not connect: ${error.message}`);
      setSettingsHintTone("bad");
      return false;
    }
  }

  function disconnect() {
    setKey("");
    setShowKey(false);
    setGeminiKey("");
    setShowGeminiKey(false);
    setAiQuestion("");
    setAiAnswer("");
    setAiSources([]);
    setAiError("");
    setSymbols([]);
    setConnected(false);
    setJobs([]);
    setJobResults([]);
    setJobError("");
    setRunStatus("");
    setRunHint("Connect in Settings to run analysis.");
    setRunHintTone("bad");
    setSettingsHint("Disconnected.");
    setSettingsHintTone("");
  }

  async function refreshJobs() {
    if (!connected()) return [];
    try {
      const list = await apiRequest(key().trim(), "/jobs?limit=5");
      setJobs(list);
      return list;
    } catch (error) {
      setJobs([]);
      setSettingsHint(`Could not load jobs: ${error.message}`);
      setSettingsHintTone("bad");
      return [];
    }
  }

  async function openJob(jobId) {
    try {
      const job = await apiRequest(key().trim(), `/jobs/${jobId}`);
      setSymbol(job.symbol);
      setAnalysisType(job.type);
      setRunStatus(job.status);
      setRunStatusTone(job.status === "succeeded" ? "up" : job.status === "failed" ? "down" : "run");
      setJobError(job.error || "");
      setJobResults(job.results || []);
      setAiAnswer("");
      setAiSources([]);
      setAiError("");
      return true;
    } catch (error) {
      setRunHint(`Could not load job: ${error.message}`);
      setRunHintTone("bad");
      return false;
    }
  }

  async function waitForJob(jobId, startedAt) {
    for (;;) {
      const job = await apiRequest(key().trim(), `/jobs/${jobId}`);
      if (job.status === "succeeded" || job.status === "failed") return job;
      const seconds = Math.round((Date.now() - startedAt) / 1000);
      setRunStatus(`${job.status} · ${seconds}s`);
      setRunStatusTone("run");
      await new Promise((resolve) => setTimeout(resolve, POLL_MS));
    }
  }

  async function runAnalysis(event) {
    event?.preventDefault();
    const normalized = symbol().trim().toUpperCase();
    if (!symbols().includes(normalized)) {
      setRunHint(`"${normalized || "Symbol"}" is not in the available list.`);
      setRunHintTone("bad");
      return;
    }
    setRunHint("");
    setJobResults([]);
    setJobError("");
    setAiAnswer("");
    setAiSources([]);
    setAiError("");
    setRunStatus("queued");
    setRunStatusTone("run");
    const startedAt = Date.now();
    try {
      const accepted = await apiRequest(key().trim(), "/jobs", {
        method: "POST",
        body: JSON.stringify({ type: analysisType(), symbol: normalized }),
      });
      const job = await waitForJob(accepted.id, startedAt);
      const seconds = Math.round((Date.now() - startedAt) / 1000);
      setRunStatus(job.status === "succeeded" ? `done in ${seconds}s` : `failed after ${seconds}s`);
      setRunStatusTone(job.status === "succeeded" ? "up" : "down");
      setJobError(job.error || "");
      setJobResults(job.results || []);
    } catch (error) {
      setRunStatus("error");
      setRunStatusTone("down");
      setRunHint(error.message);
      setRunHintTone("bad");
    }
  }

  async function addStock(event) {
    event?.preventDefault();
    const normalized = newSymbol().trim().toUpperCase();
    if (!normalized) {
      setAddHint("Enter an NSE symbol.");
      setAddHintTone("bad");
      return;
    }
    setAddHint(`Fetching ${normalized} from Yahoo Finance...`);
    setAddHintTone("");
    try {
      const stock = await apiRequest(key().trim(), "/stocks", {
        method: "POST",
        body: JSON.stringify({ symbol: normalized }),
      });
      setSymbols((current) => [...new Set([...current, stock.symbol])].sort());
      setSymbol(stock.symbol);
      setNewSymbol("");
      setAddHint(`Added ${stock.symbol}: ${stock.bars} bars, ${stock.first} to ${stock.last}.`);
      setAddHintTone("ok");
    } catch (error) {
      if (error.status === 409) {
        setSymbols((current) => [...new Set([...current, normalized])].sort());
        setSymbol(normalized);
        setAddHint(`${normalized} is already available and selected.`);
        setAddHintTone("ok");
      } else {
        setAddHint(error.message);
        setAddHintTone("bad");
      }
    }
  }

  async function refreshMarketData() {
    setRunHint("Starting market data refresh...");
    setRunHintTone("");
    try {
      const accepted = await apiRequest(key().trim(), "/refresh", { method: "POST" });
      const job = await waitForJob(accepted.id, Date.now());
      if (job.status === "succeeded") {
        const result = job.results?.[0]?.data;
        const updated = result?.updated?.length ?? 0;
        setRunHint(`Refresh complete · ${updated} symbols updated.`);
        setRunHintTone("ok");
      } else {
        setRunHint(`Refresh failed: ${job.error || "Unknown error"}`);
        setRunHintTone("bad");
      }
    } catch (error) {
      setRunHint(`Refresh failed: ${error.message}`);
      setRunHintTone("bad");
    }
  }

  function extractSources(interaction) {
    const sources = new Map();
    for (const step of interaction?.steps || []) {
      if (step.type !== "model_output") continue;
      for (const block of step.content || []) {
        for (const annotation of block.annotations || []) {
          if (annotation.type !== "url_citation") continue;
          const url = annotation.url || annotation.urlCitation?.url;
          const title = annotation.title || annotation.urlCitation?.title || url;
          if (url) sources.set(url, { url, title });
        }
      }
    }
    return [...sources.values()];
  }

  async function askGemini(event) {
    event?.preventDefault();
    const question = aiQuestion().trim();
    if (!geminiKey().trim()) {
      setAiError("Add a Gemini API key in Settings.");
      setAiAnswer("");
      setAiSources([]);
      return;
    }
    if (!jobResults().length) {
      setAiError("Run an analysis before asking Gemini.");
      setAiAnswer("");
      setAiSources([]);
      return;
    }
    if (!question) {
      setAiError("Enter a question about the stock response.");
      setAiAnswer("");
      setAiSources([]);
      return;
    }
    setAiLoading(true);
    setAiError("");
    setAiAnswer("");
    setAiSources([]);
    try {
      const ai = new GoogleGenAI({ apiKey: geminiKey().trim() });
      const context = JSON.stringify({
        symbol: symbol(),
        analysis_type: analysisType(),
        results: jobResults(),
      }, null, 2).slice(0, 12000);
      const prompt = [
        "You are an educational market-analysis assistant.",
        "Use only the supplied stock-analysis response and current Google Search results.",
        "Search for the latest relevant news for the exact stock or company.",
        "Clearly separate: key interpretation, latest news, bullish evidence, bearish evidence, market-impact assessment, risks, and what would invalidate the view.",
        "Label headline reactions as speculative and do not invent facts or certainty.",
        "Do not guarantee a trade outcome. State that this is not personalized financial advice.",
        "Keep the answer concise and practical.",
        "",
        "Stock-analysis response:",
        context,
        "",
        "User question:",
        question,
      ].join("\n");
      const interaction = await ai.interactions.create({
        model: geminiModel().trim(),
        input: prompt,
        tools: [{ type: "google_search" }],
      });
      const answer = interaction.output_text
        || interaction.outputs?.map((output) => output.text || "").filter(Boolean).join("\n")
        || "Gemini returned no text response.";
      setAiAnswer(answer);
      setAiSources(extractSources(interaction));
    } catch (error) {
      setAiError(error instanceof Error ? error.message : "Gemini request failed.");
    } finally {
      setAiLoading(false);
    }
  }

  return {
    key, setKey, showKey, setShowKey,
    geminiKey, setGeminiKey, showGeminiKey, setShowGeminiKey,
    geminiModel, setGeminiModel,
    aiQuestion, setAiQuestion, aiAnswer, aiSources, aiError, aiLoading,
    connected, symbols, symbol, setSymbol, analysisType, setAnalysisType,
    newSymbol, setNewSymbol, runStatus, runStatusTone, runHint, runHintTone,
    addHint, addHintTone, settingsHint, settingsHintTone,
    jobs, jobResults, jobError,
    connect, disconnect, refreshJobs, openJob, runAnalysis, addStock,
    refreshMarketData, askGemini, openActivityPlaceholder: true,
  };
}
