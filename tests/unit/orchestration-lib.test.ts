// Unit tests for the Stage 3.1 orchestration library: task contracts, status model, file
// ownership, run graph, autonomy contract, journal redaction, bar check and patch-id.

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { isTestFile, scanDiff } from "../../src/lib/bar-check.ts";
import { appendJournal, formatEntry, readJournal } from "../../src/lib/journal.ts";
import { patchId } from "../../src/lib/patch-id.ts";
import {
  type AutonomyState,
  findCycle,
  missingDependencies,
  newRun,
  type RunTask,
  readyTasks,
  tickAutonomy,
  topoOrder,
  validateAutonomy,
} from "../../src/lib/run.ts";
import {
  defaultBody,
  globsOverlap,
  normalisePath,
  ownershipOverlaps,
  parseResult,
  parseTask,
  renderTask,
  STATUSES,
  scopeViolations,
  type TaskContract,
  TRANSITIONS,
} from "../../src/lib/task.ts";

const base: TaskContract = {
  id: "T1",
  title: "Add CSV parser",
  status: "NOT_STARTED",
  level: 3,
  owner: "codeneym:implementer",
  depends_on: [],
  files_owned: ["src/import/csv.ts", "tests/import/**"],
  files_read: [],
  isolation: "none",
  skills: ["test-first"],
  permissions: { commits: false, installs: false, network: false },
  approval_required: [],
  timeout_turns: 60,
  attempt: 1,
};

function rt(depends_on: string[], status: RunTask["status"] = "NOT_STARTED"): RunTask {
  return {
    status,
    owner: "codeneym:implementer",
    depends_on,
    files_owned: [],
    isolation: "none",
    attempt: 1,
    dispatch: null,
    verified: null,
    scopeViolations: [],
    updatedAt: "",
  };
}

