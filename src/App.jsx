import { For, Show, createSignal, onMount } from "solid-js";
import { apiRequest } from "./api";
import JobReports from "./components/JobReports";

const API_URL = "https://api.y2ksaas.com";
const POLL_MS = 3000;

function formatJobTime(job) {
  const value = job.finished_at || job.started_at || job.created_at;
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

function formatDuration(seconds) {
  if (!Number.isFinite(seconds)) return "";
  if (seconds < 60) return `${seconds}s`;
  return `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
}

export default function App() {
  const [key, setKey] = createSignal("");
  const [showKey, setShowKey] = createSignal(false);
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

  let settingsDialog;
  let activityDialog;

  onMount(() => settingsDialog.showModal());

  async function connect(event) {
    event?.preventDefault();
    if (!key().trim()) {
      setSettingsHint("Enter the API key.");
      setSettingsHintTone("bad");
      return;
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
      settingsDialog.close();
    } catch (error) {
      setConnected(false);
      setSettingsHint(`Could not connect: ${error.message}`);
      setSettingsHintTone("bad");
    }
  }

  function disconnect() {
    setKey("");
    setShowKey(false);
    setSymbols([]);
    setConnected(false);
    setJobs([]);
    setRunStatus("");
    setRunHint("Connect in Settings to run analysis.");
    setRunHintTone("bad");
    setSettingsHint("Disconnected.");
    setSettingsHintTone("");
  }

  async function refreshJobs() {
    if (!connected()) return;
    try {
      const list = await apiRequest(key().trim(), "/jobs?limit=5");
      setJobs(list);
    } catch (error) {
      setJobs([]);
      setSettingsHint(`Could not load jobs: ${error.message}`);
      setSettingsHintTone("bad");
    }
  }

  async function openActivity() {
    if (!connected()) return;
    activityDialog.showModal();
    await refreshJobs();
  }

  async function openJob(jobId) {
    try {
      const job = await apiRequest(key().trim(), `/jobs/${jobId}`);
      setRunStatus(job.status);
      setRunStatusTone(job.status === "succeeded" ? "up" : job.status === "failed" ? "down" : "run");
      setJobError(job.error || "");
      setJobResults(job.results || []);
      activityDialog.close();
    } catch (error) {
      setRunHint(`Could not load job: ${error.message}`);
      setRunHintTone("bad");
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

  return (
    <>
      <header class="app-header">
        <div class="brand">
          <span class="brand-mark" aria-hidden="true">S</span>
          <div>
            <span class="brand-name">Stocks Analysis</span>
            <span class="brand-subtitle">Market workstation</span>
          </div>
        </div>
        <div class="header-actions">
          <span class={`connection-status ${connected() ? "ok" : "bad"}`}>
            <span class="status-dot" aria-hidden="true" />
            {connected() ? `Connected · ${symbols().length} stocks` : "Offline"}
          </span>
          <button class="icon-button" type="button" onClick={openActivity} disabled={!connected()}>
            Activity
          </button>
          <button class="icon-button" type="button" onClick={() => settingsDialog.showModal()}>
            Settings
          </button>
        </div>
      </header>

      <main class="workspace">
        <section class="workspace-heading">
          <div>
            <p class="eyebrow">Analysis workspace</p>
            <h1>Market signals</h1>
          </div>
          <button class="button secondary-button" type="button" disabled={!connected()} onClick={refreshMarketData}>
            Refresh market data
          </button>
        </section>

        <div class="workspace-grid">
          <section class="analysis-panel">
            <div class="section-heading">
              <div>
                <p class="section-kicker">Run</p>
                <h2>Analysis</h2>
              </div>
              <span class="symbol-count">{symbols().length} symbols</span>
            </div>
            <form class="analysis-controls" onSubmit={runAnalysis}>
              <div class="field">
                <label for="symbol">Stock</label>
                <input
                  id="symbol"
                  list="symbolList"
                  value={symbol()}
                  onInput={(event) => setSymbol(event.currentTarget.value.toUpperCase())}
                  placeholder="e.g. ADANIGREEN"
                  autocomplete="off"
                />
                <datalist id="symbolList">
                  <For each={symbols()}>{(item) => <option value={item} />}</For>
                </datalist>
              </div>
              <div class="field narrow">
                <label for="type">Analysis type</label>
                <select id="type" value={analysisType()} onChange={(event) => setAnalysisType(event.currentTarget.value)}>
                  <option value="intraday">Intraday call</option>
                  <option value="predict">Predict next trading day</option>
                </select>
              </div>
              <button class="button primary-button run-button" type="submit" disabled={!connected()}>
                Run analysis
              </button>
            </form>
            <div class={`hint ${runHintTone()}`} aria-live="polite">{runHint()}</div>
            <Show when={runStatus()}>
              <span class={`badge ${runStatusTone()}`}>{runStatus()}</span>
            </Show>
          </section>

          <aside class="add-panel">
            <div class="section-heading compact">
              <div>
                <p class="section-kicker">Data</p>
                <h2>Add stock</h2>
              </div>
            </div>
            <p class="panel-copy">Add an NSE symbol and download 60 days of 5-minute history.</p>
            <form class="add-form" onSubmit={addStock}>
              <div class="field">
                <label for="newSymbol">NSE symbol</label>
                <input
                  id="newSymbol"
                  value={newSymbol()}
                  onInput={(event) => setNewSymbol(event.currentTarget.value.toUpperCase())}
                  placeholder="e.g. NYKAA"
                  autocomplete="off"
                />
              </div>
              <button class="button secondary-button" type="submit" disabled={!connected()}>
                Fetch 60 days
              </button>
            </form>
            <div class={`hint ${addHintTone()}`} aria-live="polite">{addHint()}</div>
          </aside>
        </div>

        <section class="results-section">
          <div class="section-heading">
            <div>
              <p class="section-kicker">Output</p>
              <h2>Results</h2>
            </div>
          </div>
          <Show
            when={jobResults().length || jobError()}
            fallback={
              <div class="results-empty">
                <div class="empty-state">
                  <span class="empty-mark" aria-hidden="true">—</span>
                  <p>Run an analysis to view the result.</p>
                </div>
              </div>
            }
          >
            <JobReports results={jobResults()} error={jobError()} />
          </Show>
        </section>
      </main>

      <dialog class="settings-dialog" ref={settingsDialog}>
        <form class="settings-sheet" onSubmit={connect}>
          <div class="settings-header">
            <div>
              <p class="section-kicker">Workspace</p>
              <h2>Settings</h2>
            </div>
            <button class="close-button" type="button" aria-label="Close settings" onClick={() => settingsDialog.close()}>
              ×
            </button>
          </div>
          <div class="settings-content">
            <div class="endpoint-row">
              <span>API endpoint</span>
              <code>api.y2ksaas.com</code>
            </div>
            <div class="field">
              <label for="apiKey">API key</label>
              <div class="secret-control">
                <input
                  id="apiKey"
                  type={showKey() ? "text" : "password"}
                  value={key()}
                  onInput={(event) => setKey(event.currentTarget.value)}
                  autocomplete="current-password"
                  placeholder="Enter API key"
                />
                <button
                  class="show-key-button"
                  type="button"
                  onClick={() => setShowKey((value) => !value)}
                >
                  {showKey() ? "Hide" : "Show"}
                </button>
              </div>
            </div>
            <p class="key-note">The key stays only in this browser tab and is never stored by the app.</p>
            <div class={`settings-feedback hint ${settingsHintTone()}`}>{settingsHint()}</div>
          </div>
          <div class="settings-footer">
            <button class="button text-button" type="button" onClick={disconnect}>Disconnect</button>
            <button class="button primary-button" type="submit">Connect</button>
          </div>
        </form>
      </dialog>

      <dialog class="activity-dialog" ref={activityDialog}>
        <section class="activity-sheet">
          <div class="activity-header">
            <div>
              <p class="section-kicker">Activity</p>
              <h2>Recent jobs & queue</h2>
            </div>
            <div class="activity-actions">
              <button class="button secondary-button jobs-refresh" type="button" onClick={refreshJobs}>
                Refresh
              </button>
              <button class="close-button" type="button" aria-label="Close activity" onClick={() => activityDialog.close()}>
                ×
              </button>
            </div>
          </div>
          <div class="jobs-list">
            <Show
              when={jobs().length}
              fallback={<div class="jobs-empty">No recent jobs.</div>}
            >
              <For each={jobs()}>
                {(job) => (
                  <button class={`job-row ${job.status}`} type="button" onClick={() => openJob(job.id)}>
                    <span class="job-status">
                      <span class={`job-status-dot ${job.status}`} aria-hidden="true" />
                      {job.status === "queued"
                        ? "Queued"
                        : job.status === "running"
                          ? "Running"
                          : job.status === "succeeded"
                            ? "Succeeded"
                            : "Failed"}
                    </span>
                    <span class="job-main">
                      <strong>{job.symbol}</strong>
                      <span class="muted">{job.type}</span>
                    </span>
                    <span class="job-time">
                      {formatJobTime(job)}
                      <Show when={job.duration_seconds !== null && job.duration_seconds !== undefined}>
                        <span class="job-duration">{formatDuration(job.duration_seconds)}</span>
                      </Show>
                    </span>
                  </button>
                )}
              </For>
            </Show>
          </div>
        </section>
      </dialog>
    </>
  );
}
