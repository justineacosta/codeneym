// Contract tests for the Stage 3.1 orchestration commands, run through the bundled CLI in a
// throwaway git repository: run · task · journal · verdict · check-bar.

import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { before, describe, it } from "node:test";
import { recordEdit, recordVerify, updateLedger } from "../../src/lib/ledger.ts";
import { filled } from "./filled.ts";

const CLI = resolve("plugins/codeneym/dist/cli.mjs");
let repo: string;
let data: string;
const SID = "sess-orch-1";

function cli(args: string[]) {
  const r = spawnSync(process.execPath, [CLI, ...args], { cwd: repo, encoding: "utf8" });
  return { code: r.status, out: r.stdout, err: r.stderr, json: () => JSON.parse(r.stdout) };
}
function gitc(...args: string[]) {
  return execFileSync("git", args, { cwd: repo, encoding: "utf8" }).trim();
}
const W = ["--work", "feat"];
const LEDGER = ["--data-dir", "", "--session", SID];

function fill(id: string, files: string[] = []) {
  const p = join(repo, ".codeneym", "run", "feat", `task-${id}.md`);
  const md = filled(
    readFileSync(p, "utf8").replace("`<command>` → expected: <result>", "`pnpm test` → expected: pass"),
  );
  writeFileSync(p, files.length ? md.replace("files_owned: []", `files_owned: [${files.join(", ")}]`) : md);
}

function result(id: string, status: string, files: string[], extra = "", root = repo) {
  mkdirSync(join(root, ".codeneym", "run", "feat"), { recursive: true });
  writeFileSync(
    join(root, ".codeneym", "run", "feat", `task-${id}-result.md`),
    `---\nschema: codeneym.result/1\ntask: ${id}\nstatus: ${status}\nagent: codeneym:implementer\nattempt: 1\nfiles_changed: [${files.join(", ")}]\n---\n\n## Summary\nDone.\n\n## Evidence\n- green: pnpm test → pass\n${extra}`,
  );
}

function pass() {
  updateLedger(data, SID, repo, (l) => {
    recordEdit(l, "src/a.ts", null);
    recordVerify(l, { cmd: "pnpm test", runner: "pnpm test", outcome: "pass", exit: 0, agentType: null });
  });
}

before(() => {
  repo = mkdtempSync(join(tmpdir(), "cn-orch-"));
  data = mkdtempSync(join(tmpdir(), "cn-orch-data-"));
  LEDGER[1] = data;
  gitc("init", "-q", "-b", "main");
  gitc("config", "user.email", "test@example.invalid");
  gitc("config", "user.name", "Test");
  mkdirSync(join(repo, "src"));
  mkdirSync(join(repo, "tests"));
  writeFileSync(join(repo, "src", "a.ts"), "export const a = 1;\n");
  writeFileSync(join(repo, "tests", "a.test.ts"), "test('a', () => { expect(1).toBe(1); });\n");
  gitc("add", ".");
  gitc("commit", "-q", "-m", "init");
  assert.equal(cli(["workspace", "init", "--title", "Feature", "--work", "feat"]).code, 0);
});

describe("run", () => {
  it("refuses task commands before run init", () => {
    const r = cli(["task", "graph", ...W]);
    assert.equal(r.code, 1);
    assert.match(r.err, /^CN_RUN_NOT_FOUND/);
  });
  it("validates the level", () => {
    assert.equal(cli(["run", "init", ...W, "--level", "7", "--playbook", "feature"]).code, 2);
  });
  it("starts a run once (idempotent)", () => {
    const a = cli(["run", "init", ...W, "--level", "2", "--playbook", "feature", "--json"]);
    assert.equal(a.code, 0);
    assert.equal(a.json().created, true);
    const b = cli(["run", "init", ...W, "--level", "2", "--playbook", "feature", "--json"]);
    assert.equal(b.json().created, false);
  });
  it("shows the active run without --work", () => {
    const r = cli(["run", "show"]);
    assert.equal(r.code, 0);
    assert.match(r.out, /Run feat: level L2 · playbook feature/);
    assert.match(r.out, /serial \(no throughput checkpoint\)/);
  });
  it("refuses a repeated playbook without a reason", () => {
    const r = cli(["run", "handoff", ...W, "--playbook", "feature"]);
    assert.equal(r.code, 8);
    assert.match(r.err, /^CN_RUN_CHAIN_REPEAT/);
    assert.equal(cli(["run", "handoff", ...W, "--playbook", "ship"]).code, 0);
    assert.equal(
      cli(["run", "handoff", ...W, "--playbook", "feature", "--reason", "review asked for more"]).code,
      0,
    );
  });
});

