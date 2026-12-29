// The run keeps every attempt at a task, asks for a decision where one is due, and notices what another session left.

import assert from "node:assert/strict";
import { existsSync, readFileSync, realpathSync, utimesSync } from "node:fs";
import { basename, join } from "node:path";
import { describe, it } from "node:test";
import { type Attempt, CATEGORIES, type RunState } from "../../src/lib/run.ts";
import { parseResult } from "../../src/lib/task.ts";
import { openFixture } from "./fixtures.ts";
import { journal, patchRun } from "./handed-in.ts";
import { RUN, refused, type session, W, withRun } from "./session.ts";

const A = "src/a.ts";
type Run = ReturnType<typeof withRun>;

const history = (s: Run, id = "T1"): Attempt[] | undefined => (s.run() as RunState).tasks[id]!.history;
const last = (s: Run) => history(s)!.at(-1)!;
/** The parts of an attempt that aren't a time. */
const what = (a: Attempt) => [a.n, a.session, a.outcome, a.category, a.reason];
const set = (s: Run, to: string, ...more: string[]) => s.task("set-status", "T1", "--status", to, ...more);
const fail = (s: Run, category: string, to = "FAILED") =>
  s.done(set(s, to, "--reason", "no key", "--category", category));
const show = (s: Pick<Run, "cli">, ...more: string[]) => s.cli("run", "show", ...W, ...more).out;
const graph = (s: Run) => s.done(s.cli("task", "graph", ...W)).out;
const one = (o: Parameters<typeof withRun>[0] = {}, ...more: string[]) => {
  const s = withRun({ level: "2", ...o });
  s.make("T1", A, ...more);
  return s;
};
const started = (...more: string[]) => {
  const s = one({}, ...more);
  s.done(s.dispatch("T1"));
  return s;
};
const older = (s: Run) => {
  patchRun(s, (r) => delete r.gates);
  return s;
};
const YES = ["--decision", "The user gave the test key (Sam)"];
const LIST = CATEGORIES.join(", ");
/** A result with its own text under Blockers. */
const blocked = (s: Run, blockers: string, header = "", status = "BLOCKED") => {
  s.report("T1", "", s.dir, status, header);
  const file = `${RUN}/task-T1-result.md`;
  s.put(
    file,
    s.get(file).replace("## Blockers\nnone", () => `## Blockers\n${blockers}`),
  );
};

