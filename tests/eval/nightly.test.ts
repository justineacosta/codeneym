// The nightly evals: a run that never started is no result, the exit code says so, and nothing is spent
// unless the owner switched the workflow on.

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, it } from "node:test";
import { evalArgs } from "../../scripts/eval/plugin-eval-args.ts";
import { readResults } from "../../scripts/eval/results.ts";

function evals(mode: string, exit = 0) {
  const base = mkdtempSync(join(tmpdir(), "cn-nightly-"));
  // An empty PATH: whatever the script does, the real `claude`, which costs money, can't start.
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^path$/i.test(k)));
  const r = spawnSync(process.execPath, ["scripts/run-evals.ts", "--only", "debug"], {
    encoding: "utf8",
    env: {
      ...env,
      PATH: "",
      CODENEYM_EVAL_OUT: base,
      CODENEYM_EVAL_CLAUDE: resolve("tests/eval/fake-plugin-eval.mjs"),
      CODENEYM_FAKE_MODE: mode,
      CODENEYM_FAKE_EXIT: String(exit),
    },
  });
  const [folder] = readdirSync(base);
  const file = folder ? join(base, folder, "results.json") : "";
  return {
    code: r.status,
    out: r.stdout + r.stderr,
    runs: file && existsSync(file) ? readResults(file).runs : [],
  };
}

describe("runs that never started", () => {
  it("are errors with their reason, also when the eval tool scored them 1.00", () => {
    const { runs } = evals("refused", 1);
    assert.equal(runs.length, 4);
    for (const r of runs) {
      assert.equal(r.status, "error", r.scenario);
      assert.match(r.reason, /never started.*cannot confine it/);
    }
  });
  it("make the whole command say that nothing was tested", () => {
    const r = evals("refused", 1);
    assert.equal(r.code, 2);
    assert.match(r.out, /NOTHING WAS TESTED: 4 of 4 runs never started/);
    assert.match(r.out, /cannot confine it/);
    assert.match(r.out, /bubblewrap/);
  });
  it("don't let the command succeed when only some of them were refused", () => {
    const r = evals("one-refused", 0);
    assert.equal(r.code, 2);
    assert.match(r.out, /NOT FULLY TESTED: 2 of 4 runs never started/);
  });
  it("leave a complete run as the eval tool judged it", () => {
    const good = evals("good", 0);
    assert.equal(good.code, 0);
    assert.match(good.out, /4 runs: 4 pass\b/);
    assert.doesNotMatch(good.out, /TESTED/);
    const bad = evals("failing", 1);
    assert.equal(bad.code, 1);
    assert.match(bad.out, /4 runs: 2 pass, 2 fail\b/);
  });
  it("no result file at all isn't a success", () => {
    const r = evals("nothing", 0);
    assert.equal(r.code, 2);
    assert.match(r.out, /NOTHING WAS TESTED: the eval tool saved no results/);
  });
});

describe("the workflow", () => {
  const yml = readFileSync(".github/workflows/evals.yml", "utf8").replaceAll("\r\n", "\n");
  const command = /run-evals\.ts (.+)/.exec(yml)![1]!.trim().split(/\s+/);
  const args = evalArgs(command);
  it("runs by itself only if the owner switched it on", () => {
    const condition = /^ {4}if: (.+(?:\n {6}.+)*)/m.exec(yml)![1]!;
    assert.match(condition, /github\.repository_owner == 'justineacosta'/);
    assert.match(condition, /vars\.NIGHTLY_EVALS == 'on'/);
    assert.match(condition, /github\.event_name == 'workflow_dispatch'/);
  });
  it("has a spending limit and one run per case", () => {
    const at = (flag: string) => args.passThrough[args.passThrough.indexOf(flag) + 1];
    assert.ok(Number(at("--max-cost-usd")) > 0 && Number(at("--max-cost-usd")) <= 5);
    assert.equal(at("--runs"), "1");
  });
  it("runs only cases that are valid now: skills that Claude may start by itself", () => {
    assert.ok(args.only?.length);
    for (const s of args.only!)
      assert.doesNotMatch(
        readFileSync(`plugins/codeneym/skills/${s}/SKILL.md`, "utf8"),
        /disable-model-invocation: true/,
        s,
      );
  });
  it("sets up the sandbox and proves it before anything is spent, then looks for the key", () => {
    const steps = [
      "bubblewrap socat",
      "/etc/apparmor.d/bwrap",
      "bwrap --",
      "ANTHROPIC_API_KEY:?",
      "run-evals.ts",
    ];
    const places = steps.map((s) => yml.indexOf(s));
    assert.ok(places[0]! > 0);
    assert.deepEqual(
      places,
      [...places].sort((a, b) => a - b),
    );
  });
  it("keeps the results, also of a failed run, and pins every action", () => {
    assert.match(yml, /if: always\(\)\n\s+uses: actions\/upload-artifact@/);
    for (const m of yml.matchAll(/uses: (\S+)/g)) assert.match(m[1]!, /@[0-9a-f]{40}$/);
  });
});