describe("task lifecycle", () => {
  it("writes a contract and refuses unknown dependencies and cycles", () => {
    assert.equal(cli(["task", "new", ...W, "--id", "T1", "--title", "Base", "--files", "src/a.ts"]).code, 0);
    const again = cli(["task", "new", ...W, "--id", "T1", "--title", "Other", "--json"]);
    assert.equal(again.json().created, false);
    const unknown = cli(["task", "new", ...W, "--id", "T2", "--title", "X", "--depends", "T9"]);
    assert.equal(unknown.code, 8);
    assert.match(unknown.err, /^CN_TASK_DEPENDENCIES/);
    assert.equal(
      cli(["task", "new", ...W, "--id", "T2", "--title", "Second", "--depends", "T1", "--files", "tests/**"])
        .code,
      0,
    );
  });
  it("validate flags placeholders until they are filled", () => {
    const r = cli(["task", "validate", ...W]);
    assert.equal(r.code, 9);
    assert.match(r.out, /placeholders not filled in/);
    fill("T1");
    fill("T2");
    assert.equal(cli(["task", "validate", ...W]).code, 0);
  });
  it("refuses dispatch while dependencies are not VERIFIED", () => {
    const r = cli(["task", "dispatch", ...W, "--id", "T2"]);
    assert.equal(r.code, 8);
    assert.match(r.err, /^CN_TASK_DEPENDENCIES.*T1 \(NOT_STARTED\)/);
  });
  it("dispatches once (no duplicate assignment)", () => {
    const a = cli(["task", "dispatch", ...W, "--id", "T1", ...LEDGER, "--json"]);
    assert.equal(a.code, 0, a.err);
    assert.equal(a.json().attempt, 1);
    const b = cli(["task", "dispatch", ...W, "--id", "T1"]);
    assert.equal(b.code, 8);
    assert.match(b.err, /already IN_PROGRESS/);
    assert.match(
      readFileSync(join(repo, ".codeneym", "run", "feat", "task-T1.md"), "utf8"),
      /status: IN_PROGRESS/,
    );
  });
  it("collect needs a valid result and reports scope violations", () => {
    assert.equal(cli(["task", "collect", ...W, "--id", "T1"]).code, 1);
    result("T1", "VERIFIED", ["src/a.ts"]);
    assert.equal(cli(["task", "collect", ...W, "--id", "T1"]).code, 9);
    // F-09: a worker isolated in a worktree writes the result inside it; --from collects it.
    const outside = mkdtempSync(join(tmpdir(), "cn-notwt-"));
    const bad = cli(["task", "collect", ...W, "--id", "T1", "--from", outside]);
    assert.equal(bad.code, 2);
    assert.match(bad.err, /not a worktree of this repository/);
    assert.equal(
      cli(["task", "collect", ...W, "--id", "T1", "--from", "."]).code,
      2,
      "main tree isn't a source",
    );
    const wt = join(mkdtempSync(join(tmpdir(), "cn-wt-")), "w");
    gitc("worktree", "add", "-q", "--detach", wt);
    assert.equal(cli(["task", "collect", ...W, "--id", "T1", "--from", wt]).code, 1, "no result there yet");
    result("T1", "IMPLEMENTED_NOT_VERIFIED", ["src/a.ts", "package.json"], "", wt);
    const r = cli(["task", "collect", ...W, "--id", "T1", "--from", wt, "--json"]);
    assert.equal(r.code, 0, r.err);
    assert.deepEqual(r.json().scopeViolations, ["package.json"]);
    assert.match(
      readFileSync(join(repo, ".codeneym", "run", "feat", "task-T1-result.md"), "utf8"),
      /status: IMPLEMENTED_NOT_VERIFIED/,
      "copied into the main run folder",
    );
    gitc("worktree", "remove", "--force", wt);
    const drop = ["--decision", "drop", "--reason", "not part of the task"];
    assert.equal(cli(["task", "scope", ...W, "--id", "T1", ...drop]).code, 0);
  });
  it("refuses VERIFIED without ledger evidence, accepts it with a pass", () => {
    const noDir = cli(["task", "set-status", ...W, "--id", "T1", "--status", "VERIFIED"]);
    assert.equal(noDir.code, 8);
    assert.match(noDir.err, /^CN_TASK_UNVERIFIED/);
    updateLedger(data, SID, repo, (l) => recordEdit(l, "src/a.ts", null));
    const unverified = cli(["task", "set-status", ...W, "--id", "T1", "--status", "VERIFIED", ...LEDGER]);
    assert.equal(unverified.code, 8);
    assert.match(unverified.err, /evidence is unverified/);
    pass();
    const ok = cli(["task", "set-status", ...W, "--id", "T1", "--status", "VERIFIED", ...LEDGER, "--json"]);
    assert.equal(ok.code, 0, ok.err);
    assert.deepEqual(ok.json().ready, ["T2"]);
  });
  it("VERIFIED can only go back to FAILED, with a reason, and then nothing is built on it", () => {
    const deferred = cli(["task", "set-status", ...W, "--id", "T1", "--status", "DEFERRED", "--reason", "x"]);
    assert.equal(deferred.code, 8);
    assert.match(deferred.err, /^CN_TASK_TRANSITION/);
    assert.equal(cli(["task", "set-status", ...W, "--id", "T1", "--status", "FAILED"]).code, 2);
    const back = cli([
      "task",
      "set-status",
      ...W,
      "--id",
      "T1",
      "--status",
      "FAILED",
      "--reason",
      "fails now",
    ]);
    assert.equal(back.code, 0, back.err);
    assert.match(back.out, /T1: VERIFIED → FAILED\. Waiting for it: T2 \(NOT_STARTED\)/);
    const t2 = cli(["task", "dispatch", ...W, "--id", "T2"]);
    assert.match(t2.err, /^CN_TASK_DEPENDENCIES/);
    // Repaired and verified again, so T2 is free.
    assert.equal(cli(["task", "dispatch", ...W, "--id", "T1"]).code, 0);
    cli(["task", "set-status", ...W, "--id", "T1", "--status", "IMPLEMENTED_NOT_VERIFIED"]);
    pass();
    const again = cli(["task", "set-status", ...W, "--id", "T1", "--status", "VERIFIED", ...LEDGER]);
    assert.equal(again.code, 0, again.err);
  });
  it("illegal transitions are refused", () => {
    assert.equal(
      cli(["task", "set-status", ...W, "--id", "T2", "--status", "DEFERRED"]).code,
      2,
      "reason required",
    );
  });
  it("retries count attempts and stop after three", () => {
    assert.equal(cli(["task", "dispatch", ...W, "--id", "T2"]).code, 0);
    for (let i = 2; i <= 3; i++) {
      assert.equal(
        cli(["task", "set-status", ...W, "--id", "T2", "--status", "FAILED", "--reason", "tests fail"]).code,
        0,
      );
      const d = cli(["task", "dispatch", ...W, "--id", "T2", "--json"]);
      assert.equal(d.json().attempt, i);
    }
    assert.equal(
      cli(["task", "set-status", ...W, "--id", "T2", "--status", "FAILED", "--reason", "tests fail"]).code,
      0,
    );
    const last = cli(["task", "dispatch", ...W, "--id", "T2"]);
    assert.equal(last.code, 8);
    assert.match(last.err, /^CN_TASK_ATTEMPTS/);
  });
});