describe("the attempts at a task", () => {
  it("are all kept, with session, owner, outcome, category and reason", () => {
    const s = started();
    const first = last(s);
    assert.deepEqual(first, {
      n: 1,
      at: s.run().tasks.T1.dispatch.at,
      ended: null,
      session: "s1",
      owner: "codeneym:implementer",
      outcome: null,
      category: null,
      reason: null,
    });
    s.done(set(s, "FAILED", "--reason", "test is red", "--category", "implementation"));
    s.next("s2");
    s.done(s.dispatch("T1"));
    blocked(s, "- The API key\n  is missing.", "category: permission\n");
    s.done(s.task("collect", "T1"));
    s.done(s.dispatch("T1", ...YES));
    s.edit(A, "3\n");
    s.report("T1", A);
    s.done(s.task("collect", "T1"));
    const all = history(s)!;
    assert.deepEqual(all.map(what), [
      [1, "s1", "FAILED", "implementation", "test is red"],
      [2, "s2", "BLOCKED", "permission", "- The API key is missing."],
      [3, "s2", "IMPLEMENTED_NOT_VERIFIED", null, null],
    ]);
    for (const a of all) assert.ok(a.ended && a.ended >= a.at, JSON.stringify(a));
    assert.equal(s.run().tasks.T1.attempt, 3);
  });
  it("say VERIFIED, and FAILED with the reason if it fails after that", () => {
    const s = withRun({ level: "2" });
    s.finish("T1", A, "2\n");
    const { ended, ...rest } = last(s);
    assert.deepEqual([rest.outcome, rest.category, rest.reason], ["VERIFIED", null, null]);
    s.done(s.verified("T1"));
    assert.equal(last(s).ended, ended, "verifying again is no new end");
    s.done(set(s, "FAILED", "--reason", "broke the build", "--category", "verification"));
    assert.deepEqual(history(s)!.map(what), [[1, "s1", "FAILED", "verification", "broke the build"]]);
  });
  it("have category unknown when nobody gives one", () => {
    const s = started();
    s.done(set(s, "FAILED", "--reason", "red"));
    assert.equal(last(s).category, "unknown");
    s.done(s.dispatch("T1"));
    blocked(s, "x");
    s.done(s.task("collect", "T1"));
    assert.equal(last(s).category, "unknown");
  });
  it("aren't touched by deferring the task", () => {
    const s = started();
    fail(s, "review");
    const before = history(s);
    s.done(set(s, "DEFERRED", "--reason", "later"));
    s.done(set(s, "NOT_STARTED"));
    assert.deepEqual(history(s), before);
  });
  it("start now in a run whose earlier ones weren't kept", () => {
    const s = started();
    patchRun(s, (r) => {
      delete r.gates;
      delete r.tasks.T1.history;
    });
    fail(s, "implementation");
    assert.equal(history(s), undefined);
    s.done(s.dispatch("T1"));
    assert.deepEqual(history(s)!.map(what), [[2, "s1", null, null, null]]);
  });
  it("keep a reason as one clean line without secrets", () => {
    const token = `ghp_${"a1B2".repeat(9)}`;
    const s = started();
    refused(set(s, "FAILED", "--reason", " \n "), /^CN_ARG_MISSING.*--reason/, 2);
    s.done(set(s, "FAILED", "--reason", `red\n\u001b[31m with\u202e ${token} ${"x".repeat(400)}`));
    const { reason } = last(s);
    assert.match(reason!, /^red \[31m with \[REDACTED:github-token\] x+$/);
    assert.equal(reason!.length, 300);
    s.done(s.dispatch("T1"));
    blocked(s, `needs\t${token}\u0007`);
    s.done(s.task("collect", "T1"));
    assert.equal(last(s).reason, "needs [REDACTED:github-token]");
  });
  it("take the summary as the reason when the result names no blocker", () => {
    const s = started();
    s.report("T1", "", s.dir, "FAILED");
    s.done(s.task("collect", "T1"));
    assert.equal(last(s).reason, "Done.");
  });
});

describe("the category", () => {
  it("that is unknown is refused with the list, and nothing is written", () => {
    const s = started();
    blocked(s, "x");
    const before = s.get(`${RUN}/run.json`);
    for (const wrong of ["perms", "Permission", "security,review", "constructor"]) {
      const text = new RegExp(`^CN_ARG_INVALID.*"${wrong}".*${LIST}`);
      refused(s.task("collect", "T1", "--category", wrong), text, 2);
      refused(set(s, "FAILED", "--reason", "x", "--category", wrong), text, 2);
    }
    refused(s.task("collect", "T1", "--category="), /^CN_ARG_INVALID/, 2);
    assert.equal(s.get(`${RUN}/run.json`), before);
  });
  it("is refused for any other status", () => {
    const s = started();
    for (const to of ["VERIFIED", "IMPLEMENTED_NOT_VERIFIED", "DEFERRED", "NOT_STARTED"])
      refused(set(s, to, "--reason", "x", "--category", "review"), /^CN_ARG_INVALID.*FAILED or BLOCKED/, 2);
    s.report("T1", "");
    refused(s.task("collect", "T1", "--category", "review"), /^CN_ARG_INVALID.*IMPLEMENTED_NOT_VERIFIED/, 2);
    assert.equal(s.run().tasks.T1.status, "IN_PROGRESS");
  });
  it("of a result header counts, and the option wins over it", () => {
    const s = started();
    blocked(s, "x", "category: dependency\n", "FAILED");
    s.done(s.task("collect", "T1"));
    assert.equal(last(s).category, "dependency");
    s.done(s.dispatch("T1"));
    blocked(s, "x", "category: dependency\n", "FAILED");
    s.done(s.task("collect", "T1", "--category", "infrastructure"));
    assert.equal(last(s).category, "infrastructure");
    assert.match(journal(s), /result collected \(infrastructure\)/);
  });
  it("of a result header says nothing about finished work", () => {
    const s = started();
    s.report("T1", "", s.dir, "IMPLEMENTED_NOT_VERIFIED", "category: review\n");
    s.done(s.task("collect", "T1"));
    assert.deepEqual(what(last(s)), [1, "s1", "IMPLEMENTED_NOT_VERIFIED", null, null]);
  });
  it("that is wrong in a header makes the result invalid, with the list", () => {
    const s = started();
    blocked(s, "x", "category: perms\n");
    const r = s.task("collect", "T1");
    assert.equal(r.code, 9);
    assert.match(r.out + r.err, new RegExp(`CN_RESULT_INVALID[\\s\\S]*category must be one of ${LIST}`));
    assert.equal(s.run().tasks.T1.status, "IN_PROGRESS");
  });
  it("can be left out of the template, blank, or filled in", () => {
    const text = readFileSync("plugins/codeneym/templates/task-result.md", "utf8")
      .replace("[<path>, <path>]", "[src/a.ts]")
      .replace("status: IMPLEMENTED_NOT_VERIFIED", "status: FAILED");
    const lines = text.split("\n").filter((l) => /^# category:/.test(l));
    assert.equal(lines.length, 1);
    assert.ok(text.replace(/\n# /g, " ").includes(LIST), "it lists the values");
    const using = (line: string) => parseResult(text.replace(lines[0]!, line));
    for (const line of [lines[0]!, "category:", 'category: ""', "x: 1"]) {
      assert.deepEqual(using(line).errors, [], line);
      assert.equal(using(line).result.category, null, line);
    }
    assert.equal(using("category: security").result.category, "security");
  });
});

describe("an open decision", () => {
  const ASKS =
    /^CN_TASK_UNDECIDED.*T1.*user.*`task dispatch --id T1 --decision "<what was decided, by whom>"`/;

  it("keeps a BLOCKED task from starting until it is given, and goes into the journal", () => {
    const s = started();
    s.done(set(s, "BLOCKED", "--reason", "which key?", "--category", "requirement"));
    const before = s.get(`${RUN}/run.json`);
    const r = s.dispatch("T1");
    refused(r, ASKS);
    assert.match(r.err, /BLOCKED.*requirement.*"which key\?"/);
    assert.equal(r.err.trim().split("\n").length, 1);
    assert.equal(s.get(`${RUN}/run.json`), before);
    for (const empty of ["", "  ", "\u200b"])
      refused(s.dispatch("T1", "--decision", empty), /^CN_ARG_MISSING.*--decision/, 2);
    s.done(s.dispatch("T1", ...YES));
    assert.match(journal(s), /main · T1 · decision · The user gave the test key \(Sam\)\n.*dispatched/);
  });
  for (const c of ["permission", "approval", "security"])
    it(`is needed after a failure with category ${c}`, () => {
      const s = started();
      fail(s, c);
      refused(s.dispatch("T1"), ASKS);
      s.done(s.dispatch("T1", ...YES));
    });
  it("isn't there after any other failure", () => {
    for (const c of ["verification", "interrupted", "unknown"]) {
      const s = started();
      fail(s, c);
      assert.match(show(s), /Ready to dispatch: T1/);
      s.done(s.dispatch("T1"));
    }
  });
  it("comes from a collected result too", () => {
    const s = started();
    blocked(s, "May I install a package?", "category: approval\n", "FAILED");
    s.done(s.task("collect", "T1"));
    refused(s.dispatch("T1"), /^CN_TASK_UNDECIDED.*approval.*"May I install a package\?"/);
  });
  it("isn't lifted by deferring the task and taking it up again", () => {
    for (const to of ["BLOCKED", "FAILED"]) {
      const s = started();
      fail(s, "security", to);
      s.done(set(s, "DEFERRED", "--reason", "later"));
      assert.doesNotMatch(show(s), /Waiting:/);
      s.done(set(s, "NOT_STARTED"));
      refused(s.dispatch("T1"), ASKS);
      assert.match(show(s), /^ {2}T1: .*decision is open/m);
      assert.match(show(s), /Ready to dispatch: none/);
      s.done(s.dispatch("T1", ...YES));
    }
  });
  it("is over once the task was started with it: the next failure is judged anew", () => {
    const s = started();
    fail(s, "permission");
    s.done(s.dispatch("T1", ...YES));
    fail(s, "implementation");
    s.done(s.dispatch("T1"));
  });
  it("is named under Waiting with its category and reason, and the task isn't ready", () => {
    for (const [to, c] of [
      ["BLOCKED", "requirement"],
      ["FAILED", "security"],
    ] as const) {
      const s = started();
      fail(s, c, to);
      for (const out of [show(s), graph(s)]) {
        assert.match(out, new RegExp(`^ {2}T1: .*${to}.*decision is open.*${c}.*"no key"`, "m"));
        assert.match(out, /^Ready(?: to dispatch)?: none$/m);
      }
      const digest = JSON.stringify(s.hook("session-digest", { hook_event_name: "SessionStart" }));
      assert.match(digest, /Active run/);
      assert.doesNotMatch(digest, /ready T1/);
    }
  });
  it("doesn't lift the limit of three attempts", () => {
    const s = started();
    for (let i = 0; i < 2; i++) {
      fail(s, "permission");
      s.done(s.dispatch("T1", ...YES));
    }
    fail(s, "permission");
    const before = s.get(`${RUN}/run.json`);
    const kept = journal(s);
    refused(s.dispatch("T1", "--decision", "go on"), /^CN_TASK_ATTEMPTS/);
    refused(s.dispatch("T1"), /^CN_TASK_ATTEMPTS/);
    assert.equal(s.get(`${RUN}/run.json`), before);
    assert.equal(journal(s), kept);
    assert.equal(history(s)!.length, 3);
  });
  it("is journaled when it wasn't needed, as one short line without secrets", () => {
    const s = one();
    const token = `ghp_${"a1B2".repeat(9)}`;
    s.done(s.dispatch("T1", "--decision", `yes\n- fake · ${token} ${"y".repeat(400)}`));
    const line = journal(s)
      .split("\n")
      .find((l) => l.includes(" · decision · "))!;
    assert.match(line, /decision · yes - fake - \[REDACTED:github-token\] y+$/);
    assert.ok(line.split(" · decision · ")[1]!.length <= 300);
  });
  it("is only a warning in an older run", () => {
    const s = older(started());
    fail(s, "security");
    assert.match(show(s), /Ready to dispatch: T1/);
    assert.match(s.done(s.dispatch("T1")).out, /^WARNING: T1.*security.*--decision/m);
    // Without a history only the status tells.
    patchRun(s, (r) => delete r.tasks.T1.history);
    s.done(set(s, "BLOCKED", "--reason", "x"));
    assert.match(show(s), /^ {2}T1: .*BLOCKED.*decision is open/m);
    assert.match(s.done(s.dispatch("T1")).out, /^WARNING: T1.*BLOCKED.*--decision/m);
  });
});

describe("a task that another session left IN_PROGRESS", () => {
  const MARK = /^ {2}T1: possibly interrupted, started in another session\b.*$/m;
  const line = (out: string) => MARK.exec(out)?.[0] ?? assert.fail(out);
  const GIVE_UP =
    '`task set-status --id T1 --status FAILED --category interrupted --reason "<what happened>"`';
  const graphOf = (s: Run, id: string) => s.done(s.cli("task", "graph", ...W, "--session", id)).out;
  const both = (s: Run) => [show(s, "--session", "s2"), graphOf(s, "s2")];

  it("is only said to be so when the session that asks is known", () => {
    const s = one();
    s.next("0123456789abcdef");
    s.done(s.dispatch("T1"));
    assert.doesNotMatch(show(s) + graph(s), /started in/, "nothing to say in its own session");
    // The recorded session is the one that started last, which needn't be the one that asks.
    s.next("s2");
    for (const out of [show(s), graph(s)]) {
      assert.match(
        out,
        /^ {2}T1: was started in session 01234567; if that isn't this session, `run show --session <id>` says how to go on$/m,
      );
      assert.doesNotMatch(out, /interrupted|another session|FAILED/);
    }
    assert.doesNotMatch(show(s, "--session", "0123456789abcdef"), /started in/);
    for (const out of both(s)) line(out);
  });
  it("without a result: first look for the work, then hand it in or give up", () => {
    const s = started();
    s.next("s2");
    for (const out of both(s))
      assert.match(
        line(out),
        /no result yet.*`git status`.*templates\/task-result\.md.*"reconstructed".*\.codeneym\/run\/w\/task-T1-result\.md.*`task collect --id T1`.*[Oo]nly.*`task set-status --id T1 --status FAILED --category interrupted/,
      );
    assert.match(JSON.parse(show(s, "--session", "s2", "--json")).sessionNotes.T1, /possibly interrupted/);
    s.done(set(s, "FAILED", "--reason", "the laptop slept", "--category", "interrupted"));
    assert.doesNotMatch(show(s, "--session", "s2"), /interrupted, started/);
    s.done(s.dispatch("T1"));
    assert.deepEqual(
      history(s)!.map((a) => a.session),
      ["s1", "s2"],
    );
  });
  it("on the last attempt: says that FAILED is the end", () => {
    const s = started();
    const end = /can't be started again/;
    for (let i = 0; i < 2; i++) {
      assert.doesNotMatch(line(show(s, "--session", "s2")), end);
      fail(s, "implementation");
      s.done(s.dispatch("T1"));
    }
    assert.match(line(show(s, "--session", "s2")), end);
    s.report("T1", "");
    assert.match(line(show(s, "--session", "s2")), end);
  });
  it("with a result: collect it, and what to do when it is invalid", () => {
    const s = started();
    s.report("T1", "");
    s.next("s2");
    for (const out of both(s)) {
      assert.match(
        line(out),
        /result is waiting: `task collect --id T1`.*invalid.*correct.*task-T1-result\.md/,
      );
      assert.ok(line(out).includes(GIVE_UP));
      assert.doesNotMatch(line(out), /git status/);
    }
    s.done(s.task("collect", "T1"));
    assert.doesNotMatch(show(s, "--session", "s2"), /interrupted/);
  });
  it("isn't said to have an earlier attempt's result", () => {
    const s = started();
    blocked(s, "x", "", "FAILED");
    s.done(s.task("collect", "T1"));
    s.done(s.dispatch("T1"));
    assert.ok(existsSync(`${s.dir}/${RUN}/task-T1-result-attempt-1.md`));
    assert.match(line(show(s, "--session", "s2")), /no result/);
  });
  it("in a worktree: names the worktree that has a result of this attempt", () => {
    const s = started("--isolation", "worktree");
    const [empty, old, wt] = [s.worktree(), s.worktree(), s.worktree()];
    s.report("T1", "", old);
    const early = new Date(Date.now() - 3_600_000);
    utimesSync(join(old, RUN, "task-T1-result.md"), early, early);
    for (const out of both(s)) {
      assert.match(line(out), /no result.*none of the worktrees.*`git status`.*--from "<its worktree path>"/);
      assert.ok(line(out).includes(GIVE_UP));
    }
    s.report("T1", "", wt);
    for (const out of both(s)) {
      const from = /result is waiting: `task collect --id T1 --from "([^"]+)"`/.exec(line(out))?.[1];
      // `native`: a CI runner's temp folder has a short name (`RUNNER~1`) that only the system expands.
      assert.equal(realpathSync.native(from ?? ""), realpathSync.native(wt));
      for (const other of [empty, old]) assert.ok(!line(out).includes(basename(join(other, ".."))));
    }
    // A worker that wrote it here all the same.
    const here = started("--isolation", "worktree");
    here.report("T1", "");
    assert.match(line(show(here, "--session", "s2")), /result is waiting: `task collect --id T1`/);
  });
  it("isn't marked when either session is unknown", () => {
    const s = one();
    s.done(s.task("dispatch", "T1"));
    s.next("s2");
    assert.doesNotMatch(show(s) + show(s, "--session", "s2"), /started in/);
    const dir = openFixture("in-progress");
    const old = { cli: (...a: string[]) => s.cli(...a, "--project", dir) } satisfies Pick<
      ReturnType<typeof session>,
      "cli"
    >;
    assert.match(show(old), /T2 {2}\[IN_PROGRESS\]/);
    assert.doesNotMatch(show(old), /started in/);
    assert.match(show(old, "--session", "other"), /T2: possibly interrupted/);
  });
});

describe("what a worker handed in", () => {
  it("says security: another category from the lead is on record beside it, and can't lift the decision", () => {
    const s = started();
    blocked(s, "the login can be bypassed", "category: security\n", "FAILED");
    const { out } = s.done(s.task("collect", "T1", "--category", "implementation"));
    assert.match(out, /the result said security.*decision/i);
    assert.match(journal(s), /result collected \(implementation\).*the result said security/);
    assert.equal(last(s).category, "implementation");
    assert.match(show(s), /^ {2}T1: .*decision is open.*implementation.*the result said security/m);
    assert.match(show(s), /Ready to dispatch: none/);
    refused(s.dispatch("T1"), /^CN_TASK_UNDECIDED.*the result said security/);
    s.done(s.dispatch("T1", ...YES));
    fail(s, "implementation");
    s.done(s.dispatch("T1"));
  });
  it("says another harmless category: the lead's counts, and both are named", () => {
    const s = started();
    blocked(s, "x", "category: dependency\n", "FAILED");
    const { out } = s.done(s.task("collect", "T1", "--category", "review"));
    assert.match(out, /the result said dependency/i);
    assert.doesNotMatch(out, /decision/);
    s.done(s.dispatch("T1"));
    blocked(s, "x", "category: review\n", "FAILED");
    assert.doesNotMatch(s.done(s.task("collect", "T1", "--category", "review")).out, /the result said/i);
  });
  for (const to of ["FAILED", "BLOCKED"])
    it(`has to be collected before the task can be set to ${to}`, () => {
      const s = started();
      blocked(s, "x", "category: security\n", "FAILED");
      const before = s.get(`${RUN}/run.json`);
      refused(set(s, to, "--reason", "red"), /^CN_TASK_TRANSITION.*`task collect --id T1`/);
      assert.equal(s.get(`${RUN}/run.json`), before);
      older(s);
      assert.match(s.done(set(s, to, "--reason", "red")).out, /^WARNING: .*`task collect --id T1`/m);
    });
  it("doesn't have to be collected when it is invalid, or for another task", () => {
    for (const [from, to] of [
      ["## Evidence", "## Proof"],
      ["task: T1", "task: T2"],
    ] as const) {
      const s = started();
      s.report("T1", "");
      const file = `${RUN}/task-T1-result.md`;
      s.put(file, s.get(file).replace(from, to));
      s.done(set(s, "FAILED", "--reason", "red"));
    }
  });
  it("may be a late result of an earlier attempt: the header's attempt tells", () => {
    const LATE = /^WARNING: the result says attempt (\d), and this is attempt (\d)/m;
    const collect = (s: Run, header: string) => {
      s.report("T1", "", s.dir, "FAILED", header);
      return s.done(s.task("collect", "T1")).out;
    };
    const s = started();
    assert.doesNotMatch(collect(s, "attempt: 1\n"), LATE);
    s.done(s.dispatch("T1"));
    // The template's 1, and the first attempt did hand in a result.
    assert.doesNotMatch(collect(s, "attempt: 1\n"), LATE);
    s.done(s.dispatch("T1"));
    assert.deepEqual(LATE.exec(collect(s, "attempt: 2\n"))?.slice(1), ["2", "3"]);

    const gone = started();
    fail(gone, "interrupted");
    gone.done(gone.dispatch("T1"));
    assert.deepEqual(LATE.exec(collect(gone, "attempt: 1\n"))?.slice(1), ["1", "2"]);
    for (const header of ["", "attempt: 2\n"]) {
      const t = started();
      fail(t, "interrupted");
      t.done(t.dispatch("T1"));
      assert.doesNotMatch(collect(t, header), LATE, header);
    }
  });
  it("can't make collecting slow, whatever it has under Blockers", () => {
    const s = started();
    blocked(s, "a.".repeat(200_000));
    const from = performance.now();
    assert.match(s.done(s.task("collect", "T1")).out, /first 300 characters of the reason/);
    assert.ok(performance.now() - from < 10_000, `${performance.now() - from} ms`);
    assert.equal(last(s).reason!.length, 300);
  });
});

describe("the text on record", () => {
  it("that was cut is said to be cut", () => {
    const [long, fits] = ["z".repeat(301), "z".repeat(300)];
    const CUT = (what: string) => new RegExp(`first 300 characters of the ${what}`);
    const s = one();
    assert.match(s.done(s.dispatch("T1", "--decision", long)).out, CUT("decision"));
    assert.match(s.done(set(s, "FAILED", "--reason", long)).out, CUT("reason"));
    assert.doesNotMatch(s.done(s.dispatch("T1", "--decision", fits)).out, CUT("decision"));
    assert.doesNotMatch(s.done(set(s, "FAILED", "--reason", fits)).out, CUT("reason"));
  });
  it("has nothing of a private key", () => {
    const mark = (x: string) => `-----${x} RSA ${["PRIVATE", "KEY"].join(" ")}-----`;
    const body = "bm90IGEga2V5".repeat(8);
    const s = started();
    blocked(s, `the key ${mark("BEGIN")}\n${body}\n${mark("END")} was refused`);
    s.done(s.task("collect", "T1"));
    assert.equal(last(s).reason, "the key [REDACTED:private-key] was refused");
    s.done(s.dispatch("T1", ...YES));
    s.done(set(s, "FAILED", "--reason", `got ${mark("BEGIN")}\n${body}`));
    assert.equal(last(s).reason, "got [REDACTED:private-key]");
    assert.ok(!(journal(s) + show(s)).includes("bm90"));
  });
  it("keeps the category of an attempt that is BLOCKED after it FAILED, unless there is a new one", () => {
    for (const [more, want] of [
      [[], "infrastructure"],
      [["--category", "requirement"], "requirement"],
    ] as const) {
      const s = started();
      fail(s, "infrastructure");
      s.done(set(s, "BLOCKED", "--reason", "the server is down", ...more));
      assert.deepEqual(what(last(s)), [1, "s1", "BLOCKED", want, "the server is down"]);
    }
  });
});
