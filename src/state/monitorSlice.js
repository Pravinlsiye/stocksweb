import { createMemo, createSignal } from "solid-js";
import { apiRequest } from "../api/stocksClient.js";
import { isUrgentMonitorAction, monitorActionTone, num } from "../utils/format.js";
import {
  DEFAULT_DOCUMENT_TITLE,
  DEFAULT_MONITOR_INTERVAL_SEC,
  MONITOR_SOUND_STORAGE,
  TRACKED_POSITIONS_STORAGE,
  readJsonObject,
  readStoredValue,
  writeJsonObject,
  writeStoredValue,
} from "./storage.js";

function playMonitorChime(alertTone) {
  try {
    const AudioCtx = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const freqs = alertTone === "down" ? [620, 440] : [540, 720];
    freqs.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + idx * 0.12);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.12);
      gain.gain.exponentialRampToValueAtTime(0.08, now + idx * 0.12 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.12 + 0.11);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.12);
      osc.stop(now + idx * 0.12 + 0.12);
    });
    globalThis.setTimeout(() => {
      void ctx.close?.();
    }, 450);
  } catch {
    // Web Audio may be blocked prior to user gesture.
  }
}

export function createMonitorSlice(deps) {
  const {
    key,
    symbols,
    symbol,
    analysisType,
    setAnalysisType,
    rememberSymbol,
    setIsRunning,
    setRunStatus,
    setRunStatusTone,
    setRunHint,
    setRunHintTone,
    setJobError,
  } = deps;

  const [monitorData, setMonitorData] = createSignal(null);
  const [monitorIntervalSec, setMonitorIntervalSecSignal] = createSignal(DEFAULT_MONITOR_INTERVAL_SEC);
  const [monitorPausedReason, setMonitorPausedReason] = createSignal("");
  const [monitorEvents, setMonitorEvents] = createSignal([]);
  const [monitorRefreshError, setMonitorRefreshError] = createSignal("");
  const [lastMonitorSuccessAt, setLastMonitorSuccessAt] = createSignal("");
  const [urgentMonitorAlert, setUrgentMonitorAlert] = createSignal(null);
  const [monitorSoundEnabled, setMonitorSoundEnabledSignal] = createSignal(
    readStoredValue(MONITOR_SOUND_STORAGE) === "1",
  );
  const [trackedPositions, setTrackedPositions] = createSignal(readJsonObject(TRACKED_POSITIONS_STORAGE));

  let monitorTimerId = null;
  let monitorLoopActive = false;
  let monitorAbortController = null;
  let monitorRequestSeq = 0;
  const approvedUnlistedSymbols = new Set();

  const activeTrackedPosition = createMemo(() => {
    const current = (monitorData()?.symbol || symbol()).trim().toUpperCase();
    return current ? trackedPositions()[current] || null : null;
  });

  function clearMonitorTimer() {
    if (monitorTimerId !== null) {
      globalThis.clearTimeout(monitorTimerId);
      monitorTimerId = null;
    }
  }

  function abortMonitorRequest() {
    if (monitorAbortController) {
      try {
        monitorAbortController.abort();
      } catch {
        // Ignore abort errors on already-settled controllers.
      }
      monitorAbortController = null;
    }
  }

  function resetDocumentTitle() {
    if (typeof document !== "undefined") {
      document.title = DEFAULT_DOCUMENT_TITLE;
    }
  }

  function updateMonitorDocumentTitle(rep) {
    if (typeof document === "undefined" || !rep) return;
    const call = rep.position_advisor?.exit_action || rep.entry_radar?.action || "";
    const ltpStr = rep.micro?.ltp ? `₹${num(rep.micro.ltp)}` : "";
    if (isUrgentMonitorAction(call)) {
      document.title = `[${call}] ${rep.symbol} ${ltpStr} - ${DEFAULT_DOCUMENT_TITLE}`;
    } else {
      document.title = `${rep.symbol} ${ltpStr} (${call || "Monitor"}) - ${DEFAULT_DOCUMENT_TITLE}`;
    }
  }

  function stopMonitorLoop() {
    monitorLoopActive = false;
    monitorRequestSeq += 1;
    abortMonitorRequest();
    clearMonitorTimer();
    setMonitorPausedReason("");
    setMonitorRefreshError("");
    setUrgentMonitorAlert(null);
    resetDocumentTitle();
  }

  function setMonitorSoundEnabled(enabled) {
    const clean = Boolean(enabled);
    setMonitorSoundEnabledSignal(clean);
    writeStoredValue(MONITOR_SOUND_STORAGE, clean ? "1" : "0");
    if (clean) {
      playMonitorChime("up");
    }
  }

  function emitUrgentTransition(tag, message, alertTone, stamp) {
    setUrgentMonitorAlert({
      tag,
      text: message,
      tone: alertTone || "warn",
      time: stamp,
    });
    if (monitorSoundEnabled()) {
      playMonitorChime(alertTone);
    }
  }

  function recordMonitorTransitions(prev, next) {
    if (!next) return;
    const stamp = next.last_bar_time || new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    const additions = [];
    updateMonitorDocumentTitle(next);

    if (!prev || prev.symbol !== next.symbol) {
      const initialCall = next.position_advisor?.exit_action || next.entry_radar?.action || "SNAPSHOT";
      additions.push({
        time: stamp,
        tag: initialCall,
        tone: monitorActionTone(initialCall) || "neutral",
        text: `Monitoring ${next.symbol} at ₹${num(next.micro?.ltp)} (${next.granularity} bars).`,
      });
      setMonitorEvents(additions);
      if (isUrgentMonitorAction(initialCall)) {
        setUrgentMonitorAlert({
          tag: initialCall,
          text: `${next.symbol}: ${initialCall} at ₹${num(next.micro?.ltp)}`,
          tone: monitorActionTone(initialCall) || "warn",
          time: stamp,
        });
      } else {
        setUrgentMonitorAlert(null);
      }
      return;
    }

    if (prev.entry_radar?.action !== next.entry_radar?.action) {
      const nextAct = next.entry_radar?.action;
      const actTone = monitorActionTone(nextAct) || "neutral";
      const msg = `Entry Radar shifted from ${prev.entry_radar?.action} to ${nextAct} (@ ₹${num(next.micro?.ltp)}).`;
      additions.push({
        time: stamp,
        tag: nextAct,
        tone: actTone,
        text: msg,
      });
      if (!next.position_advisor && isUrgentMonitorAction(nextAct)) {
        emitUrgentTransition(nextAct, `${next.symbol}: ${msg}`, actTone, stamp);
      }
    }

    if (prev.micro?.supertrend_1m !== next.micro?.supertrend_1m) {
      const bull = next.micro?.supertrend_1m === "BULL";
      additions.push({
        time: stamp,
        tag: `1M ${next.micro?.supertrend_1m}`,
        tone: bull ? "up" : "down",
        text: `Closed-bar 1m Supertrend flipped ${next.micro?.supertrend_1m} at ₹${num(next.micro?.ltp)}.`,
      });
    }

    if (next.micro?.vwap && prev.micro?.vwap) {
      const wasAbove = prev.micro.ltp >= prev.micro.vwap;
      const isAbove = next.micro.ltp >= next.micro.vwap;
      if (wasAbove !== isAbove) {
        additions.push({
          time: stamp,
          tag: isAbove ? "VWAP RECLAIM" : "VWAP LOST",
          tone: isAbove ? "up" : "down",
          text: `Price ${isAbove ? "reclaimed" : "dropped below"} session VWAP (₹${num(next.micro.vwap)}).`,
        });
      }
    }

    const prevExit = prev.position_advisor?.exit_action;
    const nextExit = next.position_advisor?.exit_action;
    if (nextExit && prevExit !== nextExit) {
      const exitTone = monitorActionTone(nextExit) || "neutral";
      const msg = prevExit
        ? `Position call changed from ${prevExit} to ${nextExit} (Trail SL ₹${num(next.position_advisor?.trailing_sl)}).`
        : `Position active: ${nextExit} (Trail SL ₹${num(next.position_advisor?.trailing_sl)}).`;
      additions.push({
        time: stamp,
        tag: nextExit,
        tone: exitTone,
        text: msg,
      });
      if (isUrgentMonitorAction(nextExit)) {
        emitUrgentTransition(nextExit, `${next.symbol}: ${msg}`, exitTone, stamp);
      }
    }

    if (additions.length) {
      setMonitorEvents((current) => [...additions, ...current].slice(0, 12));
    }
  }

  function scheduleNextMonitorTick() {
    clearMonitorTimer();
    if (!monitorLoopActive || analysisType() !== "monitor") return;
    const sec = monitorIntervalSec();
    if (sec <= 0) {
      setMonitorPausedReason("manual");
      return;
    }
    if (typeof document !== "undefined" && document.hidden) {
      setMonitorPausedReason("tab-hidden");
      return;
    }
    const latest = monitorData();
    if (latest && !latest.market_open && !monitorRefreshError()) {
      setMonitorPausedReason("market-closed");
      return;
    }
    setMonitorPausedReason("");
    monitorTimerId = globalThis.setTimeout(() => {
      void fetchMonitorSnapshot();
    }, sec * 1000);
  }

  async function fetchMonitorSnapshot(options = {}) {
    const { overrideSymbol, overridePosition, allowUnlisted = false } = options;
    const normalized = (overrideSymbol || symbol()).trim().toUpperCase();
    if (allowUnlisted && /^[A-Z0-9&-]{1,20}$/.test(normalized)) {
      approvedUnlistedSymbols.add(normalized);
    }
    const isListed = symbols().includes(normalized);
    const isUnlistedAllowed = !isListed && approvedUnlistedSymbols.has(normalized);
    if (!isListed && !isUnlistedAllowed) {
      setRunHint(`"${normalized || "Symbol"}" is not in the available list.`);
      setRunHintTone("bad");
      return false;
    }

    clearMonitorTimer();
    abortMonitorRequest();
    const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    monitorAbortController = controller;
    const reqSeq = ++monitorRequestSeq;

    rememberSymbol(normalized);
    setRunHint("");
    setJobError("");
    setIsRunning(true);
    setRunStatus(monitorData()?.symbol === normalized ? "updating" : "monitoring");
    setRunStatusTone("run");

    const pos =
      overridePosition !== undefined
        ? overridePosition
        : trackedPositions()[normalized] || null;

    const payload = {
      symbol: normalized,
      quantity: pos?.quantity || 100,
      position: pos
        ? {
            side: pos.side,
            entry_price: pos.entry_price,
            quantity: pos.quantity || 100,
            tracked_at: pos.tracked_at || null,
            initial_sl: pos.initial_sl || null,
          }
        : null,
    };
    if (isUnlistedAllowed) {
      payload.allow_unlisted = true;
    }

    const startedAt = Date.now();
    try {
      const report = await apiRequest(key().trim(), "/monitor", {
        method: "POST",
        signal: controller?.signal,
        body: JSON.stringify(payload),
      });
      if (
        reqSeq !== monitorRequestSeq
        || analysisType() !== "monitor"
        || symbol().trim().toUpperCase() !== normalized
      ) {
        return false;
      }
      const prev = monitorData();
      setMonitorData(report);
      setMonitorRefreshError("");
      setLastMonitorSuccessAt(
        new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }),
      );
      recordMonitorTransitions(prev, report);
      const elapsedSec = ((Date.now() - startedAt) / 1000).toFixed(1);
      setRunStatus(report.market_open ? `Live (${elapsedSec}s)` : `Snapshot (${elapsedSec}s)`);
      setRunStatusTone("up");
      monitorLoopActive = true;
      scheduleNextMonitorTick();
      return true;
    } catch (error) {
      if (error?.name === "AbortError" || reqSeq !== monitorRequestSeq) {
        return false;
      }
      const msg = error?.message || "Network error";
      setMonitorRefreshError(msg);
      setRunStatus("stale");
      setRunStatusTone("down");
      setRunHint(`Live refresh failed: ${msg}`);
      setRunHintTone("bad");
      if (typeof document !== "undefined" && monitorData()) {
        document.title = `[STALE FEED] ${normalized} - ${DEFAULT_DOCUMENT_TITLE}`;
      }
      if (monitorLoopActive && analysisType() === "monitor") {
        scheduleNextMonitorTick();
      }
      return false;
    } finally {
      if (reqSeq === monitorRequestSeq) {
        monitorAbortController = null;
        setIsRunning(false);
      }
    }
  }

  function startMonitorLoop(options = {}) {
    monitorLoopActive = true;
    return fetchMonitorSnapshot(options);
  }

  function setMonitorIntervalSec(nextSec) {
    const clean = Number.isFinite(nextSec) && nextSec >= 0 ? nextSec : DEFAULT_MONITOR_INTERVAL_SEC;
    setMonitorIntervalSecSignal(clean);
    if (monitorLoopActive && analysisType() === "monitor") {
      if (clean > 0 && monitorPausedReason() === "manual") {
        void fetchMonitorSnapshot();
      } else {
        scheduleNextMonitorTick();
      }
    }
  }

  function refreshMonitorNow() {
    if (analysisType() !== "monitor") setAnalysisType("monitor");
    monitorLoopActive = true;
    return fetchMonitorSnapshot();
  }

  async function trackPosition(side, entryPrice, quantity = 100, initialSl = null) {
    const sym = (monitorData()?.symbol || symbol()).trim().toUpperCase();
    if (!sym) return false;
    const cleanSide = side === "SHORT" ? "SHORT" : "LONG";
    const radar = monitorData()?.symbol === sym ? monitorData()?.entry_radar : null;
    const resolvedSl =
      Number.isFinite(Number(initialSl)) && Number(initialSl) > 0
        ? Number(initialSl)
        : (radar && radar.side === cleanSide && Number.isFinite(Number(radar.stop_loss)) ? Number(radar.stop_loss) : null);
    const record = {
      side: cleanSide,
      entry_price: Number(entryPrice),
      quantity: Math.max(1, Math.round(Number(quantity) || 100)),
      tracked_at: new Date().toISOString(),
      initial_sl: resolvedSl,
    };
    const nextMap = { ...trackedPositions(), [sym]: record };
    setTrackedPositions(nextMap);
    writeJsonObject(TRACKED_POSITIONS_STORAGE, nextMap);
    return fetchMonitorSnapshot({ overrideSymbol: sym, overridePosition: record });
  }

  async function clearTrackedPosition() {
    const sym = (monitorData()?.symbol || symbol()).trim().toUpperCase();
    if (!sym) return false;
    const nextMap = { ...trackedPositions() };
    delete nextMap[sym];
    setTrackedPositions(nextMap);
    writeJsonObject(TRACKED_POSITIONS_STORAGE, nextMap);
    return fetchMonitorSnapshot({ overrideSymbol: sym, overridePosition: null });
  }

  function resetMonitorData() {
    stopMonitorLoop();
    setLastMonitorSuccessAt("");
    setMonitorData(null);
    setMonitorEvents([]);
  }

  function handleVisibilityChange() {
    if (typeof document === "undefined") return;
    if (document.hidden) {
      if (monitorTimerId !== null) {
        clearMonitorTimer();
        setMonitorPausedReason("tab-hidden");
      }
    } else if (monitorLoopActive && analysisType() === "monitor" && monitorIntervalSec() > 0) {
      setMonitorPausedReason("");
      void fetchMonitorSnapshot();
    }
  }

  if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", handleVisibilityChange);
  }

  function dispose() {
    stopMonitorLoop();
    if (typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    }
  }

  return {
    monitorData,
    monitorIntervalSec,
    setMonitorIntervalSec,
    monitorPausedReason,
    monitorEvents,
    monitorRefreshError,
    lastMonitorSuccessAt,
    urgentMonitorAlert,
    monitorSoundEnabled,
    setMonitorSoundEnabled,
    activeTrackedPosition,
    trackPosition,
    clearTrackedPosition,
    startMonitorLoop,
    refreshMonitorNow,
    stopMonitorLoop,
    resetMonitorData,
    dispose,
  };
}