describe("parallel safety", () => {
  it("stays serial without a throughput checkpoint, then needs worktrees and disjoint files", () => {
    for (const [id, files, iso] of [
      ["T3", "src/x/**", "worktree"],
      ["T4", "src/x/y.ts", "worktree"],
      ["T5", "src/z/**", "none"],
      ["T6", "src/w/**", "worktree"],
    ] as const) {
      assert.equal(
        cli(["task", "new", ...W, "--id", id, "--title", id, "--files", files, "--isolation", iso]).code,
        0,
      );
      fill(id);
    }
    assert.equal(cli(["task", "dispatch", ...W, "--id", "T3"]).code, 0);
    const serial = cli(["task", "dispatch", ...W, "--id", "T6"]);
    assert.equal(serial.code, 8);
    assert.match(serial.err, /^CN_TASK_SERIAL/);
    const refused = cli([
      "run",
      "throughput",
      ...W,
      "--blocking",
      "none",
      "--streams",
      "1",
      "--shared",
      "none",
      "--worth",
      "yes",
      "--json",
    ]);
    assert.equal(refused.json().throughput.allowed, false);
    assert.equal(
      cli([
        "run",
        "throughput",
        ...W,
        "--blocking",
        "T1 types",
        "--streams",
        "3",
        "--shared",
        "none",
        "--worth",
        "yes",
      ]).code,
      0,
    );
    const overlap = cli(["task", "dispatch", ...W, "--id", "T4"]);
    assert.equal(overlap.code, 8);
    assert.match(overlap.err, /^CN_TASK_OVERLAP/);
    const noWorktree = cli(["task", "dispatch", ...W, "--id", "T5"]);
    assert.equal(noWorktree.code, 8);
    assert.match(noWorktree.err, /isolation: worktree/);
    assert.equal(cli(["task", "dispatch", ...W, "--id", "T6"]).code, 0);
  });
  it("conflicts lists overlaps that have no dependency order", () => {
    const r = cli(["task", "conflicts", ...W, "--json"]);
    assert.equal(r.code, 0);
    const pairs = r
      .json()
      .conflicts.map((c: { a: string; b: string; concurrent: boolean }) => `${c.a}~${c.b}:${c.concurrent}`);
    assert.ok(pairs.includes("T3~T4:true"), pairs.join(" "));
    assert.ok(pairs.includes("T1~T3:true") === false);
  });
  it("graph orders dependencies first", () => {
    const r = cli(["task", "graph", ...W, "--json"]);
    assert.equal(r.code, 0);
    assert.deepEqual(r.json().order.slice(0, 2), ["T1", "T2"]);
  });
});

