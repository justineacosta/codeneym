// CLI contract tests for docs/specs/2026-12-23-orchestration-enforcement.md: what the CLI observes itself
// instead of taking a worker's or Claude's word for it. Each test gets its own repository.

import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, it } from "node:test";
import { recordEdit, recordVerify, updateLedger } from "../../src/lib/ledger.ts";
import { ownedContent } from "../../src/lib/patch-id.ts";
import { filled } from "./filled.ts";

const CLI = resolve("plugins/codeneym/dist/cli.mjs");
const SID = "sess-enforce";
const W = ["--work", "w"];
const RUN = ".codeneym/run/w";

function setup(level = "3") {
  const dir = mkdtempSync(join(tmpdir(), "cn-enforce-"));
  const data = mkdtempSync(join(tmpdir(), "cn-enforce-data-"));
  const git = (...a: string[]) => execFileSync("git", a, { cwd: dir, encoding: "utf8" }).trim();
  const put = (p: string, body: string | Buffer, base = dir) => {
    mkdirSync(join(base, p, ".."), { recursive: true });
    writeFileSync(join(base, p), body);
  };
  const get = (p: string) => readFileSync(join(dir, p), "utf8");
  const edit = (p: string, from: string, to: string) => {
    assert.ok(get(p).includes(from), `${p} has ${from}`);
    put(p, get(p).replace(from, to));
  };
  const cli = (...args: string[]) => {
    const r = spawnSync(process.execPath, [CLI, ...args], { cwd: dir, encoding: "utf8" });
    return { code: r.status, out: r.stdout, err: r.stderr };
  };
  git("init", "-q", "-b", "main");
  git("config", "user.email", "test@example.invalid");
  git("config", "user.name", "Test");
  git("config", "core.autocrlf", "false");
  put("src/a.ts", "export const a = 1;\n");
  put("src/b.ts", "export const b = 1;\n");
  git("add", ".");
  git("commit", "-q", "-m", "init");
  assert.equal(cli("workspace", "init", "--title", "w", ...W).code, 0);
  assert.equal(cli("run", "init", ...W, "--level", level, "--playbook", "feature").code, 0);

  const task = (sub: string, id: string, ...more: string[]) => cli("task", sub, ...W, "--id", id, ...more);
  /** A contract without gaps. */
  const make = (id: string, files: string, ...more: string[]) => {
    const r = task("new", id, "--title", id, "--files", files, "--objective", "Change it.", ...more);
    assert.equal(r.code, 0, r.err);
    const p = `${RUN}/task-${id}.md`;
    put(p, filled(get(p)));
  };
  const report = (id: string, files: string, base = dir, evidence = "- green: ok") =>
    put(
      `${RUN}/task-${id}-result.md`,
      `---\nschema: codeneym.result/1\ntask: ${id}\nstatus: IMPLEMENTED_NOT_VERIFIED\nagent: codeneym:implementer\nfiles_changed: [${files}]\n---\n\n## Summary\nDone.\n\n## Evidence\n${evidence}\n`,
      base,
    );
  const pass = (runner = "pnpm test") =>
    updateLedger(data, SID, dir, (l) => {
      recordEdit(l, "src/a.ts", null);
      recordVerify(l, { cmd: runner, runner, outcome: "pass", exit: 0, agentType: null });
    });
  const at = ["--data-dir", data, "--session", SID];
  const verified = (id: string) => task("set-status", id, "--status", "VERIFIED", ...at);
  const verdict = (by: string, result: string, id: string | null, kind = "review", ...more: string[]) => {
    const forTask = id ? ["--task", id] : [];
    const v = ["--kind", kind, "--result", result, "--base", "HEAD", "--by", by, ...forTask, ...more];
    const r = cli("verdict", "add", ...W, ...v);
    assert.equal(r.code, 0, r.err);
  };
  /** T1 owns src/a.ts, changed it and was collected. */
  const done = (...more: string[]) => {
    make("T1", "src/a.ts", ...more);
    assert.equal(task("dispatch", "T1").code, 0);
    put("src/a.ts", "export const a = 2;\n");
    report("T1", "src/a.ts");
    const c = task("collect", "T1");
    assert.equal(c.code, 0, c.err);
  };
  const worktree = (name = "wt") => {
    const wt = join(mkdtempSync(join(tmpdir(), "cn-enforce-wt-")), name);
    git("worktree", "add", "-q", "-b", name, wt);
    return wt;
  };
  const parallel = () => {
    const say = ["--blocking", "none", "--streams", "2", "--shared", "none", "--worth", "yes"];
    assert.equal(cli("run", "throughput", ...W, ...say).code, 0);
  };
  return {
    dir,
    at,
    git,
    put,
    get,
    edit,
    cli,
    task,
    make,
    report,
    pass,
    verified,
    verdict,
    done,
    worktree,
    parallel,
  };
}

