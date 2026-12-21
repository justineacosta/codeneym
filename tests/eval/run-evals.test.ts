// The plugin-eval wrapper must pass every argument on, except the ones it handles itself.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { evalArgs } from "../../scripts/eval/plugin-eval-args.ts";

describe("run-evals arguments", () => {
  it("keeps the first argument when --only is absent", () => {
    const a = evalArgs(["--model", "m", "--threshold", "0.6"]);
    assert.deepEqual(a.passThrough, ["--model", "m", "--threshold", "0.6"]);
    assert.equal(a.model, "m");
    assert.equal(a.only, null);
  });
  it("takes out its own flags wherever they are", () => {
    const a = evalArgs(["--no-shell", "--only", "build,debug", "--model", "m", "--without-orchestrate"]);
    assert.deepEqual(a, {
      passThrough: ["--model", "m"],
      model: "m",
      only: ["build", "debug"],
      noShell: true,
      ablate: true,
    });
  });
  it("leaves out the -- that `pnpm evals -- …` passes along", () => {
    assert.deepEqual(evalArgs(["--", "--model", "m"]).passThrough, ["--model", "m"]);
  });
  it("reports a missing model", () => {
    assert.equal(evalArgs(["--runs", "1"]).model, undefined);
    assert.equal(evalArgs(["--runs", "1", "--model"]).model, undefined);
  });
  it("the nightly workflow's command names a model", () => {
    const line = /run-evals\.ts (.+)/.exec(readFileSync(".github/workflows/evals.yml", "utf8"))![1]!;
    assert.match(evalArgs(line.trim().split(/\s+/)).model ?? "", /^claude-/);
  });
});