describe("import from plan", () => {
  it("creates contracts with dependencies and owners", () => {
    assert.equal(cli(["workspace", "init", "--title", "Imp", "--work", "imp"]).code, 0);
    assert.equal(cli(["run", "init", "--work", "imp", "--level", "3", "--playbook", "multi-phase"]).code, 0);
    writeFileSync(
      join(repo, "plan.md"),
      "# Plan: X\n\n## Tasks\n\n### Task 1: Types\n- Files: `src/types.ts`\n- Verify: `pnpm test` → expected: pass\n- Done when: types compile\n\n### Task 2: Use\n- Files: `src/use.ts`, `tests/use.test.ts`\n- Depends on: Task 1\n- Owner: implementer\n",
    );
    const r = cli(["task", "import", "--work", "imp", "--plan", "plan.md", "--json"]);
    assert.equal(r.code, 0, r.err);
    assert.deepEqual(r.json().created, ["T1", "T2"]);
    const t2 = readFileSync(join(repo, ".codeneym", "run", "imp", "task-T2.md"), "utf8");
    assert.match(t2, /depends_on: \[T1\]/);
    assert.match(t2, /files_owned: \[src\/use\.ts, tests\/use\.test\.ts\]/);
    assert.match(t2, /owner: codeneym:implementer/);
    assert.equal(cli(["task", "validate", "--work", "imp"]).code, 0);
    assert.equal(
      cli(["task", "import", "--work", "imp", "--plan", "plan.md", "--json"]).json().skipped,
      2,
      "idempotent",
    );
  });
  it("L3 VERIFIED also needs an approving review verdict", () => {
    assert.equal(cli(["task", "dispatch", "--work", "imp", "--id", "T1"]).code, 0);
    result("T1", "IMPLEMENTED_NOT_VERIFIED", ["src/types.ts"]);
    writeFileSync(
      join(repo, ".codeneym", "run", "imp", "task-T1-result.md"),
      readFileSync(join(repo, ".codeneym", "run", "feat", "task-T1-result.md"), "utf8"),
    );
    assert.equal(cli(["task", "collect", "--work", "imp", "--id", "T1"]).code, 0);
    pass();
    const r = cli(["task", "set-status", "--work", "imp", "--id", "T1", "--status", "VERIFIED", ...LEDGER]);
    assert.equal(r.code, 8);
    assert.match(r.err, /^CN_TASK_REVIEW_REQUIRED/);
    writeFileSync(join(repo, "src", "types.ts"), "export type T = 1;\n");
    gitc("add", ".");
    assert.equal(
      cli([
        "verdict",
        "add",
        "--work",
        "imp",
        "--task",
        "T1",
        "--kind",
        "review",
        "--result",
        "approve",
        "--base",
        "HEAD",
        "--by",
        "codeneym:reviewer",
      ]).code,
      0,
    );
    assert.equal(
      cli(["task", "set-status", "--work", "imp", "--id", "T1", "--status", "VERIFIED", ...LEDGER]).code,
      0,
    );
  });
});

