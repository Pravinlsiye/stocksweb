import { readFileSync } from "node:fs";
import { defineConfig } from "vite";
import solid from "vite-plugin-solid";
import { formatReleaseLabel } from "./src/buildLabel.js";

const pkg = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8"));
const appBuildLabel = formatReleaseLabel(pkg.version);

export default defineConfig({
  base: process.env.VITE_BASE || "/",
  plugins: [solid()],
  define: {
    "import.meta.env.VITE_APP_BUILD_LABEL": JSON.stringify(
      process.env.VITE_APP_BUILD_LABEL || appBuildLabel,
    ),
  },
});
