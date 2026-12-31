import { isNum, num } from "../../utils/format.js";

export function surgeTabLabel(min1mRs) {
  const raw = String(min1mRs ?? "").trim();
  return raw ? `1m Surge (Rs ${raw}+)` : "1m Surge";
}

export function callBadgeTone(call) {
  if (!call?.action) return "";
  const act = call.action.toUpperCase();
  if (act === "BUY LONG" || act === "BUY PULLBACK") return "up";
  if (act === "SELL SHORT" || act === "SHORT BOUNCE") return "down";
  if (act === "AVOID CIRCUIT") return "down";
  if (act.startsWith("WATCH ")) return "warn";
  return "";
}

export function formatPrice(value) {
  return isNum(value) ? `₹${num(value, 2)}` : "-";
}

export function changeFromOpen(row) {
  return isNum(row.ltp) && row.open > 0 ? ((row.ltp - row.open) / row.open) * 100 : null;
}

export function formatSignedRupee(value) {
  if (!isNum(value)) return "-";
  const n = value;
  const sign = n > 0 ? "+" : n < 0 ? "-" : "";
  return `${sign}₹${Math.abs(n).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatTurnover(cr) {
  const n = Number(cr);
  if (!Number.isFinite(n) || n <= 0) return "-";
  if (n >= 100) return `₹${n.toFixed(0)} Cr`;
  if (n >= 10) return `₹${n.toFixed(1)} Cr`;
  return `₹${n.toFixed(2)} Cr`;
}

export function formatCompactVolume(vol) {
  const n = Number(vol);
  if (!Number.isFinite(n) || n <= 0) return "-";
  if (n >= 1e7) return `${(n / 1e7).toFixed(2)} Cr sh`;
  if (n >= 1e5) return `${(n / 1e5).toFixed(2)} L sh`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)}K sh`;
  return `${Math.round(n)} sh`;
}

export function buildPageWindow(current, total) {
  if (total <= 7) {
    return Array.from({ length: total }, (_, idx) => idx + 1);
  }
  const pages = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);
  if (start > 2) pages.push("ellipsis-start");
  for (let p = start; p <= end; p += 1) {
    pages.push(p);
  }
  if (end < total - 1) pages.push("ellipsis-end");
  pages.push(total);
  return pages;
}

export function sortScannerItems(raw, sortState) {
  const { field, dir } = sortState;
  if (field === "default") return raw;
  const copy = [...raw];
  const mult = dir === "asc" ? 1 : -1;
  copy.sort((a, b) => {
    if (field === "symbol") {
      return mult * String(a.symbol || "").localeCompare(String(b.symbol || ""));
    }
    if (field === "confidence") {
      const av = Number(a.call?.confidence ?? -1);
      const bv = Number(b.call?.confidence ?? -1);
      return mult * (av - bv);
    }
    if (field === "abs_1m") {
      const av = a.chg_1m_rs === null || a.chg_1m_rs === undefined ? -1 : Math.abs(Number(a.chg_1m_rs));
      const bv = b.chg_1m_rs === null || b.chg_1m_rs === undefined ? -1 : Math.abs(Number(b.chg_1m_rs));
      return mult * (av - bv);
    }
    if (field === "from_open") {
      return mult * ((changeFromOpen(a) ?? -Infinity) - (changeFromOpen(b) ?? -Infinity));
    }
    const av = Number(a[field] ?? -Infinity);
    const bv = Number(b[field] ?? -Infinity);
    return mult * (av - bv);
  });
  return copy;
}
