import { formatBarTimestamp } from "../utils/format.js";

export function formatNewsTime(value) {
  return value ? formatBarTimestamp(value) : "";
}