describe("task contract", () => {
  it("round-trips through render and parse", () => {
    const md = renderTask({ ...base, depends_on: ["T0"] }, defaultBody(base, "w", "Parse CSV.", "pnpm test"));
    const p = parseTask(md);
    assert.deepEqual(p.errors, []);
    assert.equal(p.task.title, "Add CSV parser");
    assert.deepEqual(p.task.files_owned, ["src/import/csv.ts", "tests/import/**"]);
    assert.deepEqual(p.task.depends_on, ["T0"]);
    assert.equal(p.task.permissions.commits, false);
    assert.match(p.body, /## Acceptance criteria/);
  });
  it("reports missing required fields and sections", () => {
    const p = parseTask("---\nschema: codeneym.task/1\nid: X9\nstatus: DONE\n---\n\n## Objective\nx\n");
    const all = p.errors.join("\n");
    assert.match(all, /id "X9"/);
    assert.match(all, /title is required/);
    assert.match(all, /status must be one of/);
    assert.match(all, /owner is required/);
    assert.match(all, /files_owned is required/);
    assert.match(all, /missing section ## Acceptance criteria/);
    assert.match(all, /missing section ## Verification/);
  });
  it("rejects self-dependency, absolute paths and unknown permissions", () => {
    const md = renderTask(
      { ...base, depends_on: ["T1"], files_owned: ["/etc/passwd", "../x"] },
      defaultBody(base, "w"),
    );
    const p = parseTask(md.replace("  network: false", "  network: false\n  deploy: true"));
    const all = p.errors.join("\n");
    assert.match(all, /cannot depend on itself/);
    assert.match(all, /"\/etc\/passwd" must be a repository-relative glob/);
    assert.match(all, /"\.\.\/x"/);
    assert.match(all, /unknown permission deploy/);
  });
  it("quotes titles that YAML would misread", () => {
    const md = renderTask({ ...base, title: "true" }, defaultBody(base, "w"));
    assert.equal(parseTask(md).task.title, "true");
  });
});

describe("status model", () => {
  it("VERIFIED can only go back to FAILED and is only reachable from IMPLEMENTED_NOT_VERIFIED", () => {
    assert.deepEqual(TRANSITIONS.VERIFIED, ["FAILED"]);
    for (const s of STATUSES)
      assert.equal(TRANSITIONS[s].includes("VERIFIED"), s === "IMPLEMENTED_NOT_VERIFIED", s);
  });
  it("every transition target is a known status", () => {
    for (const s of STATUSES) for (const t of TRANSITIONS[s]) assert.ok(STATUSES.includes(t));
  });
});

describe("result report", () => {
  const ok =
    "---\nschema: codeneym.result/1\ntask: T1\nstatus: IMPLEMENTED_NOT_VERIFIED\nagent: codeneym:implementer\nfiles_changed: [src/a.ts]\n---\n\n## Summary\nx\n\n## Evidence\n- green\n";
  it("accepts a valid result", () => {
    const r = parseResult(ok);
    assert.deepEqual(r.errors, []);
    assert.deepEqual(r.result.files_changed, ["src/a.ts"]);
  });
  it("refuses a worker claiming VERIFIED", () => {
    assert.match(
      parseResult(ok.replace("IMPLEMENTED_NOT_VERIFIED", "VERIFIED")).errors.join(),
      /cannot claim VERIFIED/,
    );
  });
  it("needs ## Blockers when BLOCKED", () => {
    assert.match(parseResult(ok.replace("IMPLEMENTED_NOT_VERIFIED", "BLOCKED")).errors.join(), /Blockers/);
  });
});

describe("file ownership", () => {
  it("detects overlaps conservatively", () => {
    assert.equal(globsOverlap("src/a.ts", "src/a.ts"), true);
    assert.equal(globsOverlap("src/a.ts", "src/b.ts"), false);
    assert.equal(globsOverlap("src/**", "src/a/b.ts"), true);
    assert.equal(globsOverlap("src/*.ts", "src/a/b.ts"), false);
    assert.equal(globsOverlap("src/**", "src/lib/*.ts"), true);
    assert.equal(globsOverlap("src/api/**", "src/ui/**"), false);
    assert.equal(globsOverlap("**/*.ts", "docs/**"), true, "unsure → overlap");
  });
  it("a folder covers everything in it, however it's written", () => {
    for (const [a, b] of [
      ["src/auth", "src/auth/login.ts"],
      ["src/auth/", "src/auth/login.ts"],
      ["src/auth/", "src/auth"],
      ["./src/a.ts", "src/a.ts"],
      ["src/auth", "src/auth/*.ts"],
      ["src/auth", "src/*/login.ts"],
      ["src/auth", "**/*.ts"],
      [".", "src/a.ts"],
    ] as const) {
      assert.equal(globsOverlap(a, b), true, `${a} ~ ${b}`);
      assert.equal(globsOverlap(b, a), true, `${b} ~ ${a}`);
    }
    for (const [a, b] of [
      ["src/auth", "src/authors.ts"],
      ["src/auth", "src/*.ts"],
      ["src/a.ts", "**/*.test.ts"],
    ] as const)
      assert.equal(globsOverlap(a, b), false, `${a} ~ ${b}`);
  });
  it("a known folder isn't taken for a file because of a dot in its name", () => {
    const known = (p: string) => p === "src/api.v2" || p === "src/ui";
    for (const [a, b] of [
      ["src/api.v2", "src/api.v2/**"],
      ["src/api.v2", "src/*/x.ts"],
    ] as const) {
      assert.equal(globsOverlap(a, b), false, "unknown: looks like a file");
      assert.equal(globsOverlap(a, b, known), true, `${a} ~ ${b}`);
      assert.equal(globsOverlap(b, a, known), true, `${b} ~ ${a}`);
    }
    for (const g of ["src/*.ts", "*.toml", "lib/**"])
      assert.equal(globsOverlap("src/ui", g, known), false, g);
  });
  it("knows other spellings of a path", () => {
    for (const p of ["src/./auth/a.ts", "src//auth/a.ts", "./src/.//./auth/a.ts", "src\\.\\auth\\a.ts"])
      assert.equal(normalisePath(p), "src/auth/a.ts", p);
    assert.equal(normalisePath("src/.hidden/a..b/.x"), "src/.hidden/a..b/.x");
    for (const p of ["/", ".", "./"]) assert.equal(normalisePath(p), "", p);
    assert.equal(globsOverlap("src/./auth/login.ts", "src/auth/**"), true);
  });
  it("files in an owned folder are in scope", () => {
    assert.deepEqual(
      scopeViolations(["src/auth/x/y.ts", "./src/b.ts", "src/authors.ts"], ["./src/auth/", "src/b.ts"]),
      ["src/authors.ts"],
    );
  });
  it("lists overlapping pairs", () => {
    assert.deepEqual(ownershipOverlaps(["src/a.ts", "docs/x.md"], ["src/**"]), [["src/a.ts", "src/**"]]);
  });
  it("finds scope violations", () => {
    assert.deepEqual(
      scopeViolations(["src/import/csv.ts", "tests/import/a.test.ts", "package.json"], base.files_owned),
      ["package.json"],
    );
  });
});

describe("run graph", () => {
  it("finds cycles", () => {
    assert.deepEqual(findCycle({ T1: rt(["T2"]), T2: rt(["T3"]), T3: rt(["T1"]) }), ["T1", "T2", "T3", "T1"]);
    assert.equal(findCycle({ T1: rt([]), T2: rt(["T1"]) }), null);
  });
  it("orders dependencies first with numeric ids", () => {
    assert.deepEqual(topoOrder({ T10: rt([]), T2: rt(["T10"]), T1: rt([]), "T2.1": rt(["T2"]) }), [
      "T1",
      "T10",
      "T2",
      "T2.1",
    ]);
  });
  it("throws on a cycle", () => {
    assert.throws(() => topoOrder({ T1: rt(["T1"]) }), /cycle/);
  });
  it("lists ready tasks and missing dependencies", () => {
    const tasks = {
      T1: rt([], "VERIFIED"),
      T2: rt(["T1"]),
      T3: rt(["T2"]),
      T4: rt([], "FAILED"),
      T5: rt(["T9"]),
    };
    assert.deepEqual(readyTasks({ tasks }), ["T2", "T4"]);
    assert.deepEqual(missingDependencies(tasks), [["T5", "T9"]]);
  });
  it("new runs record the playbook chain", () => {
    const r = newRun("w", 3, "feature", "goal");
    assert.equal(r.chain[0]!.playbook, "feature");
    assert.equal(r.schema, "codeneym.run/1");
  });
});

describe("autonomy contract", () => {
  const good = {
    goal: "All tasks in the plan VERIFIED",
    predicate: { type: "command", run: "pnpm check", expect: "exit 0" },
    scope: ["src/**", "tests/**"],
    limits: { max_iterations: 3, max_consecutive_failures: 2, deadline: null },
    ceiling: { commits: "none", push: false, install: false, network: false },
    stop_conditions: ["user says stop"],
  };
  it("accepts a well-formed contract", () => {
    assert.deepEqual(validateAutonomy(good), []);
  });
  it("refuses push, unbounded scope, missing predicate and silly limits", () => {
    const bad = {
      ...good,
      predicate: undefined,
      scope: ["**"],
      limits: { max_iterations: 1000, max_consecutive_failures: 0, deadline: "soon" },
      ceiling: { ...good.ceiling, push: true },
      extra: 1,
    };
    const all = validateAutonomy(bad).join("\n");
    for (const re of [
      /predicate is required/,
      /scope must name project paths/,
      /max_iterations/,
      /max_consecutive_failures/,
      /deadline/,
      /push must be false/,
      /unknown key extra/,
    ])
      assert.match(all, re);
  });
  it("stops at limits and on consecutive failures", () => {
    const s: AutonomyState = {
      contract: good as never,
      armed: true,
      armedAt: null,
      iterations: 0,
      consecutiveFailures: 0,
      stopped: null,
    };
    assert.equal(tickAutonomy(s, "fail"), null);
    assert.match(tickAutonomy(s, "fail") ?? "", /2 consecutive failed/);
    assert.equal(s.armed, false);
    s.armed = true;
    s.stopped = null;
    s.consecutiveFailures = 0;
    assert.match(tickAutonomy(s, "pass") ?? "", /iteration limit 3/);
    const t: AutonomyState = { ...s, armed: true, stopped: null, iterations: 0 };
    assert.match(tickAutonomy(t, "done") ?? "", /goal reached/);
    assert.equal(tickAutonomy({ ...t, armed: false, stopped: null }, "pass"), "not armed");
  });
});

describe("journal", () => {
  it("redacts secrets and flattens newlines", () => {
    const line = formatEntry(
      { actor: "main", event: "ran\ncmd", outcome: "API_KEY=abc123 done" },
      new Date("2026-12-20T10:00:00Z"),
    );
    assert.equal(line, "2026-12-20 10:00:00 · main · - · ran cmd · API_KEY=[REDACTED] done");
  });
  it("appends and reads back", () => {
    const dir = mkdtempSync(join(tmpdir(), "cn-j-"));
    appendJournal(dir, "w", { actor: "main", event: "one" });
    appendJournal(dir, "w", { actor: "main", event: "two", task: "T1" });
    const lines = readJournal(dir, "w");
    assert.equal(lines.length, 2);
    assert.match(lines[1]!, / · T1 · two · -$/);
    assert.equal(readJournal(dir, "w", 1).length, 1);
    assert.match(readFileSync(join(dir, ".codeneym", "run", "w", "journal.md"), "utf8"), /^# Run journal: w/);
  });
});

describe("bar check", () => {
  const diff = [
    "diff --git a/tests/a.test.ts b/tests/a.test.ts",
    "--- a/tests/a.test.ts",
    "+++ b/tests/a.test.ts",
    "@@ -1,3 +1,3 @@",
    "-  assert.equal(x, 1);",
    "-  expect(y).toBe(2);",
    "+it.skip('parses', () => {",
    "+  // @ts-ignore",
    "diff --git a/tests/old.test.ts b/tests/old.test.ts",
    "--- a/tests/old.test.ts",
    "+++ /dev/null",
    "@@ -1 +0,0 @@",
    "-test('x', () => {})",
    "diff --git a/src/a.py b/src/a.py",
    "--- a/src/a.py",
    "+++ b/src/a.py",
    "@@ -10,0 +11,1 @@",
    "+import os  # noqa",
  ].join("\n");
  it("flags skips, suppressions, deleted tests and fewer assertions", () => {
    const f = scanDiff(diff);
    assert.deepEqual(
      f.map((x) => `${x.kind}:${x.file}:${x.line ?? ""}`),
      [
        "skip:tests/a.test.ts:1",
        "suppression:tests/a.test.ts:2",
        "weakened-assertion:tests/a.test.ts:",
        "deleted-test:tests/old.test.ts:",
        "suppression:src/a.py:11",
      ],
    );
  });
  it("is quiet on a clean diff", () => {
    assert.deepEqual(
      scanDiff("diff --git a/src/x.ts b/src/x.ts\n--- a/src/x.ts\n+++ b/src/x.ts\n@@ -1 +1 @@\n-a\n+b\n"),
      [],
    );
  });
  it("recognises test files", () => {
    for (const p of ["tests/a.ts", "src/a.test.ts", "pkg/a_test.go", "test_x.py", "src/__tests__/b.js"])
      assert.ok(isTestFile(p), p);
    assert.equal(isTestFile("src/contest.ts"), false);
  });
});

describe("patch-id", () => {
  it("is stable across a rebase and changes with the code", () => {
    const repo = mkdtempSync(join(tmpdir(), "cn-pid-"));
    const g = (...a: string[]) => execFileSync("git", a, { cwd: repo, encoding: "utf8" }).trim();
    g("init", "-q", "-b", "main");
    g("config", "user.email", "t@example.invalid");
    g("config", "user.name", "T");
    writeFileSync(join(repo, "a.txt"), "1\n");
    writeFileSync(join(repo, "b.txt"), "x\n");
    g("add", ".");
    g("commit", "-q", "-m", "init");
    g("checkout", "-q", "-b", "feat");
    writeFileSync(join(repo, "a.txt"), "1\n2\n");
    g("commit", "-q", "-am", "feat");
    const before = patchId(repo, "main", "feat");
    assert.match(before ?? "", /^[0-9a-f]{40}$/);
    g("checkout", "-q", "main");
    writeFileSync(join(repo, "b.txt"), "y\n");
    g("commit", "-q", "-am", "unrelated");
    g("checkout", "-q", "feat");
    g("rebase", "-q", "main");
    assert.equal(patchId(repo, "main", "feat"), before, "same code after rebase");
    writeFileSync(join(repo, "a.txt"), "1\n3\n");
    g("commit", "-q", "-am", "change");
    assert.notEqual(patchId(repo, "main", "feat"), before);
    assert.equal(patchId(repo, "feat", "feat"), null, "empty diff");
  });
});
