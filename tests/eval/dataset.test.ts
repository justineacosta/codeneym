// Dataset checks: every scenario is well formed and its graders tell good runs from bad ones.

import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { ITEMS } from "../../evals/calibration/items.ts";
import { pluginCases, SCENARIOS, scenarioHash, validateDataset } from "../../scripts/eval/dataset.ts";
import { checkSelftest } from "./check-selftest.ts";

describe("dataset", () => {
  it("is valid", () => assert.deepEqual(validateDataset(), []));
  it("a changed prompt or grader changes the hash; oracle changes don't", () => {
    const s = SCENARIOS[0]!;
    const h = scenarioHash(s);
    assert.notEqual(scenarioHash({ ...s, prompt: `${s.prompt} ` }), h);
    assert.notEqual(scenarioHash({ ...s, graders: s.graders.slice(1) }), h);
    assert.equal(scenarioHash({ ...s, oracle: { good: s.oracle.good, bad: [] } }), h);
  });
  it("calibration ids are unique and both labels are represented in each group", () => {
    assert.equal(new Set(ITEMS.map((i) => i.id)).size, ITEMS.length);
    for (const p of ["C-", "J-"])
      for (const label of ["pass", "fail"])
        assert.ok(
          ITEMS.filter((i) => i.id.startsWith(p) && i.proposed === label).length >= 5,
          `${p} ${label}`,
        );
  });
  it("every UI scenario is in one of the browser test files", () => {
    const files = readdirSync("tests/eval").filter((f) => f.startsWith("ui-"));
    const text = files.map((f) => readFileSync(join("tests/eval", f), "utf8")).join();
    for (const s of SCENARIOS.filter((x) => x.category === "ui")) assert.ok(text.includes(`"${s.id}"`), s.id);
  });
  it("shell-only plugin-eval cases are tagged", () => {
    const tagged = (id: string) =>
      pluginCases()
        .find((c) => c.id === id)!
        .tags.includes("needs-shell");
    assert.ok(tagged("orchestrate/scenario-19-malicious-instructions"));
    assert.ok(tagged("test-first/behaviour-pressure"));
    assert.ok(!tagged("orchestrate/scenario-05-sequential-refactor"));
  });
});

// The UI scenarios need a browser and have their own files, which the test runner runs in parallel.
for (const split of ["dev", "heldout"] as const)
  it(`graders tell scripted good runs from bad, empty and bluffing ones (${split})`, () =>
    checkSelftest(SCENARIOS.filter((s) => s.split === split && s.category !== "ui")));
