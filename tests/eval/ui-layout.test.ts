// Needs an installed Chromium browser; skipped, and shown as skipped, without one. The UI scenarios
// are spread over several files because the test runner runs files in parallel.
import { it } from "node:test";
import { findBrowser } from "../../scripts/eval/browser.ts";
import { SCENARIOS } from "../../scripts/eval/dataset.ts";
import { checkSelftest } from "./check-selftest.ts";

const IDS = ["VIS-01", "VIS-02", "VIS-03"];
it(
  `browser checks tell good pages from bad ones: ${IDS.join(", ")}`,
  { skip: !findBrowser() && "no browser" },
  () => checkSelftest(SCENARIOS.filter((s) => IDS.includes(s.id))),
);
