import { apiRequest } from "../api/stocksClient.js";
import { POLL_MS } from "./storage.js";

export function createJobActions(deps) {
  const {
    key,
    sessionSignal,
    symbol,
    symbols,
    analysisType,
    setAnalysisType,
    setSymbol,
    rememberSymbol,
    analyzing,
    setAnalyzing,
    isRefreshing,
    setIsRefreshing,
    setSyncNotice,
    setRunStatus,
    setRunStatusTone,
    setRunHint,
    setRunHintTone,
    showJob,
    setJobs,
    setJobsError,
    refreshCatalog,
    monitor,
    scanner,
  } = deps;

  let analysis;
  let latestJobs;
  function cancelAnalysis() {
    analysis?.abort();
    analysis = null;
    setAnalyzing(false);
  }

  async function refreshJobs() {
    const activeKey = key().trim();
    if (!activeKey) return [];
    const signal = sessionSignal();
    const request = Symbol();
    latestJobs = request;
    setJobsError("");
    try {
      let list;
      try {
        list = await apiRequest(activeKey, "/jobs?limit=15", { signal });
      } catch (error) {
        if (signal.aborted || request !== latestJobs) return [];
        if (error.status !== 400 && error.status !== 422) throw error;
        list = await apiRequest(activeKey, "/jobs?limit=5", { signal });
      }
      if (!signal.aborted && request === latestJobs) setJobs(list);
      return list;
    } catch (error) {
      if (signal.aborted || request !== latestJobs) return [];
      setJobsError(`Could not load jobs: ${error.message}`);
      return [];
    }
  }

  async function removeJob(jobId) {
    const signal = sessionSignal();
    setJobsError("");
    try {
      const removed = await apiRequest(key().trim(), `/jobs/${jobId}`, { method: "DELETE", signal });
      if (signal.aborted) return false;
      latestJobs = null;
      setJobs((current) => current.flatMap((item) => {
        if (item.id !== jobId) return [item];
        return item.status === "queued" && removed?.error === "cancelled by user" ? [removed] : [];
      }));
      return true;
    } catch (error) {
      if (signal.aborted) return false;
      setJobsError(`Could not remove job: ${error.message}`);
      return false;
    }
  }

  async function openJob(jobId) {
    cancelAnalysis();
    setJobsError("");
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
      setJobsError(`Could not load job: ${error.message}`);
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
      const isAnalysis = signal === analysis?.signal;
      if (prog && typeof prog.completed === "number" && prog.total > 0) {
        if (isAnalysis) setRunStatus(`${job.status} ${prog.completed}/${prog.total} (${prog.percent ?? 0}%)`);
        onProgress?.(prog, seconds);
      } else if (isAnalysis) {
        setRunStatus(`${job.status} (${seconds}s)`);
      }
      if (isAnalysis) setRunStatusTone("run");
      await new Promise((resolve) => {
        function finish() {
          clearTimeout(timer);
          signal.removeEventListener("abort", finish);
          resolve();
        }
        const timer = setTimeout(finish, POLL_MS);
        signal.addEventListener("abort", finish, { once: true });
      });
    }
  }

  async function runAnalysis(event) {
    event?.preventDefault();
    if (analysisType() === "scanner") {
      return scanner.startScannerLoop();
    }
    if (analysisType() === "monitor") {
      return monitor.startMonitorLoop();
    }
    if (analyzing()) return;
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
    setAnalyzing(true);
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
      if (!signal.aborted) setAnalyzing(false);
    }
  }

  async function refreshMarketData(targetSymbol) {
    if (isRefreshing()) return;
    const signal = sessionSignal();
    const scoped = typeof targetSymbol === "string" && targetSymbol.trim()
      ? targetSymbol.trim().toUpperCase()
      : null;
    setIsRefreshing(true);
    const notify = (text, tone = "") => setSyncNotice({ text, tone });
    notify(scoped ? `Refreshing ${scoped} 5m bars...` : "Refreshing all NSE symbols in background...");
    try {
      let job;
      if (scoped) {
        try {
          job = await apiRequest(
            key().trim(),
            `/stocks/${encodeURIComponent(scoped)}/refresh`,
            { method: "POST", signal },
          );
        } catch (directError) {
          if (signal.aborted) return;
          if (directError?.status !== 404 && directError?.status !== 405) {
            throw directError;
          }
          const accepted = await apiRequest(key().trim(), "/refresh", {
            method: "POST",
            signal,
            body: JSON.stringify({ symbol: scoped }),
          });
          job = await waitForJob(accepted.id, Date.now(), { signal });
        }
      } else {
        const accepted = await apiRequest(key().trim(), "/refresh", { method: "POST", signal });
        job = await waitForJob(accepted.id, Date.now(), {
          signal,
          onProgress: (prog, seconds) => {
            const cur = prog.current_symbol ? ` (${prog.current_symbol})` : "";
            notify(
              `Refreshing all NSE symbols: ${prog.completed}/${prog.total}${cur} - ${prog.updated ?? 0} updated (${seconds}s)...`,
            );
          },
        });
      }
      if (signal.aborted) return;
      if (job.status === "succeeded") {
        const result = job.results?.[0]?.data;
        const updated = result?.updated?.length ?? 0;
        const healed = result?.duplicates_healed ?? 0;
        const healedSuffix = healed > 0 ? `, ${healed} duplicate rows cleaned` : "";
        if (scoped) {
          const bars = result?.updated?.[0]?.new_bars ?? 0;
          notify(
            bars > 0
              ? `Updated ${scoped} (+${bars} new bars${healedSuffix}).`
              : `${scoped} is already up to date${healedSuffix}.`,
            "ok",
          );
        } else {
          notify(`Refresh complete (${updated} symbols updated${healedSuffix}).`, "ok");
        }
        void refreshCatalog();
        void refreshJobs();
      } else {
        notify(`Refresh failed: ${job.error || "Unknown error"}`, "bad");
      }
    } catch (error) {
      if (signal.aborted) return;
      notify(`Refresh failed: ${error.message}`, "bad");
    } finally {
      if (!signal.aborted) setIsRefreshing(false);
    }
  }

  return { refreshJobs, removeJob, openJob, runAnalysis, cancelAnalysis, refreshMarketData };
}
