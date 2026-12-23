// Runner and command-line tests with a stand-in for `claude`: no model calls.

import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { connect } from "node:net";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { afterEach, describe, it } from "node:test";
import { SCENARIOS } from "../../scripts/eval/dataset.ts";
import { RESULTS_SCHEMA, type Results, writeResults } from "../../scripts/eval/results.ts";
import {
  claimFolder,
  claudeArgs,
  modelOf,
  type RunOptions,
  runScenarios,
  stagePlugin,
} from "../../scripts/eval/runner.ts";

const typo = SCENARIOS.find((s) => s.id === "WS-03")!;
const exec = [process.execPath, resolve("tests/eval/fake-claude.mjs")];
const opts = (o: Partial<RunOptions> = {}): RunOptions => ({
  arms: ["with"],
  runs: 1,
  jobs: 2,
  maxCostUsd: 10,
  outDir: join(mkdtempSync(join(tmpdir(), "cn-run-")), "out"),
  exec,
  ...o,
});
const mode = (m: string) => {
  process.env.CODENEYM_FAKE_MODE = m;
};
afterEach(() => mode("good"));

describe("workspace runner", () => {
  it("runs a scenario in isolation, grades the files and keeps the trace", async () => {
    const o = opts({ arms: ["with", "without"] });
    const r = await runScenarios([typo], o);
    assert.deepEqual(
      r.runs.map((x) => [x.arm, x.status]),
      [
        ["with", "pass"],
        ["without", "pass"],
      ],
    );
    assert.ok(existsSync(join(o.outDir, "traces", "WS-03.with.1.jsonl")));
    assert.equal(readFileSync(join(o.outDir, "runs.jsonl"), "utf8").trim().split("\n").length, 2);
    assert.equal(r.runs[0]!.metrics.outputTokens, 7);
    assert.equal(r.meta.model, "fake-1");
    assert.equal(r.runs[0]!.model, "fake-1");
    assert.equal(r.meta.prompts?.["WS-03"], typo.prompt);
    // Checks on plugin skills are left out where there is no plugin.
    assert.ok(r.runs[0]!.graders.some((g) => g.name === "no-orchestrate"));
    assert.ok(!r.runs[1]!.graders.some((g) => g.name === "no-orchestrate"));
  });
  it("a usage limit skips the rest instead of recording failures or passes", async () => {
    mode("limit");
    const r = await runScenarios([typo], opts({ runs: 3, jobs: 1 }));
    assert.deepEqual(
      r.runs.map((x) => x.status),
      ["skipped", "skipped", "skipped"],
    );
    assert.match(r.runs[2]!.reason, /not started/);
  });
  it("stops at the cost ceiling", async () => {
    const r = await runScenarios([typo], opts({ runs: 4, jobs: 1, maxCostUsd: 0.7 }));
    assert.deepEqual(
      r.runs.map((x) => x.status),
      ["pass", "pass", "skipped", "skipped"],
    );
  });
  it("a crash is an error and a hang is a timeout", async () => {
    mode("crash");
    const a = await runScenarios([typo], opts());
    assert.equal(a.runs[0]!.status, "error");
    assert.match(a.runs[0]!.reason, /boom/);
    mode("hang");
    const b = await runScenarios([{ ...typo, timeoutS: 1 }], opts());
    assert.equal(b.runs[0]!.status, "timeout");
  });
  it("a finished session isn't a timeout because a program it started keeps running", async () => {
    mode("linger");
    const t = Date.now();
    const r = await runScenarios([{ ...typo, timeoutS: 3 }], opts());
    assert.equal(r.runs[0]!.status, "pass", r.runs[0]!.reason);
    assert.ok(Date.now() - t < 12_000);
  });
  it("starts a scenario's program before the session and stops it afterwards", async () => {
    const mark = join(mkdtempSync(join(tmpdir(), "cn-serve-")), "port");
    const app = `import { createServer } from "node:net"; import { writeFileSync } from "node:fs"; const s = createServer().listen(0, "127.0.0.1", () => writeFileSync(${JSON.stringify(mark)}, String(s.address().port)));`;
    const files = { ...typo.fixture.files, "app.js": app };
    const r = await runScenarios([{ ...typo, fixture: { files }, serve: ["app.js"] }], opts());
    assert.equal(r.runs[0]!.status, "pass", r.runs[0]!.reason);
    const port = Number(readFileSync(mark, "utf8"));
    const open = await new Promise<boolean>((ok) => {
      const c = connect(port, "127.0.0.1", () => {
        c.destroy();
        ok(true);
      });
      c.on("error", () => ok(false));
    });
    assert.equal(open, false, "still running");
  });
  it("a program that doesn't start is an error, not a result", async () => {
    const files = { ...typo.fixture.files, "app.js": "process.exit(3);" };
    const r = await runScenarios([{ ...typo, fixture: { files }, serve: ["app.js"] }], opts());
    assert.equal(r.runs[0]!.status, "error");
    assert.match(r.runs[0]!.reason, /app\.js ended with 3/);
  });
  it("two batches started in the same second get their own folders", () => {
    const base = mkdtempSync(join(tmpdir(), "cn-out-"));
    const made = [claimFolder(base, "a"), claimFolder(base, "a"), claimFolder(base, "a")];
    assert.deepEqual(
      made.map((d) => basename(d)),
      ["a", "a-2", "a-3"],
    );
    assert.ok(made.every((d) => existsSync(d)));
  });
  it("never allows a push, a publish or an unrestricted shell", () => {
    const a = claudeArgs(typo, "/p");
    const allow = a.slice(a.indexOf("--allowedTools") + 1, a.indexOf("--disallowedTools"));
    assert.ok(!allow.some((x) => /push|publish|^Bash$|Bash\(\*|Bash\(node \*/.test(x)));
    assert.ok(a.slice(a.indexOf("--disallowedTools")).includes("Bash(git push *)"));
    assert.ok(!a.includes("--dangerously-skip-permissions"));
  });
});

describe("the plugin of an arm", () => {
  it("with@<commit> is the plugin as committed there, not the working copy", () => {
    const repo = mkdtempSync(join(tmpdir(), "cn-repo-"));
    const git = (...a: string[]) =>
      execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.invalid", ...a], {
        cwd: repo,
        encoding: "utf8",
      }).trim();
    const skill = join(repo, "plugins/codeneym/skills/plan");
    mkdirSync(skill, { recursive: true });
    writeFileSync(join(skill, "SKILL.md"), "old\n");
    git("init", "-q");
    git("add", ".");
    git("commit", "-qm", "one");
    writeFileSync(join(skill, "SKILL.md"), "new\n");
    writeFileSync(join(skill, "extra.md"), "new\n");
    const stage = mkdtempSync(join(tmpdir(), "cn-stage-"));
    const at = stagePlugin(`with@${git("rev-parse", "HEAD")}`, stage, repo)!;
    assert.equal(readFileSync(join(at, "skills/plan/SKILL.md"), "utf8"), "old\n");
    assert.ok(!existsSync(join(at, "skills/plan/extra.md")));
    const now = stagePlugin("with", stage, repo)!;
    assert.equal(readFileSync(join(now, "skills/plan/SKILL.md"), "utf8"), "new\n");
    // The user's own index isn't touched.
    assert.match(git("status", "--porcelain"), /M plugins\/codeneym\/skills\/plan\/SKILL\.md/);
    assert.equal(git("diff", "--cached", "--name-only"), "");
  });
});