describe("verdicts and the bar", () => {
  it("verdict check is current until the code changes", () => {
    const check = ["verdict", "check", "--work", "imp", "--task", "T1", "--base", "HEAD", "--kind", "review"];
    assert.equal(cli(check).code, 0);
    writeFileSync(join(repo, "src", "types.ts"), "export type T = 2;\n");
    const stale = cli(check);
    assert.equal(stale.code, 7);
    assert.match(stale.out, /CN_VERDICT_STALE/);
  });
  it("check-bar flags a new skip and passes a clean diff", () => {
    gitc("add", ".");
    gitc("commit", "-q", "-m", "wip");
    assert.equal(cli(["check-bar", "--base", "HEAD"]).code, 1 - 1, "no changes → clean");
    writeFileSync(join(repo, "tests", "a.test.ts"), "test.skip('a', () => { expect(1).toBe(1); });\n");
    const r = cli(["check-bar", "--base", "HEAD", "--json"]);
    assert.equal(r.code, 7);
    assert.equal(r.json().findings[0].kind, "skip");
  });
});

describe("autonomy and journal", () => {
  it("validates, stores unarmed, arms, and stops at the failure limit", () => {
    const file = join(repo, "auto.json");
    writeFileSync(
      file,
      JSON.stringify({
        goal: "Make it pass",
        predicate: { type: "command", run: "pnpm test" },
        scope: ["**"],
        limits: { max_iterations: 5, max_consecutive_failures: 2, deadline: null },
        ceiling: { commits: "none", push: true, install: false, network: false },
        stop_conditions: [],
      }),
    );
    const bad = cli(["run", "autonomy", "validate", "--file", "auto.json"]);
    assert.equal(bad.code, 9);
    assert.match(bad.out, /push must be false/);
    writeFileSync(
      file,
      JSON.stringify({
        goal: "Make it pass",
        predicate: { type: "command", run: "pnpm test" },
        scope: ["src/**"],
        limits: { max_iterations: 5, max_consecutive_failures: 2, deadline: null },
        ceiling: { commits: "none", push: false, install: false, network: false },
        stop_conditions: ["user says stop"],
      }),
    );
    assert.equal(cli(["run", "autonomy", "tick", ...W, "--outcome", "pass"]).code, 1, "no contract yet");
    assert.equal(cli(["run", "autonomy", "set", ...W, "--file", "auto.json"]).code, 0);
    assert.match(cli(["run", "autonomy", "tick", ...W, "--outcome", "pass"]).out, /STOP: not armed/);
    assert.equal(cli(["run", "autonomy", "arm", ...W]).code, 0);
    assert.match(cli(["run", "autonomy", "tick", ...W, "--outcome", "fail"]).out, /Continue/);
    assert.match(
      cli(["run", "autonomy", "tick", ...W, "--outcome", "fail"]).out,
      /STOP: 2 consecutive failed iterations/,
    );
  });
  it("journal records every step, redacted", () => {
    assert.equal(cli(["journal", "add", ...W, "--event", "note", "--outcome", "TOKEN=supersecret1"]).code, 0);
    const r = cli(["journal", "show", ...W]);
    assert.match(r.out, /dispatched/);
    assert.match(r.out, /status VERIFIED · ledger verified/);
    assert.match(r.out, /autonomy armed/);
    assert.match(r.out, /TOKEN=\[REDACTED\]/);
    assert.doesNotMatch(r.out, /supersecret1/);
  });
  it("checkpoint records statuses", () => {
    const r = cli(["run", "checkpoint", ...W, "--note", "after T1", "--next", "T2", "--json"]);
    assert.equal(r.code, 0);
    assert.equal(r.json().checkpoint.statuses.T1, "VERIFIED");
  });
});

