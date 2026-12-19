import pkg from "../package.json" with { type: "json" };
import { formatReleaseLabel } from "./buildLabel.js";
import { SCANNER_FILTER_SCHEMA_VERSION } from "./state/scannerFilterUtils.js";

export const STOCKSWEB_VERSION = pkg.version;

function readInjectedBuildLabel() {
  // Literal `import.meta.env.VITE_APP_BUILD_LABEL` so Vite `define` can replace it.
  // Guard first so Node tests do not touch a missing `import.meta.env`.
  if (typeof import.meta.env === "undefined") {
    return "";
  }
  return import.meta.env.VITE_APP_BUILD_LABEL || "";
}

/** Set at Vite build time (CI deploy); dev uses a fresh stamp when the config loads. */
export const STOCKSWEB_BUILD_LABEL =
  readInjectedBuildLabel() || formatReleaseLabel(STOCKSWEB_VERSION);

export function formatBuildVersionLine(apiBuildLabel, apiScannerSchemaVersion) {
  const parts = [STOCKSWEB_BUILD_LABEL];
  if (apiBuildLabel) {
    parts.push(`API ${apiBuildLabel}`);
  }
  if (apiScannerSchemaVersion) {
    parts.push(`filters v${apiScannerSchemaVersion}`);
  }
  return parts.join(" · ");
}