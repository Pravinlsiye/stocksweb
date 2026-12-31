import { apiRequest } from "../api/stocksClient.js";
import { POLL_MS } from "./storage.js";

export function createJobActions(deps) {
  const {
    key,
    symbol,
    symbols,
    analysisType,
    setAnalysisType,
    setSymbol,
    rememberSymbol,
    isRunning,
    setIsRunning,
    isRefreshing,
    setIsRefreshing,
    setRunStatus,
    setRunStatusTone,
    setRunHint,
    setRunHintTone,
    showJob,
    setJobs,
    setSettingsHint,
    setSettingsHintTone,
    refreshCatalog,
    monitor,
    scanner,
  } = deps;

  let analysis;
  function cancelAnalysis() {
    analysis?.abort();
    analysis = null;
    setIsRunning(false);
  }

  async function refreshJobs(apiKeyOverride) {
    const activeKey = typeof apiKeyOverride === "string" ? apiKeyOverride : key().trim();
    if (!activeKey) return [];
    try {
      const list = await apiRequest(activeKey, "/jobs?limit=15");
      setJobs(list);
      return list;
    } catch {
      try {
        const fallback = await apiRequest(activeKey, "/jobs?limit=5");
        setJobs(fallback);
        return fallback;
      } catch (error) {
        setJobs([]);
        setSettingsHint(`Could not load jobs: ${error.message}`);
        setSettingsHintTone("bad");
        return [];
      }
    }
  }

  async function removeJob(jobId) {
    try {
      await apiRequest(key().trim(), `/jobs/${jobId}`, { method: "DELETE" });
      setJobs((current) => current.filter((item) => item.id !== jobId));
      return true;
    } catch (error) {
      setRunHint(`Could not remove job: ${error.message}`);
      setRunHintTone("bad");
      return false;
    }
  }

  async function openJob(jobId) {
    cancelAnalysis();
    analysis = new AbortController();
    const { signal } = analysis;
    try {
      const job = await apiRequest(key().trim(), `/jobs/${jobId}`, { signal });
      if (signal.aborted) return false;
      monitor.stopMonitorLoop();
      scanner.stopScannerLoop();
      if (job.symbol && job.symbol !== "ALL") setSymbol(job.symbol);
      if (job.type === "intraday" || job.type === "predict" || job.type === "nextbar") {
        setAnalysisType(job.type);
      } else {
        setAnalysisType("intraday");
      }
      setRunHint("");
      setRunStatus(job.status);
      setRunStatusTone(job.status === "succeeded" ? "up" : job.status === "failed" ? "down" : "run");
      showJob(job);
      return true;
    } catch (error) {
      if (signal.aborted) return false;
      setRunHint(`Could not load job: ${error.message}`);
      setRunHintTone("bad");
      return false;
    }
  }

  async function waitForJob(jobId, startedAt, options = {}) {
    const { onProgress, signal } = options;
    for (;;) {
      signal?.throwIfAborted();
      const job = await apiRequest(key().trim(), `/jobs/${jobId}`, { signal });
      signal?.throwIfAborted();
      if (job.status === "succeeded" || job.status === "failed") return job;
      const seconds = Math.round((Date.now() - startedAt) / 1000);
      const prog = job.progress;
      if (prog && typeof prog.completed === "number" && prog.total > 0) {
        if (signal) setRunStatus(`${job.status} ${prog.completed}/${prog.total} (${prog.percent ?? 0}%)`);
        onProgress?.(prog, seconds);
      } else if (signal) {
        setRunStatus(`${job.status} (${seconds}s)`);
      }
      if (signal) setRunStatusTone("run");
      await new Promise((resolve) => setTimeout(resolve, POLL_MS));
    }
  }

  async function runAnalysis(event) {
    event?.preventDefault();
    if (analysisType() === "scanner") {
      monitor.stopMonitorLoop();
      await scanner.startScannerLoop();
      return;
    }
    if (analysisType() === "monitor") {
      scanner.stopScannerLoop();
      await monitor.startMonitorLoop();
      return;
    }
    if (isRunning()) return;
    const normalized = symbol().trim().toUpperCase();
    if (!symbols().includes(normalized)) {
      setRunHint(`"${normalized || "Symbol"}" is not in the available list.`);
      setRunHintTone("bad");
      return;
    }
    rememberSymbol(normalized);
    analysis?.abort();
    analysis = new AbortController();
    const { signal } = analysis;
    const body = JSON.stringify({ type: analysisType(), symbol: normalized });
    setRunHint("");
    setIsRunning(true);
    setRunStatus("analyzing");
    setRunStatusTone("run");
    const startedAt = Date.now();
    try {
      let job;
      try {
        job = await apiRequest(key().trim(), "/analyze", {
          method: "POST", body, signal,
        });
      } catch (directError) {
        if (signal.aborted) return;
        if (directError?.status !== 404 && directError?.status !== 405) {
          throw directError;
        }
        setRunStatus("queued");
        const accepted = await apiRequest(key().trim(), "/jobs", {
          method: "POST", body, signal,
        });
        job = await waitForJob(accepted.id, startedAt, { signal });
      }
      if (signal.aborted) return;
      const elapsedSec = ((Date.now() - startedAt) / 1000).toFixed(1);
      setRunStatus(
        job.status === "succeeded"
          ? `Completed in ${elapsedSec}s`
          : `Failed after ${elapsedSec}s`,
      );
      setRunStatusTone(job.status === "succeeded" ? "up" : "down");
      showJob(job);
      void refreshJobs();
    } catch (error) {
      if (signal.aborted) return;
      setRunStatus("error");
      setRunStatusTone("down");
      setRunHint(error.message);
      setRunHintTone("bad");
    } finally {
      if (!signal.aborted) setIsRunning(false);
    }
  }

  async function refreshMarketData(targetSymbol) {
    if (isRefreshing()) return;
    const scoped = typeof targetSymbol === "string" && targetSymbol.trim()
      ? targetSymbol.trim().toUpperCase()
      : null;
    setIsRefreshing(true);
    setRunHint(scoped ? `Refreshing ${scoped} 5m bars...` : "Refreshing all NSE symbols in background...");
    setRunHintTone("");
    try {
      let job;
      if (scoped) {
        try {
          job = await apiRequest(
            key().trim(),
            `/stocks/${encodeURIComponent(scoped)}/refresh`,
            { method: "POST" },
          );
        } catch (directError) {
          if (directError?.status !== 404 && directError?.status !== 405) {
            throw directError;
          }
          const accepted = await apiRequest(key().trim(), "/refresh", {
            method: "POST",
            body: JSON.stringify({ symbol: scoped }),
          });
          job = await waitForJob(accepted.id, Date.now());
        }
      } else {
        const accepted = await apiRequest(key().trim(), "/refresh", { method: "POST" });
        job = await waitForJob(accepted.id, Date.now(), {
          onProgress: (prog, seconds) => {
            const cur = prog.current_symbol ? ` (${prog.current_symbol})` : "";
            setRunHint(
              `Refreshing all NSE symbols: ${prog.completed}/${prog.total}${cur} - ${prog.updated ?? 0} updated (${seconds}s)...`,
            );
          },
        });
      }
      if (job.status === "succeeded") {
        const result = job.results?.[0]?.data;
        const updated = result?.updated?.length ?? 0;
        const healed = result?.duplicates_healed ?? 0;
        const healedSuffix = healed > 0 ? `, ${healed} duplicate rows cleaned` : "";
        if (scoped) {
          const bars = result?.updated?.[0]?.new_bars ?? 0;
          setRunHint(
            bars > 0
              ? `Updated ${scoped} (+${bars} new bars${healedSuffix}).`
              : `${scoped} is already up to date${healedSuffix}.`,
          );
        } else {
          setRunHint(`Refresh complete (${updated} symbols updated${healedSuffix}).`);
        }
        setRunHintTone("ok");
        void refreshCatalog();
        void refreshJobs();
      } else {
        setRunHint(`Refresh failed: ${job.error || "Unknown error"}`);
        setRunHintTone("bad");
      }
    } catch (error) {
      setRunHint(`Refresh failed: ${error.message}`);
      setRunHintTone("bad");
    } finally {
      setIsRefreshing(false);
    }
  }

  return { refreshJobs, removeJob, openJob, runAnalysis, cancelAnalysis, refreshMarketData };
}
