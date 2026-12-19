/**
 * Release label: YY-MM-DD-HH.MM-vX.Y.Z in Asia/Kolkata (deploy / build time).
 */
export function formatReleaseLabel(version, date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    year: "2-digit",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);
  const pick = (type) => parts.find((part) => part.type === type)?.value?.padStart(2, "0") ?? "00";
  const stamp = `${pick("year")}-${pick("month")}-${pick("day")}-${pick("hour")}.${pick("minute")}`;
  const cleanVersion = String(version || "0").replace(/^v/i, "");
  return `${stamp}-v${cleanVersion}`;
}