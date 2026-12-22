// See ui-layout.test.ts.
import { it } from "node:test";
import { findBrowser } from "../../scripts/eval/browser.ts";
import { SCENARIOS } from "../../scripts/eval/dataset.ts";
import { checkSelftest } from "./check-selftest.ts";

const IDS = ["HO-17", "HO-18"];
it(
  `browser checks tell good pages from bad ones: ${IDS.join(", ")}`,
  { skip: !findBrowser() && "no browser" },
  () => checkSelftest(SCENARIOS.filter((s) => IDS.includes(s.id))),
);
