import test from "node:test";
import assert from "node:assert/strict";
import { formatBuildVersionLine, STOCKSWEB_BUILD_LABEL } from "../src/appVersion.js";
import { formatReleaseLabel } from "../src/buildLabel.js";

test("formatReleaseLabel matches YY-MM-DD-HH.MM-vX.Y.Z in IST", () => {
  const label = formatReleaseLabel("0.2.0", new Date("2026-12-20T07:15:00.000Z"));
  assert.equal(label, "26-12-20-12.45-v0.2.0");
});

test("formatBuildVersionLine shows app and API release labels", () => {
  const line = formatBuildVersionLine("26-12-20-12.50-v0.2.0", 1);
  assert.ok(line.startsWith(STOCKSWEB_BUILD_LABEL));
  assert.match(line, /API 26-12-20-12\.50-v0\.2\.0/);
  assert.match(line, /filters v1/);
});