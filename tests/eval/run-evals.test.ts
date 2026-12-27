// The plugin-eval wrapper must pass every argument on, except the ones it handles itself.

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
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
  it("no model is preset in the workflow, and it passes nothing else on by accident", () => {
    const line = /run-evals\.ts (.+)/.exec(readFileSync(".github/workflows/evals.yml", "utf8"))![1]!;
    const a = evalArgs(line.trim().split(/\s+/));
    assert.equal(a.model, undefined);
    assert.deepEqual(a.passThrough, ["--runs", "1", "--max-cost-usd", "5", "--threshold", "0.6"]);
  });
  it("batches started in the same second don't share an output folder", () => {
    const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^path$/i.test(k)));
    const base = mkdtempSync(join(tmpdir(), "cn-evals-out-"));
    // Every name this second and the next few could give is taken already.
    const now = Date.now();
    const names = Array.from({ length: 60 }, (_, i) =>
      new Date(now + i * 1000).toISOString().replace(/[:.]/g, "-").slice(0, 19),
    );
    for (const n of names) mkdirSync(join(base, n));
    const r = spawnSync(process.execPath, ["scripts/run-evals.ts", "--only", "debug"], {
      encoding: "utf8",
      env: { ...env, PATH: "", CODENEYM_EVAL_OUT: base },
    });
    const out = /--output-dir (\S+)/.exec(r.stdout)?.[1] ?? "";
    assert.match(basename(out), /-2$/, r.stderr);
    assert.ok(!existsSync(out), "an empty folder isn't left behind");
  });
  it("starts without a model and doesn't name one to the eval tool", () => {
    // An empty PATH: the command is built and printed, but no `claude` can start.
    const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^path$/i.test(k)));
    const r = spawnSync(process.execPath, ["scripts/run-evals.ts", "--only", "debug", "--runs", "1"], {
      encoding: "utf8",
      env: { ...env, PATH: "" },
    });
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stdout, /\$ claude plugin eval .*--runs 1/);
    assert.doesNotMatch(r.stdout, /--model/);
  });
});