function refused(r: { code: number | null; err: string }, pattern: RegExp, code = 8) {
  assert.match(r.err, pattern);
  assert.equal(r.code, code);
}

describe("who may approve", () => {
  for (const by of ["implementer", "Codeneym:Implementer", "codeneym:implementer 2", "implementer-2"])
    it(`the author isn't independent as "${by}"`, () => {
      const s = setup();
      s.done();
      s.verdict(by, "approve", "T1");
      s.pass();
      refused(s.verified("T1"), /^CN_TASK_REVIEW_REQUIRED.*own author/);
    });
  it("main can't approve its own task as lead", () => {
    const s = setup();
    s.done("--owner", "main");
    s.verdict("lead", "approve", "T1");
    s.pass();
    refused(s.verified("T1"), /^CN_TASK_REVIEW_REQUIRED/);
    s.verdict("codeneym:reviewer", "approve", "T1");
    assert.equal(s.verified("T1").code, 0);
  });
  it("an interrogation can object, but can't replace or undo a review", () => {
    const s = setup();
    s.done();
    s.pass();
    s.verdict("codeneym:interrogator", "approve", "T1", "interrogate");
    refused(s.verified("T1"), /^CN_TASK_REVIEW_REQUIRED/);
    s.verdict("codeneym:reviewer", "changes", "T1");
    s.verdict("codeneym:interrogator", "approve", "T1", "interrogate");
    refused(s.verified("T1"), /latest verdict is changes by codeneym:reviewer/);
    s.verdict("codeneym:reviewer", "approve", "T1");
    s.verdict("codeneym:interrogator", "changes", "T1", "interrogate");
    refused(s.verified("T1"), /latest verdict is changes by codeneym:interrogator/);
    s.verdict("codeneym:interrogator", "approve", "T1", "interrogate");
    assert.equal(s.verified("T1").code, 0);
  });
  it("lowering the level after dispatch doesn't remove the review", () => {
    const s = setup();
    s.done();
    s.pass();
    assert.equal(s.cli("run", "init", ...W, "--level", "2", "--playbook", "feature").code, 0);
    refused(s.verified("T1"), /^CN_TASK_REVIEW_REQUIRED/);
  });
  it("an approval of a diff without the task's files covers nothing", () => {
    const s = setup();
    s.put("src/b.ts", "export const b = 2;\n");
    s.make("T1", "src/a.ts");
    s.task("dispatch", "T1");
    s.report("T1", "src/a.ts");
    const c = s.task("collect", "T1");
    assert.match(c.out, /reported but not changed: src\/a\.ts/);
    s.verdict("codeneym:reviewer", "approve", "T1");
    s.pass();
    refused(s.verified("T1"), /^CN_TASK_REVIEW_REQUIRED.*none of T1's files/);
  });
});

describe("the ship check covers the whole change", () => {
  const check = (s: ReturnType<typeof setup>, ...more: string[]) =>
    s.cli("verdict", "check", ...W, "--base", "HEAD", ...more);
  it("ignores an approval for one of several tasks", () => {
    const s = setup();
    s.git("add", ".codeneym/.gitignore");
    s.git("commit", "-q", "-m", "codeneym");
    s.make("T1", "src/a.ts");
    s.make("T2", "src/b.ts");
    s.put("src/a.ts", "export const a = 2;\n");
    s.verdict("codeneym:reviewer", "approve", "T1");
    assert.equal(check(s).code, 0, "T1 is the whole change so far");
    s.put("src/b.ts", "export const b = 2;\n");
    s.verdict("codeneym:reviewer", "approve", "T1");
    assert.equal(check(s).code, 7);
    assert.equal(check(s, "--task", "T1").code, 0);
    s.verdict("codeneym:reviewer", "approve", null);
    assert.equal(check(s).code, 0);
  });
  it("ignores authors, and says when main reviewed", () => {
    const s = setup("2");
    s.put("src/a.ts", "export const a = 2;\n");
    s.verdict("implementer", "approve", null);
    assert.equal(check(s).code, 7);
    s.verdict("main", "approve", null);
    const r = check(s);
    assert.equal(r.code, 0);
    assert.match(r.out, /not independent/);
  });
  it("an interrogator's approval alone isn't a review, unless that is what was asked", () => {
    const s = setup();
    s.put("src/a.ts", "export const a = 2;\n");
    s.verdict("codeneym:interrogator", "approve", null, "interrogate");
    assert.equal(check(s).code, 7);
    assert.equal(check(s, "--kind", "interrogate").code, 0);
  });
});

describe("changes are observed, not taken from the report", () => {
  function strayed(reported = "src/a.ts") {
    const s = setup();
    s.make("T1", "src/a.ts");
    s.task("dispatch", "T1");
    s.put("src/a.ts", "export const a = 2;\n");
    s.put("src/b.ts", "export const b = 2;\n");
    s.report("T1", reported);
    const c = s.task("collect", "T1");
    assert.equal(c.code, 0, c.err);
    return { ...s, out: c.out };
  }
  it("notices an unreported edit in the main tree", () => {
    assert.match(strayed().out, /SCOPE VIOLATION.*src\/b\.ts/);
  });
  it("doesn't blame the worker for edits from before the dispatch, or for commits", () => {
    const s = setup();
    s.put("src/b.ts", "export const b = 5;\n");
    s.put("notes.txt", "mine\n");
    s.done();
    assert.doesNotMatch(s.task("scope", "T1", "--decision", "accept", "--reason", "x").out, /src\/b/);
    const u = setup();
    u.put("src/b.ts", "export const b = 5;\n");
    u.make("T1", "src/a.ts");
    u.task("dispatch", "T1");
    u.git("add", ".");
    u.git("commit", "-q", "-m", "earlier work");
    u.put("src/a.ts", "export const a = 2;\n");
    u.report("T1", "src/a.ts");
    assert.doesNotMatch(u.task("collect", "T1").out, /SCOPE VIOLATION/);
  });
  it("notices it in a worktree, also when the worker committed or merged main", () => {
    const s = setup();
    s.make("T1", "src/a.ts", "--isolation", "worktree");
    const wt = s.worktree();
    s.task("dispatch", "T1");
    s.put("src/c.ts", "export const c = 1;\n");
    s.git("add", "src/c.ts");
    s.git("commit", "-q", "-m", "main moved on");
    const inWt = (...a: string[]) => execFileSync("git", a, { cwd: wt, encoding: "utf8" });
    inWt("merge", "-q", "main");
    s.put("src/a.ts", "export const a = 2;\n", wt);
    s.put("src/b.ts", "export const b = 2;\n", wt);
    inWt("add", "src/a.ts", "src/b.ts");
    inWt("commit", "-q", "-m", "work");
    s.report("T1", "src/a.ts", wt);
    const r = s.task("collect", "T1", "--from", wt);
    assert.equal(r.code, 0, r.err);
    assert.match(r.out, /SCOPE VIOLATION.*src\/b\.ts/);
    assert.doesNotMatch(r.out, /src\/c\.ts/);
  });
  it("doesn't blame the worker for commits its worktree started with", () => {
    const s = setup();
    s.git("switch", "-q", "-c", "ahead");
    s.put("src/b.ts", "export const b = 7;\n");
    s.git("commit", "-q", "-am", "newer work on another branch");
    s.git("switch", "-q", "main");
    s.make("T1", "src/a.ts", "--isolation", "worktree");
    const wt = join(mkdtempSync(join(tmpdir(), "cn-enforce-wt-")), "w");
    s.git("worktree", "add", "-q", "-b", "w", wt, "ahead");
    s.task("dispatch", "T1");
    s.put("src/a.ts", "export const a = 2;\n", wt);
    s.report("T1", "src/a.ts", wt);
    assert.doesNotMatch(s.task("collect", "T1", "--from", wt).out, /SCOPE VIOLATION/);
    assert.equal(s.task("integrate", "T1").code, 0);
    assert.equal(s.get("src/b.ts"), "export const b = 1;\n");
  });
  it("accept makes them the task's files, so the review has to cover them", () => {
    const s = strayed();
    s.verdict("codeneym:reviewer", "approve", "T1");
    s.pass();
    refused(s.verified("T1"), /^CN_TASK_SCOPE.*src\/b\.ts/);
    refused(s.task("scope", "T1", "--decision", "accept"), /^CN_ARG_MISSING/, 2);
    const ok = s.task("scope", "T1", "--decision", "accept", "--reason", "b is needed for a");
    assert.equal(ok.code, 0, ok.err);
    assert.match(s.get(`${RUN}/task-T1.md`), /files_owned: \[src\/a\.ts, src\/b\.ts\]/);
    refused(s.verified("T1"), /^CN_TASK_REVIEW_REQUIRED/);
    s.verdict("codeneym:reviewer", "approve", "T1");
    assert.equal(s.verified("T1").code, 0);
    assert.match(s.cli("journal", "show", ...W).out, /scope accepted.*src\/b\.ts.*b is needed for a/);
  });
  it("drop needs the files to be back as they were", () => {
    const s = strayed("src/a.ts, src/b.ts");
    s.verdict("codeneym:reviewer", "approve", "T1");
    s.pass();
    const drop = () => s.task("scope", "T1", "--decision", "drop", "--reason", "not needed");
    refused(drop(), /^CN_TASK_SCOPE.*still changed.*src\/b\.ts/);
    s.put("src/b.ts", "export const b = 1;\n");
    assert.equal(drop().code, 0);
    assert.equal(s.verified("T1").code, 0);
  });
});

describe("a result belongs to its attempt", () => {
  it("a retry that wrote nothing can't be collected", () => {
    const s = setup();
    s.done();
    s.task("set-status", "T1", "--status", "FAILED", "--reason", "red");
    assert.equal(s.task("dispatch", "T1").code, 0);
    refused(s.task("collect", "T1"), /^CN_RESULT_MISSING/, 1);
    assert.ok(existsSync(join(s.dir, RUN, "task-T1-result-attempt-1.md")), "kept for reference");
  });
  it("a refused dispatch leaves the result where it is", () => {
    const s = setup();
    s.done();
    s.make("T2", "src/b.ts", "--owner", "main");
    s.task("dispatch", "T2");
    refused(s.task("dispatch", "T1"), /^CN_TASK_SERIAL/);
    assert.ok(existsSync(join(s.dir, RUN, "task-T1-result.md")));
  });
  it("an old result in a reused worktree is refused", () => {
    const s = setup();
    s.make("T1", "src/a.ts", "--isolation", "worktree");
    const wt = s.worktree();
    s.report("T1", "src/a.ts", wt);
    const old = new Date(Date.now() - 60_000);
    utimesSync(join(wt, RUN, "task-T1-result.md"), old, old);
    s.task("dispatch", "T1");
    refused(s.task("collect", "T1", "--from", wt), /^CN_RESULT_MISSING.*older than the dispatch/, 1);
  });
  for (const [name, text] of [
    ["empty", ""],
    ["the template's", "- green: `<command>` → <passing output, one line>"],
  ] as const)
    it(`evidence that is ${name} is invalid`, () => {
      const s = setup();
      s.make("T1", "src/a.ts");
      s.task("dispatch", "T1");
      s.put("src/a.ts", "export const a = 2;\n");
      s.report("T1", "src/a.ts", s.dir, text);
      const r = s.task("collect", "T1");
      assert.equal(r.code, 9);
      assert.match(r.out, /## Evidence/);
    });
});

describe("evidence and done", () => {
  it("the check the contract names has to pass, not just any check", () => {
    const s = setup();
    s.done("--verify", "pnpm test a");
    s.verdict("codeneym:reviewer", "approve", "T1");
    s.pass("biome check");
    refused(s.verified("T1"), /^CN_TASK_UNVERIFIED.*pnpm test/);
    s.pass("pnpm test");
    assert.equal(s.verified("T1").code, 0);
  });
  it("a linter alone doesn't make a task VERIFIED, and the record says why", () => {
    const s = setup();
    s.done("--verify", "./bench.sh");
    s.verdict("codeneym:reviewer", "approve", "T1");
    updateLedger(s.at[1]!, SID, s.dir, (l) => {
      recordEdit(l, "src/a.ts", null);
      recordVerify(l, {
        cmd: "eslint",
        runner: "eslint",
        static: true,
        outcome: "pass",
        exit: 0,
        agentType: null,
      });
    });
    refused(s.verified("T1"), /^CN_TASK_UNVERIFIED.*only eslint passed, no test has run/);
    assert.match(s.cli("ledger", "show", ...s.at).out, /Only eslint passed: no test has run on this code/);
  });
  it("a check codeneym doesn't recognise is named, not silently counted", () => {
    const s = setup();
    s.done("--verify", "./bench.sh");
    s.verdict("codeneym:reviewer", "approve", "T1");
    s.pass();
    const r = s.verified("T1");
    assert.equal(r.code, 0, r.err);
    assert.match(r.out, /Not confirmed.*\.\/bench\.sh/);
  });
  const autonomy = (s: ReturnType<typeof setup>, predicate: object) => {
    const limits = { max_iterations: 5, max_consecutive_failures: 2, deadline: null };
    const ceiling = { commits: "none", push: false, install: false, network: false };
    const c = {
      goal: "finish the tasks",
      predicate,
      scope: ["src/**"],
      limits,
      ceiling,
      stop_conditions: [],
    };
    s.put(`${RUN}/autonomy.json`, JSON.stringify(c));
    assert.equal(s.cli("run", "autonomy", "set", ...W, "--file", `${RUN}/autonomy.json`).code, 0);
    assert.equal(s.cli("run", "autonomy", "arm", ...W).code, 0);
  };
  const tick = (s: ReturnType<typeof setup>, ...more: string[]) =>
    s.cli("run", "autonomy", "tick", ...W, "--outcome", "done", ...more);
  it("autopilot isn't done while a task is open", () => {
    const s = setup();
    autonomy(s, { type: "tasks-verified" });
    refused(tick(s), /^CN_AUTONOMY_UNPROVEN.*no tasks/);
    s.done();
    refused(tick(s), /^CN_AUTONOMY_UNPROVEN.*T1 IMPLEMENTED_NOT_VERIFIED/);
    s.verdict("codeneym:reviewer", "approve", "T1");
    s.pass();
    assert.equal(s.verified("T1").code, 0);
    assert.match(tick(s).out, /STOP: goal reached/);
  });
  it("autopilot's command has to have passed when the record can show it", () => {
    const s = setup();
    autonomy(s, { type: "command", run: "pnpm test" });
    s.pass("biome check");
    refused(tick(s, ...s.at), /^CN_AUTONOMY_UNPROVEN.*pnpm test/);
    refused(tick(s), /^CN_AUTONOMY_UNPROVEN.*--data-dir/);
    s.pass("pnpm test");
    assert.equal(tick(s, ...s.at).code, 0);
    const u = setup();
    autonomy(u, { type: "command", run: "./bench.sh" });
    const r = tick(u);
    assert.equal(r.code, 0);
    assert.match(r.out, /self-reported/);
  });
  it("a run with open tasks closes only with a reason", () => {
    const s = setup();
    s.done();
    const close = (...more: string[]) => s.cli("workspace", "update", ...W, ...more);
    refused(close("--phase", "done"), /^CN_RUN_UNFINISHED.*T1 IMPLEMENTED_NOT_VERIFIED/);
    refused(close("--status", "done"), /^CN_RUN_UNFINISHED/);
    assert.equal(close("--phase", "done", "--reason", "the user accepts T1 unverified").code, 0);
    assert.match(s.cli("journal", "show", ...W).out, /closed with open tasks.*accepts T1/);
    const u = setup();
    u.make("T1", "src/a.ts");
    assert.equal(u.cli("workspace", "update", ...W, "--status", "abandoned").code, 0);
  });
});

describe("statuses, playbooks and read-only tasks", () => {
  it("a task out of attempts can be BLOCKED, and isn't ready", () => {
    const s = setup();
    s.make("T1", "src/a.ts");
    for (let i = 0; i < 3; i++) {
      assert.equal(s.task("dispatch", "T1").code, 0);
      assert.equal(s.task("set-status", "T1", "--status", "FAILED", "--reason", "red").code, 0);
    }
    assert.match(s.cli("run", "show", ...W).out, /Ready to dispatch: none/);
    assert.equal(s.task("set-status", "T1", "--status", "BLOCKED", "--reason", "3 attempts").code, 0);
  });
  it("playbooks must exist, and follow each other unless there is a reason", () => {
    const s = setup();
    s.cli("workspace", "init", "--title", "v", "--work", "v");
    const init = (name: string) => s.cli("run", "init", "--work", "v", "--level", "2", "--playbook", name);
    refused(init("nonsense"), /^CN_ARG_INVALID.*nonsense/, 2);
    assert.equal(init("custom").code, 0);
    const to = (name: string, ...more: string[]) =>
      s.cli("run", "handoff", ...W, "--playbook", name, ...more);
    refused(to("nonsense"), /^CN_ARG_INVALID/, 2);
    refused(to("skill-dev"), /^CN_RUN_HANDOFF.*ship, harden/);
    assert.equal(to("skill-dev", "--reason", "the user asked for a skill").code, 0);
  });
  it("read-only agents run side by side and beside a writer; two writers don't", () => {
    const s = setup();
    s.make("T1", "", "--owner", "codeneym:researcher");
    s.make("T2", "", "--owner", "codeneym:interrogator");
    s.make("T3", "src/a.ts");
    s.make("T4", "src/b.ts");
    for (const id of ["T1", "T2", "T3"]) {
      const r = s.task("dispatch", id);
      assert.equal(r.code, 0, `${id} ${r.err}`);
    }
    refused(s.task("dispatch", "T4"), /^CN_TASK_SERIAL.*in progress: T3\b/);
    // What the writer changes meanwhile isn't the researcher's doing.
    s.put("src/a.ts", "export const a = 2;\n");
    s.report("T1", "");
    assert.doesNotMatch(s.task("collect", "T1").out, /SCOPE VIOLATION/);
  });
});

describe("contracts and the graph", () => {
  it("dispatch refuses template text and an implementer without files", () => {
    const s = setup();
    s.task("new", "T1", "--title", "t", "--files", "src/a.ts", "--objective", "x", "--verify", "pnpm test");
    refused(s.task("dispatch", "T1"), /^CN_TASK_INVALID.*template text/, 9);
    s.make("T2", "");
    refused(s.task("dispatch", "T2"), /^CN_TASK_INVALID.*files_owned/, 9);
    const v = s.task("validate", "T1");
    assert.equal(v.code, 9);
    assert.match(v.out, /<requirement>/);
  });
  it("files and dependencies written into a contract count everywhere", () => {
    const s = setup();
    for (const id of ["T1", "T2"]) {
      s.make(id, "");
      s.edit(`${RUN}/task-${id}.md`, "files_owned: []", "files_owned: [src/a.ts]");
    }
    assert.match(s.cli("task", "conflicts", ...W).out, /T1 ~ T2: src\/a\.ts {2}\(no dependency/);
    s.edit(`${RUN}/task-T2.md`, "depends_on: []", "depends_on: [T1]");
    assert.match(s.cli("task", "graph", ...W).out, /Ready: T1$/m);
    assert.match(s.cli("run", "show", ...W).out, /Ready to dispatch: T1$/m);
    s.edit(`${RUN}/task-T1.md`, "depends_on: []", "depends_on: [T2]");
    refused(s.cli("task", "graph", ...W), /^CN_TASK_CYCLE/);
    refused(s.task("dispatch", "T1"), /^CN_TASK_CYCLE/);
    const v = s.cli("task", "validate", ...W);
    assert.equal(v.code, 9);
    assert.match(v.out, /cycle/);
  });
  it("editing a contract after the dispatch changes nothing", () => {
    const s = setup();
    s.done();
    s.edit(`${RUN}/task-T1.md`, "files_owned: [src/a.ts]", "files_owned: [src/z.ts]");
    s.verdict("codeneym:reviewer", "approve", "T1");
    s.put("src/a.ts", "export const a = 9;\n");
    s.pass();
    refused(s.verified("T1"), /^CN_TASK_REVIEW_REQUIRED/);
  });
  it("import keeps the plan's dependencies and files, or refuses", () => {
    const s = setup();
    const one = (n: number, files: string, dep: string) =>
      `### Task ${n}: t${n}\n- Files: ${files}\n- Depends on: ${dep}\n- Verify: \`pnpm test\` → expected: pass\n- Done when: ok\n\n`;
    s.put(
      "plan.md",
      `# Plan: x\n\n${one(1, "`src/a.ts`", "none")}${one(2, "src/b.ts", "Task 1")}${one(3, "`src/c.ts` (new), src/d.ts - create", "Tasks 1 and 2")}`,
    );
    const r = s.cli("task", "import", ...W, "--plan", "plan.md");
    assert.equal(r.code, 0, r.err);
    const t3 = s.get(`${RUN}/task-T3.md`);
    assert.match(t3, /^depends_on: \[T1, T2\]$/m);
    assert.match(t3, /^files_owned: \[src\/c\.ts, src\/d\.ts\]$/m);
    s.put("bad.md", `# Plan: x\n\n${one(7, "src/x.ts", "the parser")}`);
    refused(s.cli("task", "import", ...W, "--plan", "bad.md"), /^CN_PLAN_MALFORMED.*Task 7.*the parser/, 2);
  });
});

describe("task integrate", () => {
  const LATIN1 = Buffer.from([0x63, 0x61, 0x66, 0xe9, 0x0d, 0x0a, 0x78, 0x0a]);
  function worker(files = "src/", change?: (s: ReturnType<typeof setup>, wt: string) => void) {
    const s = setup();
    s.make("T1", files, "--isolation", "worktree");
    const wt = s.worktree();
    assert.equal(s.task("dispatch", "T1").code, 0);
    if (change) change(s, wt);
    else s.put("src/a.ts", "export const a = 2;\n", wt);
    s.report("T1", "src/a.ts", wt);
    const c = s.task("collect", "T1", "--from", wt);
    assert.equal(c.code, 0, c.err);
    return { ...s, wt, integrate: () => s.task("integrate", "T1") };
  }
  it("brings uncommitted, new, deleted and non-UTF-8 files", () => {
    const s = worker("src/", (x, wt) => {
      x.put("src/a.ts", "export const a = 2;\n", wt);
      x.put("src/deep/new.txt", LATIN1, wt);
      rmSync(join(wt, "src/b.ts"));
    });
    const r = s.integrate();
    assert.equal(r.code, 0, r.err);
    assert.equal(s.get("src/a.ts"), "export const a = 2;\n");
    assert.deepEqual(readFileSync(join(s.dir, "src/deep/new.txt")), LATIN1);
    assert.equal(existsSync(join(s.dir, "src/b.ts")), false);
    assert.equal(s.git("log", "--oneline").split("\n").length, 1, "nothing is committed");
    const again = s.integrate();
    assert.equal(again.code, 0, again.err);
    assert.match(again.out, /already/);
  });
  it("brings what the worker committed", () => {
    const s = worker("src/", (x, wt) => {
      x.put("src/a.ts", "export const a = 2;\n", wt);
      execFileSync("git", ["commit", "-q", "-am", "work"], { cwd: wt });
    });
    assert.equal(s.integrate().code, 0);
    assert.equal(s.get("src/a.ts"), "export const a = 2;\n");
  });
  it("writes nothing when the main tree has its own changes to one of the files", () => {
    const s = worker("src/", (x, wt) => {
      x.put("src/a.ts", "export const a = 2;\n", wt);
      x.put("src/b.ts", "export const b = 2;\n", wt);
    });
    s.put("src/b.ts", "export const b = 'mine';\n");
    refused(s.integrate(), /^CN_INTEGRATE_CONFLICT.*src\/b\.ts/);
    assert.equal(s.get("src/a.ts"), "export const a = 1;\n");
    assert.equal(s.get("src/b.ts"), "export const b = 'mine';\n");
  });
  it("doesn't overwrite a new file that both have", () => {
    const s = worker("src/", (x, wt) => x.put("src/new.ts", "theirs\n", wt));
    s.put("src/new.ts", "mine\n");
    refused(s.integrate(), /^CN_INTEGRATE_CONFLICT.*src\/new\.ts/);
    assert.equal(s.get("src/new.ts"), "mine\n");
  });
  it("waits for the scope decision and for a writer in the main tree", () => {
    const s = worker("src/a.ts", (x, wt) => {
      x.put("src/a.ts", "export const a = 2;\n", wt);
      x.put("src/b.ts", "export const b = 2;\n", wt);
    });
    refused(s.integrate(), /^CN_TASK_SCOPE/);
    assert.equal(s.task("scope", "T1", "--decision", "drop", "--reason", "not needed").code, 0);
    s.make("T2", "src/z.ts");
    assert.equal(s.task("dispatch", "T2").code, 0);
    refused(s.integrate(), /^CN_TASK_SERIAL.*T2/);
    s.task("set-status", "T2", "--status", "FAILED", "--reason", "stop");
    assert.equal(s.integrate().code, 0);
    assert.equal(s.get("src/b.ts"), "export const b = 1;\n", "dropped files stay behind");
  });
  it("refuses files that changed after the result was collected", () => {
    const s = worker();
    s.put("src/a.ts", "export const a = 3;\n", s.wt);
    refused(s.integrate(), /^CN_INTEGRATE_CONFLICT.*after its result was collected/);
  });
  it("then the task can be reviewed and VERIFIED, also when main approves", () => {
    const s = worker();
    assert.equal(s.integrate().code, 0);
    s.pass();
    s.verdict("main", "approve", "T1");
    const r = s.verified("T1");
    assert.equal(r.code, 0, r.err);
  });
  it("an accepted file is brought too", () => {
    const s = worker("src/a.ts", (x, wt) => {
      x.put("src/a.ts", "export const a = 2;\n", wt);
      x.put("src/b.ts", "export const b = 2;\n", wt);
    });
    assert.equal(s.task("scope", "T1", "--decision", "accept", "--reason", "needed").code, 0);
    assert.equal(s.integrate().code, 0);
    assert.equal(s.get("src/b.ts"), "export const b = 2;\n");
  });
});

describe("runs from an older version", () => {
  it("work without the new fields", () => {
    const s = setup();
    s.make("T1", "src/a.ts");
    s.task("dispatch", "T1");
    const p = `${RUN}/run.json`;
    const run = JSON.parse(s.get(p));
    delete run.tasks.T1.dispatch.tree;
    delete run.tasks.T1.dispatch.level;
    s.put(p, JSON.stringify(run));
    s.put("src/a.ts", "export const a = 2;\n");
    s.report("T1", "src/a.ts");
    const c = s.task("collect", "T1");
    assert.equal(c.code, 0, c.err);
    assert.match(c.out, /couldn't be compared/);
    s.verdict("codeneym:reviewer", "approve", "T1");
    s.pass();
    assert.equal(s.verified("T1").code, 0);
  });
});

describe("the executable bit and symlinks", () => {
  const executable = (base: string, file: string) => {
    if (process.platform === "win32")
      execFileSync("git", ["update-index", "--chmod=+x", file], { cwd: base, encoding: "utf8" });
    else chmodSync(join(base, file), 0o755);
  };
  it("a worker that only made a file executable changed it", () => {
    const s = setup();
    s.make("T1", "src/a.ts");
    s.task("dispatch", "T1");
    executable(s.dir, "src/b.ts");
    s.report("T1", "");
    assert.match(s.task("collect", "T1").out, /SCOPE VIOLATION: .*src\/b\.ts/);
  });
  it("after the result, it makes the lead an author", () => {
    const s = setup();
    s.done();
    executable(s.dir, "src/a.ts");
    s.verdict("main", "approve", "T1");
    s.pass();
    refused(s.verified("T1"), /^CN_TASK_REVIEW_REQUIRED/);
  });
  it("integrate brings it over, or names it where that isn't possible", () => {
    const s = setup();
    const wt = s.worktree();
    s.make("T1", "src/a.ts", "--isolation", "worktree");
    s.task("dispatch", "T1");
    executable(wt, "src/a.ts");
    s.report("T1", "src/a.ts", wt);
    assert.equal(s.task("collect", "T1", "--from", wt).code, 0);
    const r = s.task("integrate", "T1");
    if (process.platform === "win32") {
      refused(r, /^CN_INTEGRATE_CONFLICT.*src\/a\.ts.*git update-index --chmod=\+x/);
      executable(s.dir, "src/a.ts");
      assert.match(s.task("integrate", "T1").out, /already in the main tree/);
    } else {
      assert.equal(r.code, 0, r.err);
      assert.ok(statSync(join(s.dir, "src/a.ts")).mode & 0o100);
    }
  });
  it("a result collected by an older version isn't taken for edited", () => {
    const s = setup();
    s.done();
    const p = `${RUN}/run.json`;
    const run = JSON.parse(s.get(p));
    run.tasks.T1.collected = ownedContent(s.dir, ["src/a.ts"]);
    s.put(p, JSON.stringify(run));
    s.verdict("main", "approve", "T1");
    s.pass();
    assert.equal(s.verified("T1").code, 0);
  });
});