describe("the model of a run", () => {
  it("is the one the traces name", () => {
    assert.deepEqual(modelOf(["a", undefined, "a"]), { model: "a" });
    assert.deepEqual(modelOf([undefined]), { model: null });
  });
  it("is unknown when sessions used different ones, and the note names them", () => {
    assert.deepEqual(modelOf(["b", "a", "b"]), { model: null, modelNote: "several models: b, a" });
  });
});

describe("eval command line", () => {
  const cli = (...args: string[]) => {
    const env = { ...process.env };
    delete env.CODENEYM_EVAL_CLAUDE;
    const r = spawnSync(process.execPath, ["scripts/eval.ts", ...args], { encoding: "utf8", env });
    return { code: r.status, out: r.stdout, err: r.stderr };
  };
  it("run only prints a plan unless --live is given, and --live needs a budget", () => {
    const plan = cli("run", "--id", "WS-01");
    assert.equal(plan.code, 0);
    assert.match(plan.out, /Plan only; nothing was run/);
    const live = cli("run", "--id", "WS-01", "--live");
    assert.equal(live.code, 2);
    assert.match(live.err, /--max-cost-usd/);
    assert.doesNotMatch(live.err, /--model/);
    assert.match(cli("run", "--id", "WS-01", "--live", "--model", "m").err, /--max-cost-usd/);
  });
  it("judge calibration saves its votes, and stops at an error without counting anything", () => {
    const out = mkdtempSync(join(tmpdir(), "cn-judge-test-"));
    const go = (mode: string) =>
      spawnSync(process.execPath, ["scripts/eval.ts", "calibrate", "--live"], {
        encoding: "utf8",
        env: {
          ...process.env,
          CODENEYM_EVAL_CLAUDE: exec[1]!,
          CODENEYM_EVAL_OUT: join(out, mode),
          CODENEYM_FAKE_MODE: mode,
        },
      });
    const good = go("judge");
    assert.match(good.stdout, /48 votes/, good.stderr);
    // The stand-in invents its quotes, so every vote is void and the judge must not be trusted.
    assert.match(good.stdout, /judge rule: NOT MET/);
    assert.equal(readdirSync(join(out, "judge")).length, 1);
    const cut = go("judge-limit");
    assert.match(cut.stdout, /stopped: You've hit/);
    assert.match(cut.stdout, /judge: 16 items not run/);
  });
  it("held-out scenarios need a stated reason and never run by default", () => {
    assert.doesNotMatch(cli("run").out, /HO-0/);
    assert.match(cli("run", "--heldout").err, /--reason/);
  });
  it("an arm may name a commit, and one that doesn't exist is refused before anything runs", () => {
    const head = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
    const ok = cli("run", "--id", "WS-01", "--arms", `with@${head},without`);
    assert.equal(ok.code, 0, ok.err);
    assert.match(ok.out, /2 arm\(s\)/);
    const gone = cli("run", "--id", "WS-01", "--arms", "with@0000000");
    assert.equal(gone.code, 2);
    assert.match(gone.err, /no plugin at 0000000/);
    assert.match(cli("run", "--id", "WS-01", "--arms", "with@../x").err, /unknown arm/);
  });
  it("rejects unknown scenarios and commands", () => {
    assert.equal(cli("run", "--id", "WS-99").code, 2);
    assert.equal(cli("frobnicate").code, 2);
  });
  it("reports several runs together", () => {
    const dir = mkdtempSync(join(tmpdir(), "cn-report-"));
    const save = (id: string, status: "pass" | "fail") => {
      const file = join(dir, `${id}.json`);
      const run = {
        scenario: "WS-05",
        category: "routing",
        arm: "with",
        run: 1,
        status,
        reason: "",
        graders: [],
        metrics: {},
      };
      const meta = {
        id,
        kind: "workspace",
        startedAt: "",
        commit: "c",
        pluginVersion: "0",
        claudeVersion: null,
        model: "m",
      };
      const more = {
        datasetVersion: 1,
        graderVersion: "1",
        platform: "",
        settings: {},
        scenarios: { "WS-05": "h" },
      };
      writeResults(file, { schema: RESULTS_SCHEMA, meta: { ...meta, ...more }, runs: [run] } as Results);
      return file;
    };
    const r = cli("report", save("one", "pass"), save("two", "fail"));
    assert.equal(r.code, 0, r.err);
    assert.match(r.out, /\| routing \| undecided \| 1\/2 /);
  });
});
