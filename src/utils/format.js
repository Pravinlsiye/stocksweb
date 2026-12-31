const MISSING = "-";

export function isNum(value) {
  return typeof value === "number" && Number.isFinite(value);
}

export function num(value, digits = 2) {
  return isNum(value)
    ? value.toLocaleString("en-IN", {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
      })
    : MISSING;
}

export function pct(value, digits = 2) {
  return isNum(value)
    ? `${value > 0 ? "+" : ""}${value.toFixed(digits)}%`
    : MISSING;
}

export function rupees(value) {
  return isNum(value)
    ? `${value < 0 ? "-" : ""}₹${num(Math.abs(value), 0)}`
    : MISSING;
}

export function tone(value) {
  return isNum(value) ? (value > 0 ? "up" : value < 0 ? "down" : "") : "";
}

export function directionTone(value) {
  const cleaned = String(value || "").toUpperCase().replace(/AVOID\s+LONG/g, "");
  if (/\b(?:BEAR|BEARISH|SHORT|DOWN|WEAKER)\b/.test(cleaned)) return "down";
  if (/\b(?:BULL|BULLISH|LONG|UP|STRONGER)\b/.test(cleaned)) return "up";
  return "";
}

export function monitorActionTone(action) {
  const text = String(action || "").toUpperCase();
  if (
    text.includes("EXIT NOW")
    || text.includes("ENTER SHORT")
    || text.includes("DELAYED")
    || text.includes("FALLBACK")
    || text.includes("VERIFY ON BROKER")
  ) {
    return "down";
  }
  if (
    text.includes("BOOK PARTIAL")
    || text.includes("SQUARE OFF")
    || text.includes("STALK")
    || text.includes("ARMED")
    || text.includes("OPENING DISCOVERY")
    || text.includes("LATE SESSION")
    || text.includes("HIGH COST")
  ) {
    return "warn";
  }
  if (text.includes("ENTER LONG") || text.includes("TRAIL SL") || text.includes("HOLD")) {
    return "up";
  }
  return "";
}

export function isUrgentMonitorAction(action) {
  const text = String(action || "").toUpperCase();
  return (
    text.includes("EXIT NOW")
    || text.includes("SQUARE OFF")
    || text.includes("BOOK PARTIAL")
    || text.includes("ENTER LONG")
    || text.includes("ENTER SHORT")
    || text.includes("VERIFY ON BROKER")
  );
}

export function warningTone(flag) {
  const text = String(flag || "").toUpperCase();
  if (text.includes("STRONG_VOLUME")) return "up";
  if (text.includes("MARKET_CLOSED") || text.includes("EOD")) return "neutral";
  if (text.includes("STALE") || text.includes("LOW_CONFIDENCE")) return "warn";
  return "down";
}

export function formatJobTime(job) {
  const value = job.finished_at || job.started_at || job.created_at;
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

export function formatBarTimestamp(value) {
  if (!value) return "No local CSV bar";
  const normalized = String(value).replace(" ", "T");
  // NSE bar times without a zone are local exchange times, not browser times.
  const date = new Date(/T\d\d:\d\d(:\d\d(\.\d+)?)?$/.test(normalized) ? `${normalized}+05:30` : normalized);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

export function formatDuration(seconds) {
  if (!Number.isFinite(seconds)) return "";
  if (seconds < 60) return `${seconds}s`;
  return `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
}