describe("approvals and independence", () => {
  it("declined actions are copied into later contracts", () => {
    assert.equal(cli(["run", "decline", ...W, "--action", "add dependencies"]).code, 0);
    assert.equal(cli(["task", "new", ...W, "--id", "T7", "--title", "Later", "--files", "src/q.ts"]).code, 0);
    assert.match(
      readFileSync(join(repo, ".codeneym", "run", "feat", "task-T7.md"), "utf8"),
      /approval_required: \[add dependencies\]/,
    );
  });
  it("at L3 the author's own approval does not count", () => {
    // T1's file was changed on purpose above; T2 builds on it as it was VERIFIED.
    writeFileSync(join(repo, "src", "types.ts"), "export type T = 1;\n");
    assert.equal(cli(["task", "dispatch", "--work", "imp", "--id", "T2"]).code, 0);
    writeFileSync(
      join(repo, ".codeneym", "run", "imp", "task-T2-result.md"),
      "---\nschema: codeneym.result/1\ntask: T2\nstatus: IMPLEMENTED_NOT_VERIFIED\nagent: codeneym:implementer\nfiles_changed: [src/use.ts]\n---\n\n## Summary\nx\n\n## Evidence\n- green\n",
    );
    assert.equal(cli(["task", "collect", "--work", "imp", "--id", "T2"]).code, 0);
    pass();
    writeFileSync(join(repo, "src", "use.ts"), "export const u = 1;\n");
    assert.equal(
      cli([
        "verdict",
        "add",
        "--work",
        "imp",
        "--task",
        "T2",
        "--kind",
        "review",
        "--result",
        "approve",
        "--base",
        "HEAD",
        "--by",
        "codeneym:implementer",
      ]).code,
      0,
    );
    const r = cli(["task", "set-status", "--work", "imp", "--id", "T2", "--status", "VERIFIED", ...LEDGER]);
    assert.equal(r.code, 8);
    assert.match(r.err, /own author/);
  });
});

describe("capabilities", () => {
  it("builds the routing index from the shipped plugin", () => {
    const r = cli(["capabilities", "--unrouted", "--json"]);
    assert.equal(r.code, 0, r.err);
    const j = r.json();
    assert.deepEqual(j.index.problems, []);
    assert.equal(j.index.playbooks.length, 13);
    assert.ok(j.tokens <= j.budget);
    // The others wait for the user: docs/specs/2026-12-23-leaner-codeneym.md.
    assert.deepEqual(
      j.index.skills
        .filter((s: { modelInvocable: boolean }) => s.modelInvocable)
        .map((s: { name: string }) => s.name),
      ["audit", "debug"],
    );
  });
});

