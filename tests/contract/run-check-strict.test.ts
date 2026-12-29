// What must not make a run look finished: each of these was once shown as passed.

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { recordVerify, updateLedger } from "../../src/lib/ledger.ts";
import {
  autopilot,
  check,
  collect,
  defer,
  finished,
  is,
  tested,
  text,
  tick,
  track,
  verdict,
  without,
} from "./checked.ts";
import { A, B, commit, patchRun, type Run } from "./handed-in.ts";
import { RUN, refused, W, withRun } from "./session.ts";

const REVIEWER = "codeneym:reviewer";
const AUDITOR = "codeneym:security-auditor";
const E2E = "npx playwright test";
const yes = (s: Run) => s.cli("run", "approve", ...W, "--note", "yes, go ahead");
const waive = (s: Run) => s.done(s.cli("ledger", "waive", ...s.at(), "--reason", "needs the staging server"));
/** Another repository in this folder, as scaffolding or `git clone` leaves it. */
const nested = (s: Run, folder: string) => {
  s.put(`${folder}/index.ts`, "1\n");
  execFileSync("git", ["init", "-q"], { cwd: join(s.dir, folder) });
};
/** Changed, tested, and nobody has looked at it. */
const changed = (o: Parameters<typeof withRun>[0] = {}) => {
  const s = withRun(o);
  s.edit(A, "2\n");
  tested(s);
  return s;
};

describe("a check that failed", () => {
  it("stays open after an edit, whatever else passes, until it passes or is waived for these files", () => {
    const s = withRun({ level: "2" });
    s.edit(A, "2\n");
    s.ran("pnpm test", { ok: false });
    s.edit(A, "3\n");
    tested(s, E2E);
    assert.match(is(s, "checks", "fail", /"pnpm test" failed/).next!, /ledger waive/);
    waive(s);
    is(s, "checks", "waived");
    tested(s, E2E);
    is(s, "checks", "waived");
    s.edit(A, "4\n");
    tested(s, E2E);
    is(s, "checks", "fail", /"pnpm test" failed/);
    tested(s);
    is(s, "checks", "pass");
  });
  it("of the whole project isn't covered by the check of an area", () => {
    const areas = [{ paths: [A], commands: ["test-a"] }];
    const s = withRun({ level: "2", config: { verify: { commands: ["pnpm test"], areas } } });
    s.edit(A, "2\n");
    tested(s, "test-a");
    s.ran("pnpm test", { ok: false });
    is(s, "checks", "fail", /"pnpm test" failed/);
  });
  it("isn't closed by a pass in a worktree, nor opened by a failure there", () => {
    const s = withRun({ level: "2" });
    const cwd = s.worktree();
    s.edit(A, "2\n");
    s.ran("pnpm test", { ok: false });
    s.ran("pnpm test", { cwd });
    tested(s, E2E);
    is(s, "checks", "fail", /"pnpm test" failed/);
    tested(s);
    s.ran("pnpm test", { ok: false, cwd });
    is(s, "checks", "pass");
  });
  it("counts as one of the main tree when the record doesn't say where it ran", () => {
    const s = withRun({ level: "2" });
    s.edit(A, "2\n");
    s.ran("pnpm test", { ok: false });
    tested(s, E2E);
    const file = join(s.data, "sessions", "s1.json");
    const l = s.ledger();
    for (const r of l.records) delete (r as { folder?: string }).folder;
    s.put(file.slice(s.data.length), JSON.stringify(l), s.data);
    is(s, "checks", "fail", /"pnpm test" failed/);
  });
});

describe("what git doesn't list", () => {
  it("a folder that is a repository of its own is unknown, and named", () => {
    const s = withRun({ init: ["--risk", "auth"] });
    nested(s, "app");
    for (const id of ["checks", "review", "audit"]) is(s, id, "unknown", /\bapp\//);
    s.edit(A, "2\n");
    tested(s);
    s.approve(null);
    verdict(s, "audit", "approve", AUDITOR);
    for (const id of ["checks", "review", "audit"]) is(s, id, "unknown", /\bapp\//);
  });
  it("worktrees aren't such folders", () => {
    const s = changed();
    s.git("worktree", "add", "-q", "-b", "one", join(s.dir, "wt"));
    nested(s, ".claude/worktrees/x");
    s.approve(null);
    assert.equal(check(s).by.review!.outcome, "pass");
    is(s, "checks", "pass");
  });
  it("a file that git ignores and a task owns is unknown, and named", () => {
    const s = withRun({ level: "2" });
    s.put(".git/info/exclude", "src/local.ts\n");
    s.make("T1", "src/local.ts");
    s.work("T1", "src/local.ts", "1\n");
    tested(s);
    s.done(s.verified("T1"));
    assert.equal(s.run().tasks.T1.verified.compared, false);
    is(s, "checks", "unknown", /src\/local\.ts/);
    s.edit(A, "2\n");
    tested(s);
    is(s, "checks", "unknown", /src\/local\.ts/);
  });
});

describe("an objection to this change", () => {
  it("counts whoever gives it and whatever task it names, until a whole review approves", () => {
    const s = changed();
    s.make("T1", A);
    s.make("T2", B);
    s.edit(B, "2\n");
    s.approve(null);
    is(s, "review", "pass");
    for (const [by, ...more] of [
      [REVIEWER, "--task", "T1"],
      ["main"],
      ["codeneym:implementer"],
      ["codeneym:interrogator", "--task", "T2"],
    ] as const) {
      verdict(s, "review", "changes", by, ...more);
      is(s, "review", "fail", new RegExp(`"changes".*${by}`));
      s.approve("T1");
      verdict(s, "review", "approve", "main");
      verdict(s, "interrogate", "approve", "codeneym:interrogator");
      is(s, "review", "fail");
      s.approve(null);
      is(s, "review", "pass");
    }
  });
  it("counts at every level", () => {
    const s = changed({ level: "1" });
    is(s, "review", "not applicable");
    verdict(s, "review", "reject", "main");
    is(s, "review", "fail", /"reject"/);
    s.approve(null);
    is(s, "review", "not applicable");
    verdict(s, "review", "reject", "main");
    s.edit(A, "3\n");
    is(s, "review", "not applicable");
  });
});

describe("an approval is of exactly these files", () => {
  it("so one without their digest is unknown", () => {
    for (const files of [undefined, null]) {
      const s = changed();
      s.approve(null);
      patchRun(s, (r) => {
        r.verdicts[0].files = files;
      });
      is(s, "review", "unknown", /codeneym:reviewer/);
    }
  });
  it("and one of a commit is compared with the files as they are", () => {
    const s = changed();
    s.git("add", A);
    s.git("commit", "-q", "-m", "work");
    s.approve(null, REVIEWER, "HEAD~1", "--head", "HEAD");
    is(s, "review", "pass");
    s.put(A, " 2\n");
    is(s, "review", "stale");
  });
  it("deleted files and a folder in the place of a file included", () => {
    const s = withRun();
    s.git("rm", "-q", A);
    s.edit(`${A}/index.ts`, "1\n");
    s.approve(null);
    is(s, "review", "pass");
    s.git("add", ".");
    s.git("commit", "-q", "-m", "folder");
    is(s, "review", "pass");
  });
  it("also for VERIFIED at level 3; an older run accepts what it accepted before", () => {
    const f = "src/x.py";
    const s = withRun();
    s.make("T1", f);
    s.work("T1", f, "def f():\n    a()\n    b()\n");
    s.approve("T1");
    s.edit(f, "def f():\n    a()\nb()\n");
    tested(s);
    refused(s.verified("T1"), /^CN_TASK_REVIEW_REQUIRED.*T1's files aren't what codeneym:reviewer approved/);
    s.approve("T1");
    patchRun(s, (r) => {
      delete r.verdicts[1].taskFiles;
    });
    refused(s.verified("T1"), /^CN_TASK_REVIEW_REQUIRED.*T1/);
    without(s, "gates");
    s.done(s.verified("T1"));
  });
});

describe("who approved", () => {
  it("isn't confirmed when that agent finished before the last edit", () => {
    const s = changed();
    s.agent(REVIEWER);
    s.edit(B, "2\n");
    verdict(s, "review", "approve", REVIEWER, ...s.at());
    is(s, "review", "pass", /couldn't confirm that codeneym:reviewer/);
    s.approve(null);
    assert.doesNotMatch(is(s, "review", "pass").why, /confirm/);
  });
  it("can't be an author of an earlier attempt, or of a deferred task whose files are in the change", () => {
    const by = "other:coder";
    const s = withRun();
    s.make("T1", A, "--owner", by);
    s.done(s.dispatch("T1"));
    s.edit(A, "2\n");
    s.done(s.task("set-status", "T1", "--status", "FAILED", "--reason", "x"));
    verdict(s, "review", "approve", by);
    is(s, "review", "fail", /don't count: other:coder/);
    const contract = `${RUN}/task-T1.md`;
    s.put(contract, s.get(contract).replace(`owner: ${by}`, "owner: codeneym:implementer"));
    s.done(s.dispatch("T1"));
    is(s, "review", "fail", /don't count: other:coder/);
    const t = withRun();
    t.make("T1", A, "--owner", by);
    t.make("T2", B);
    t.done(t.dispatch("T1"));
    t.edit(A, "2\n");
    t.done(t.task("set-status", "T1", "--status", "FAILED", "--reason", "x"));
    defer(t, "T1");
    verdict(t, "review", "approve", by);
    is(t, "review", "fail", /don't count: other:coder/);
    t.git("checkout", "-q", A);
    t.edit(B, "2\n");
    verdict(t, "review", "approve", by);
    is(t, "review", "pass", /other:coder/);
  });
});

describe("codeneym's own folder", () => {
  it("its .gitignore is no part of the change, committed or not", () => {
    const s = changed();
    s.approve(null);
    is(s, "review", "pass");
    s.git("add", "-A");
    is(s, "review", "pass");
    s.git("commit", "-q", "-m", "all");
    is(s, "review", "pass");
    s.done(s.cli("verdict", "check", ...W, "--base", s.run().base));
  });
  it("everything else is, so a reviewer sees rules that a run loosens", () => {
    const s = changed();
    s.approve(null);
    s.put(".codeneym/config.json", JSON.stringify({ version: 1, evidence: { ignore: ["**"] } }));
    is(s, "review", "stale");
    const { out } = s.done(s.cli("review-package", ...W, "--base", "HEAD"));
    const pack = s.get(/\S+review-1\.md/.exec(out)![0]);
    assert.match(pack, /\+.*"evidence"/);
    assert.doesNotMatch(pack, /\.codeneym\/\.gitignore/);
    s.approve(null);
    is(s, "review", "pass");
    s.git("add", "-A");
    is(s, "review", "pass");
  });
});

describe("approval on the full track", () => {
  const started = (auto = false) => {
    const s = withRun({ level: "2", init: ["--track", "full"] });
    s.make("T1", A);
    if (auto) autopilot(s, { type: "tasks-verified" });
    else s.done(yes(s));
    s.work("T1", A, "2\n");
    if (auto) s.done(s.cli("run", "autonomy", "disarm", ...W));
    tested(s);
    s.done(s.verified("T1"));
    is(s, "approval", "pass", auto ? /autopilot.*T1/ : /./);
    return s;
  };
  for (const auto of [false, true])
    it(`is of the contract as it is now${auto ? ", also when autopilot started the task" : ""}`, () => {
      const s = started(auto);
      const contract = `${RUN}/task-T1.md`;
      s.put(contract, s.get(contract).replace("Change it.", "Change it all."));
      is(s, "approval", "fail", /T1: its text changed/);
      assert.match(s.done(yes(s)).out, /T1\b.*VERIFIED already/);
      is(s, "approval", "pass");
      refused(yes(s), /^CN_TASK_NOT_FOUND.*nothing to approve/, 1);
    });
  it("names the autopilot when it is what covers a task now", () => {
    const s = finished({ level: "2" });
    track(s, "full");
    autopilot(s, { type: "tasks-verified" });
    is(s, "approval", "pass", /autopilot.*T1/);
  });
});

describe("the autopilot's goal", () => {
  const reached = (predicate: object) => {
    const s = withRun({ level: "2" });
    autopilot(s, predicate);
    s.edit(A, "2\n");
    tested(s);
    s.done(tick(s));
    return s;
  };
  it("was reached with the files as they were then", () => {
    const s = reached({ type: "command", run: "pnpm test" });
    is(s, "tasks", "not applicable");
    commit(s, A, "2\n");
    is(s, "tasks", "not applicable");
    s.edit(B, "2\n");
    is(s, "tasks", "stale", /goal/);
  });
  it("is self-reported when it expects something that nobody compares", () => {
    const s = reached({ type: "command", run: "pnpm test", expect: "0 warnings" });
    is(s, "tasks", "not applicable", /self-reported/);
  });
  it("isn't reached while nobody knows whether a VERIFIED task still holds", () => {
    const s = finished({ level: "2" });
    autopilot(s, { type: "tasks-verified" });
    patchRun(s, (r) => {
      r.tasks.T1.verified.files = null;
    });
    refused(tick(s), /^CN_AUTONOMY_UNPROVEN.*T1/);
  });
});

describe("checks", () => {
  it("that write a file every time get a hint where it belongs", () => {
    const s = withRun({ level: "2" });
    s.edit(A, "2\n");
    for (const n of [1, 2, 3]) {
      s.put("coverage.json", `${n}\n`);
      s.ran("pnpm test");
    }
    assert.match(is(s, "checks", "stale", /coverage\.json/).next!, /\.gitignore.*evidence\.ignore/);
  });
  it("are all kept when the config names them, however many", () => {
    const commands = Array.from({ length: 12 }, (_, i) => `test-${i}`);
    const s = withRun({ level: "2", config: { verify: { commands, required: "all" } } });
    s.edit(A, "2\n");
    for (const c of [...commands, ...commands]) s.ran(c);
    is(s, "checks", "pass", /test-0, test-1,/);
  });
  it("of an area don't cover a task's changes outside every area", () => {
    const areas = [{ paths: [A], commands: ["test-a"] }];
    const s = withRun({ level: "2", config: { verify: { areas } } });
    s.make("T1", `${A},lib/x.ts,${B}`);
    s.done(s.dispatch("T1"));
    s.edit(A, "2\n");
    s.edit("lib/x.ts", "1\n");
    collect(s, "T1", `${A}, lib/x.ts`);
    s.next("s2");
    tested(s, "test-a");
    refused(s.verified("T1"), /^CN_TASK_UNVERIFIED.*lib\/x\.ts/);
    tested(s);
    s.done(s.verified("T1"));
  });
  it("of an area are enough for a task that changed nothing else", () => {
    const areas = [{ paths: [A], commands: ["test-a"] }];
    const s = withRun({ level: "2", config: { verify: { areas } } });
    s.make("T1", `${A},${B}`);
    s.work("T1", A, "2\n");
    s.next("s2");
    tested(s, "test-a");
    s.done(s.verified("T1"));
    assert.match(text(s).out, /pass +checks/);
  });
});

describe("which check failed, and what settles that", () => {
  const edited = () => {
    const s = withRun({ level: "2" });
    s.edit(A, "2\n");
    return s;
  };
  it("every check of a line that failed is open, because nobody knows which one it was", () => {
    const s = edited();
    tested(s, "pnpm lint");
    s.ran("pnpm lint && pnpm test", { ok: false });
    assert.deepEqual(s.ledger().tested, []);
    tested(s);
    is(s, "checks", "fail", /"pnpm lint && pnpm test" failed, and pnpm lint hasn't passed here since$/);
    // The other notes go by the last one of the line, as before.
    assert.match(s.done(s.cli("ledger", "show", ...s.at())).out, /Evidence: verified/);
    s.ran("pnpm lint");
    is(s, "checks", "pass");
  });
  it("a part of the tests doesn't settle a failure of all of them", () => {
    const s = edited();
    s.ran("npx vitest run", { ok: false });
    tested(s, "npx vitest run src/a.test.ts");
    const { next } = is(s, "checks", "fail", /"npx vitest run" failed, and vitest run hasn't passed/);
    assert.match(next!, /mistyped.*`ledger waive/);
    tested(s, "npx vitest run");
    is(s, "checks", "pass");
  });
  it("but a failure of a part is settled by any later pass: red with one test, green with another", () => {
    const s = edited();
    s.ran("npx vitest run src/new.test.ts", { ok: false });
    tested(s, "npx vitest run src/a.test.ts");
    is(s, "checks", "pass");
  });
  it("the same check in two folders is two checks", () => {
    const s = edited();
    mkdirSync(join(s.dir, "app"));
    s.ran("cd app && pnpm test", { ok: false });
    tested(s);
    is(s, "checks", "fail", /pnpm test in app hasn't passed/);
    s.ran(`cd "${join(s.dir, "app")}" && pnpm test`);
    is(s, "checks", "pass");
  });
  it("is remembered when 200 newer results are there", () => {
    const s = edited();
    s.ran("npx vitest run", { ok: false });
    updateLedger(s.data, "s1", s.dir, (l) => {
      for (let i = 0; i < 250; i++)
        recordVerify(l, { cmd: E2E, runner: "playwright test", outcome: "pass", exit: 0, agentType: null });
    });
    tested(s, E2E);
    assert.equal(s.ledger().records.length, 200);
    is(s, "checks", "fail", /"npx vitest run" failed/);
    s.ran("npx vitest run");
    is(s, "checks", "pass");
  });
});

describe("results of a worktree", () => {
  it("don't reach the autopilot's goal", () => {
    const s = withRun({ level: "2" });
    const cwd = s.worktree();
    autopilot(s, { type: "command", run: "pnpm test" });
    s.edit(A, "2\n");
    s.ran("pnpm test", { cwd });
    refused(tick(s), /^CN_AUTONOMY_UNPROVEN.*"pnpm test" hasn't run/);
    s.ran("pnpm test");
    s.ran("pnpm test", { ok: false, cwd });
    s.done(tick(s));
  });
  it("are that also when the line goes there with `cd`", () => {
    const s = withRun({ level: "2" });
    const wt = s.worktree();
    s.edit(A, "2\n");
    tested(s, `cd "${wt}" && pnpm test`);
    is(s, "checks", "fail", /pnpm test ran only in a worktree/);
    tested(s, `cd "${join(s.dir, "src")}" && pnpm test`);
    is(s, "checks", "pass");
  });
  it("are dropped once it is gone", () => {
    const s = withRun({ level: "2" });
    const cwd = s.worktree();
    s.ran("pnpm test", { cwd });
    assert.equal(s.ledger().tested!.length, 1);
    s.git("worktree", "remove", "--force", cwd);
    s.ran(E2E);
    assert.deepEqual(
      s.ledger().tested!.map((t) => t.runner),
      ["playwright test"],
    );
  });
});

describe("the state that a verdict is about", () => {
  it("an objection to other files is out of date, not one to these", () => {
    const f = "src/x.py";
    const s = withRun();
    s.edit(f, "def f():\n    a()\nb()\n");
    verdict(s, "review", "changes", REVIEWER);
    is(s, "review", "fail", /"changes"/);
    s.edit(f, "def f():\n    a()\n    b()\n");
    is(s, "review", "stale", /codeneym:reviewer said "changes" about another state/);
    s.approve(null);
    is(s, "review", "pass");
    const t = withRun({ level: "1" });
    t.edit(f, "def f():\n    a()\nb()\n");
    verdict(t, "review", "changes", REVIEWER);
    t.edit(f, "def f():\n    a()\n    b()\n");
    is(t, "review", "not applicable");
  });
  it("a deleted file is gone, also when a folder that git doesn't list is in its place", () => {
    const s = withRun();
    s.put(".git/info/exclude", "*.log\n");
    s.git("rm", "-q", A);
    s.put(`${A}/x.log`, "1\n");
    s.approve(null);
    is(s, "review", "pass");
  });
  it("a file with CRLF in git is the same file, committed or not, with core.autocrlf", () => {
    const s = withRun();
    commit(s, B, "1\r\n2\r\n");
    s.git("config", "core.autocrlf", "true");
    s.edit(B, "1\r\n3\r\n");
    s.approve(null, REVIEWER, s.run().base);
    is(s, "review", "pass");
    s.git("commit", "-q", "-am", "work");
    is(s, "review", "pass");
    s.edit(A, "2\r\n");
    s.git("commit", "-q", "-am", "more");
    s.approve(null, REVIEWER, s.run().base, "--head", "HEAD");
    is(s, "review", "pass");
  });
});

describe("a folder that `task scope` accepts on the full track", () => {
  it("needs a new approval, not only when the task starts again", () => {
    const s = withRun({ level: "2", init: ["--track", "full"] });
    s.make("T1", A);
    s.done(yes(s));
    s.done(s.dispatch("T1"));
    s.edit("lib/x.ts", "1\n");
    collect(s, "T1", "lib");
    const { out } = s.done(s.task("scope", "T1", "--decision", "accept", "--reason", "needed"));
    assert.match(out, /lib\b.*T1 needs a new approval.*`run approve --work w/);
    is(s, "approval", "fail", /T1: its list of files changed/);
  });
});