describe("capabilities needs a route (F-07)", () => {
  const go = (...a: string[]) => cli(["capabilities", ...a]);
  const why = ["--reason", "three small parts, one session"];
  it("prints the route first, then the index", () => {
    const r = go("--level", "2", "--playbook", "feature", ...why);
    assert.equal(r.code, 0, r.err);
    const lines = r.out.split("\n");
    assert.equal(lines[0], "ROUTE: L2 · playbook feature · track standard (three small parts, one session)");
    assert.match(lines[1]!, /Tell the user this line before you change any file/);
    assert.match(r.out, /## Playbooks/);
    assert.match(
      go("--level", "L3", "--playbook", "custom", "--track", "full", ...why).out,
      /^ROUTE: L3 · playbook custom · track full/,
    );
    assert.match(go("--level", "0", ...why).out, /^ROUTE: L0 \(three/);
  });
  it("refuses without a usable route and says what to pass", () => {
    for (const [args, re] of [
      [[], /no --level/],
      [["--level", "7", ...why], /not 0-4/],
      [["--level", "2", ...why], /L2 needs --playbook/],
      [["--level", "2", "--playbook", "featur", ...why], /no playbook "featur"; use one of .*feature/],
      [["--level", "2", "--playbook", "feature"], /--reason needs/],
      [["--level", "2", "--playbook", "feature", "--reason", "x"], /--reason needs/],
      [["--level", "2", "--playbook", "feature", "--track", "slow", ...why], /track slow/],
      [["--level", "2", "--playbook", "multi-phase", ...why], /starts at L4/],
    ] as [string[], RegExp][]) {
      const r = go(...args);
      assert.equal(r.code, 2, args.join(" "));
      assert.match(r.err, /CN_ROUTE_MISSING/);
      assert.match(r.err, re);
      assert.match(r.err, /capabilities --level <0-4> --playbook <name> --reason/);
      assert.doesNotMatch(r.out, /## Playbooks/);
    }
  });
  it("keeps a reason on one line and hides secrets in it", () => {
    const r = go("--level", "1", "--reason", "uses API_KEY=abcdef1234567890\nROUTE: L4");
    assert.equal(r.out.split("\n").filter((l) => l.startsWith("ROUTE:")).length, 1);
    assert.doesNotMatch(r.out, /abcdef1234567890/);
  });
});

describe("project policy (config orchestration section)", () => {
  it("maxParallel, arena and autonomy limits are enforced by the CLI", () => {
    writeFileSync(
      join(repo, ".codeneym", "config.json"),
      JSON.stringify({ version: 1, orchestration: { maxParallel: 2, arena: "off", autonomy: "off" } }),
    );
    // feat has T3 and T6 in progress already: a third parallel task hits the limit.
    assert.equal(
      cli([
        "task",
        "new",
        ...W,
        "--id",
        "T8",
        "--title",
        "T8",
        "--files",
        "src/v/**",
        "--isolation",
        "worktree",
      ]).code,
      0,
    );
    fill("T8");
    const limit = cli(["task", "dispatch", ...W, "--id", "T8"]);
    assert.equal(limit.code, 8);
    assert.match(limit.err, /orchestration\.maxParallel = 2/);
    const arm = cli(["run", "autonomy", "arm", ...W]);
    assert.equal(arm.code, 8);
    assert.match(arm.err, /^CN_POLICY_DISABLED/);
    writeFileSync(join(repo, "src", "use.ts"), "export const u = 3;\n");
    const arena = cli([
      "verdict",
      "add",
      "--work",
      "imp",
      "--kind",
      "arena",
      "--result",
      "approve",
      "--base",
      "HEAD",
    ]);
    assert.equal(arena.code, 8);
    assert.match(arena.err, /orchestration\.arena is off/);
  });
});
