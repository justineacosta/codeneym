// `run check`: every condition for calling a run finished. What isn't known is never shown as passed.

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import {
  autopilot,
  check,
  defer,
  finished,
  giveUp,
  is,
  tested,
  text,
  tick,
  track,
  verdict,
} from "./checked.ts";
import { openFixture, RUN_FIXTURES } from "./fixtures.ts";
import { A, B, handedIn, patchRun, type Run } from "./handed-in.ts";
import { RUN, refused, session, W, withRun } from "./session.ts";

describe("a finished run", () => {
  it("passes, says what doesn't apply, and exits with 0", () => {
    const s = finished();
    const { by, code } = check(s);
    assert.equal(code, 0);
    for (const id of ["tasks", "current", "scope", "checks", "review"])
      assert.equal(by[id]!.outcome, "pass", `${id}: ${by[id]!.why}`);
    for (const id of ["integrated", "audit", "track", "approval"])
      assert.equal(by[id]!.outcome, "not applicable", `${id}: ${by[id]!.why}`);
    const { out } = s.done(text(s));
    assert.match(out, /^Run w: every condition that applies has passed\.$/m);
    assert.doesNotMatch(out, /next/);
  });
  it("stays so when the work is committed", () => {
    const s = finished();
    s.git("add", A);
    s.git("commit", "-q", "-m", "work");
    assert.equal(check(s).code, 0);
  });
  it("changes no file of the project", () => {
    const s = finished();
    s.make("T2", B);
    s.put("src/new.ts", "1\n");
    const all = () =>
      readdirSync(s.dir, { recursive: true, encoding: "utf8" })
        .filter((f) => !/^\.git(?:[\\/]|$)/.test(f) && statSync(join(s.dir, f)).isFile())
        .sort()
        .map((f) => [
          f,
          createHash("sha256")
            .update(readFileSync(join(s.dir, f)))
            .digest("hex"),
        ]);
    const before = all();
    assert.ok(before.length > 5);
    assert.equal(text(s).code, 7);
    check(s);
    assert.deepEqual(all(), before);
  });
  it("a new session has to run the checks once more, and nothing else", () => {
    const s = finished();
    s.next("s2");
    assert.deepEqual(check(s).open, ["checks"]);
    is(s, "checks", "fail");
    tested(s);
    assert.equal(check(s).code, 0);
  });
});

describe("tasks", () => {
  it("none, open and only deferred ones fail, with a way on", () => {
    const s = withRun();
    assert.match(is(s, "tasks", "fail", /no tasks/).next!, /`task new --work w/);
    s.make("T1", A);
    s.make("T2", B);
    defer(s, "T2");
    assert.match(is(s, "tasks", "fail", /T1 NOT_STARTED/).next!, /DEFERRED/);
    defer(s, "T1");
    is(s, "tasks", "fail", /every task is DEFERRED \(T1, T2\)/);
  });
  it("a deferred one and one without code are accepted, not passed", () => {
    const s = finished();
    s.make("T2", B);
    defer(s, "T2");
    is(s, "tasks", "accepted", /VERIFIED: T1; DEFERRED, not done: T2/);
    const { out } = s.done(text(s));
    assert.match(out, /not all of them passed: tasks \(accepted\)/);
    assert.doesNotMatch(out, /every condition/);
    s.make("T3", "", "--owner", "codeneym:researcher");
    s.done(s.dispatch("T3"));
    s.report("T3", "");
    s.done(s.task("collect", "T3"));
    s.done(s.verified("T3", "--reason", "read the sources it names"));
    is(s, "tasks", "accepted", /accepted, no code: T3; DEFERRED, not done: T2/);
    is(s, "current", "pass", /: T1$/);
  });
  it("only accepted ones have no files that could be stale", () => {
    const s = withRun();
    s.make("T1", "", "--owner", "codeneym:researcher");
    s.done(s.dispatch("T1"));
    s.report("T1", "");
    s.done(s.task("collect", "T1"));
    s.done(s.verified("T1", "--reason", "read the sources it names"));
    is(s, "tasks", "accepted", /T1/);
    is(s, "current", "not applicable");
    for (const id of ["checks", "review"]) is(s, id, "not applicable", /nothing changed/);
    assert.equal(check(s).code, 0);
  });
  it("one that is VERIFIED without a record is unknown", () => {
    const s = finished();
    patchRun(s, (r) => {
      r.tasks.T1.verified = null;
    });
    is(s, "tasks", "unknown", /T1/);
  });
});

describe("without tasks, the autopilot's goal", () => {
  it("has to be recorded as reached; it says so when only Claude's word is there", () => {
    const s = withRun({ level: "2" });
    autopilot(s, { type: "command", run: "./bench.sh" });
    assert.match(is(s, "tasks", "fail", /no tasks/).next!, /run autonomy tick/);
    s.done(tick(s));
    is(s, "tasks", "not applicable", /recorded as reached.*self-reported/);
    assert.equal(check(s).code, 0);
    s.done(s.cli("run", "autonomy", "arm", ...W));
    is(s, "tasks", "fail");
  });
  it("with a command that the record has, it isn't self-reported", () => {
    const s = withRun({ level: "2" });
    autopilot(s, { type: "command", run: "pnpm test" });
    s.edit(A, "2\n");
    tested(s);
    s.done(tick(s));
    assert.doesNotMatch(is(s, "tasks", "not applicable", /recorded as reached/).why, /self-reported/);
  });
  it("words alone don't reach it", () => {
    const s = withRun({ level: "2" });
    autopilot(s, { type: "command", run: "./bench.sh" });
    const words = "goal reached (predicate passed)";
    s.done(s.cli("run", "autonomy", "disarm", ...W, "--reason", words));
    is(s, "tasks", "unknown", /self-reported/);
  });
  it("one that wants all tasks VERIFIED isn't reached while one is stale, in new runs", () => {
    const s = finished({ level: "2" });
    autopilot(s, { type: "tasks-verified" });
    s.put(A, "typed\n");
    refused(tick(s), /^CN_AUTONOMY_UNPROVEN.*T1 \(changed: src\/a\.ts\)/);
    patchRun(s, (r) => {
      delete r.gates;
    });
    s.done(tick(s));
  });
});

describe("current", () => {
  it("is stale after a change, and unknown without a fingerprint", () => {
    const s = finished();
    s.put(A, "typed\n");
    const c = is(s, "current", "stale", /T1 \(src\/a\.ts\)/);
    assert.match(c.next!, /`task set-status --work w --id T1 --status VERIFIED/);
    s.put(A, "2\n");
    patchRun(s, (r) => {
      r.tasks.T1.verified.files = null;
    });
    is(s, "current", "unknown", /T1/);
    s.finish("T2", B, "2\n");
    s.put(B, "typed\n");
    is(s, "current", "stale", /T2/);
  });
});

describe("scope and worktrees", () => {
  it("an open decision fails, except of a deferred task", () => {
    const s = withRun();
    s.make("T1", A);
    s.done(s.dispatch("T1"));
    s.edit(B, "2\n");
    s.report("T1", B);
    s.done(s.task("collect", "T1"));
    assert.match(
      is(s, "scope", "fail", /T1 \(src\/b\.ts\)/).next!,
      /`task scope --work w --id T1 --decision accept\|drop/,
    );
    s.make("T2", A);
    giveUp(s, "T1");
    is(s, "scope", "pass");
    defer(s, "T2");
    is(s, "scope", "not applicable");
  });
  it("a result left in its worktree fails, until it is brought over", () => {
    const s = handedIn();
    assert.match(is(s, "integrated", "fail", /T1/).next!, /`task integrate --id T1`/);
    s.done(s.task("integrate", "T1"));
    is(s, "integrated", "pass", /T1/);
    const t = handedIn();
    t.make("T2", B);
    giveUp(t, "T1");
    is(t, "integrated", "not applicable");
  });
  it("a check that ran only in the worktree doesn't count here", () => {
    const s = handedIn({ late: (x, wt) => [1, 2].forEach(() => void x.ran("pnpm test", { cwd: wt })) });
    s.done(s.task("integrate", "T1"));
    is(s, "checks", "fail", /pnpm test.*worktree/);
    tested(s);
    is(s, "checks", "pass", /pnpm test passed/);
  });
});

describe("checks", () => {
  it("don't apply when nothing changed, or only files that don't count as code", () => {
    const s = withRun();
    is(s, "checks", "not applicable", /nothing changed/, { ledger: false });
    s.put("README.md", "x\n");
    is(s, "checks", "not applicable", /evidence\.ignore/, { ledger: false });
    is(s, "review", "fail");
  });
  it("are unknown without the record", () => {
    const s = finished();
    assert.match(is(s, "checks", "unknown", /./, { ledger: false }).next!, /run check --work w --data-dir/);
    s.next("s2");
    rmSync(join(s.data, "sessions", "s2.json"));
    is(s, "checks", "unknown", /no record/);
  });
  it("are stale after an edit, with a tool or in an editor, in any file", () => {
    const s = finished();
    s.put(B, "typed\n");
    is(s, "checks", "stale", /src\/b\.ts/);
    s.edit(B, "3\n");
    is(s, "checks", "stale");
    tested(s);
    is(s, "checks", "pass");
  });
  it("fail when one failed or none ran", () => {
    const s = withRun({ level: "2" });
    s.edit(A, "2\n");
    is(s, "checks", "fail");
    tested(s);
    s.ran("pnpm test", { ok: false });
    is(s, "checks", "fail", /failed/);
  });
  it("are waived, not passed, and only for the files of the waiver", () => {
    const s = withRun({ level: "2" });
    s.make("T1", A);
    s.work("T1", A, "2\n");
    s.done(s.cli("ledger", "waive", ...s.at(), "--reason", "needs the staging server"));
    s.done(s.verified("T1"));
    is(s, "tasks", "waived", /T1/);
    is(s, "checks", "waived");
    const { out } = s.done(text(s));
    assert.match(out, /not all of them passed: tasks \(waived\), checks \(waived\)/);
    s.put(B, "typed\n");
    is(s, "checks", "stale", /src\/b\.ts/);
  });
  it("are unknown when their files weren't recorded", () => {
    const s = finished();
    const file = join(s.data, "sessions", "s1.json");
    const l = JSON.parse(readFileSync(file, "utf8"));
    delete l.tested;
    writeFileSync(file, JSON.stringify(l));
    is(s, "checks", "unknown", /can't be compared/);
  });
  it("say when nobody saw whether they changed files", () => {
    const s = withRun({ level: "2" });
    s.edit(A, "2\n");
    s.ran("pnpm test", { ms: null });
    is(s, "checks", "pass", /couldn't tell whether a check changed files/);
  });
  it("cover the work of a task without a list of files", () => {
    const s = withRun({ level: "2" });
    s.make("T1", "", "--owner", "main");
    s.done(s.dispatch("T1"));
    s.edit(B, "2\n");
    s.report("T1", B);
    s.done(s.task("collect", "T1"));
    tested(s);
    s.done(s.verified("T1"));
    assert.equal(check(s).code, 0);
    s.put(B, "typed\n");
    assert.deepEqual(check(s).open, ["current", "checks"]);
  });
  it("are those of the areas that changed since the base, in a new session too", () => {
    const areas = [
      { paths: ["src/a.ts"], commands: ["test-a"] },
      { paths: ["src/b.ts"], commands: ["test-b"] },
    ];
    const s = withRun({ level: "2", config: { verify: { areas } } });
    s.edit(A, "2\n");
    s.edit("lib/x.ts", "1\n");
    s.next("s2");
    tested(s, "test-b");
    is(s, "checks", "fail", /test-a/);
    tested(s, "test-a");
    is(s, "checks", "fail", /lib\/x\.ts.*none of the areas/);
    tested(s, "pnpm test");
    is(s, "checks", "pass", /test-a, pnpm test/);
  });
  it("are unknown for a change that can't be listed, such as a submodule", () => {
    const s = withRun({ level: "2" });
    const other = session().dir;
    const sub = ["-c", "protocol.file.allow=always", "submodule", "--quiet", "add", other, "sub"];
    s.git(...sub);
    tested(s);
    is(s, "checks", "unknown", /\bsub\b/);
  });
  it("are unknown with a damaged config, whose rules nobody knows", () => {
    const s = finished();
    s.put(".codeneym/config.json", "{");
    is(s, "checks", "unknown", /config\.json/);
    is(s, "track", "unknown", /config\.json/);
  });
});

describe("review", () => {
  /** Changed, tested, and nobody has looked at it. */
  const changed = (o: Parameters<typeof withRun>[0] = {}) => {
    const s = withRun(o);
    s.edit(A, "2\n");
    tested(s);
    return s;
  };
  it("is needed from level 3 or on the full track, and lowering them changes nothing", () => {
    const low = changed({ level: "2" });
    is(low, "review", "not applicable", /level 2/);
    track(low, "full");
    is(low, "review", "fail");
    track(low, "quick");
    is(low, "review", "fail");
    const s = changed();
    s.done(s.cli("run", "init", ...W, "--level", "1", "--playbook", "feature"));
    is(s, "review", "fail", /no independent review/);
  });
  it("names the commands that get one, with the run's base", () => {
    const s = changed();
    const { base } = s.run();
    const { next } = is(s, "review", "fail");
    assert.ok(next!.includes(`review-package --work w --base ${base}`), next);
    assert.ok(next!.includes(`verdict add --work w --kind review`), next);
    assert.match(s.cli("run", "show", ...W).out, new RegExp(`^Base: ${base} `, "m"));
  });
  it("doesn't count when it is by main, whatever that calls itself, or by an author", () => {
    const s = changed();
    for (const by of ["main", "Lead", "codeneym:orchestrator", "main thread", "implementer"])
      verdict(s, "review", "approve", by);
    is(s, "review", "fail", /don't count: main, Lead/);
  });
  it("counts for exactly this change", () => {
    const s = changed();
    s.approve(null);
    is(s, "review", "pass", /^codeneym:reviewer approved exactly the change since the base$/);
    s.edit(B, "2\n");
    is(s, "review", "stale", /codeneym:reviewer/);
    s.git("checkout", "-q", B);
    is(s, "review", "pass");
    s.put("src/new.ts", "1\n");
    is(s, "review", "stale");
  });
  it("notices a change of whitespace alone, which can change what code does", () => {
    const s = withRun();
    s.edit("src/x.py", "def f():\n    a()\n    b()\n");
    s.approve(null);
    is(s, "review", "pass");
    s.edit("src/x.py", "def f():\n    a()\nb()\n");
    is(s, "review", "stale");
  });
  it("of one of several tasks isn't one of the whole change", () => {
    const s = changed();
    s.make("T1", A);
    s.make("T2", B);
    s.edit(B, "2\n");
    s.approve("T1");
    is(s, "review", "fail", /don't count: codeneym:reviewer for T1/);
  });
  it("an objection afterwards decides, from a reviewer or another kind of look", () => {
    const s = changed();
    s.approve(null);
    verdict(s, "interrogate", "changes", "codeneym:interrogator");
    is(s, "review", "fail", /interrogate verdict.*"changes".*codeneym:interrogator/);
    verdict(s, "interrogate", "approve", "codeneym:interrogator");
    is(s, "review", "fail");
    s.approve(null);
    is(s, "review", "pass");
    verdict(s, "review", "reject", "codeneym:reviewer");
    is(s, "review", "fail", /"reject"/);
  });
  it("names a reviewer that the hooks couldn't confirm, and doesn't count one that they know didn't run", () => {
    const s = changed();
    verdict(s, "review", "approve", "somebody else", ...s.at());
    is(s, "review", "pass", /couldn't confirm that somebody else/);
    const t = changed();
    verdict(t, "review", "approve", "codeneym:reviewer", ...t.at());
    is(t, "review", "fail", /saw no such agent finish/);
  });
  it("doesn't apply when nothing changed", () => {
    is(withRun(), "review", "not applicable", /nothing changed/);
  });
});

describe("audit", () => {
  const risky = () => {
    const s = withRun({ init: ["--risk", "auth"] });
    s.edit(A, "2\n");
    tested(s);
    s.approve(null);
    return s;
  };
  const AUDITOR = "codeneym:security-auditor";
  it("is needed when a risk was ever recorded, and only the auditor's counts", () => {
    const s = risky();
    s.done(s.cli("run", "init", ...W, "--level", "3", "--playbook", "feature"));
    assert.match(
      is(s, "audit", "fail", /risks: auth/).next!,
      /--kind audit .*--by codeneym:security-auditor/,
    );
    const said = verdict(s, "audit", "approve", "codeneym:interrogator");
    assert.match(said, /doesn't count as the audit.*codeneym:security-auditor/);
    is(s, "audit", "fail", /don't count: codeneym:interrogator/);
    assert.doesNotMatch(verdict(s, "audit", "approve", AUDITOR), /doesn't count/);
    is(s, "audit", "pass", /security-auditor/);
    assert.equal(s.cli("verdict", "check", ...W, "--base", "HEAD", "--kind", "audit").code, 0);
    s.edit(B, "2\n");
    is(s, "audit", "stale");
  });
  it("one that rejects is an objection to the review as well", () => {
    const s = risky();
    verdict(s, "audit", "reject", AUDITOR);
    is(s, "audit", "fail", /"reject"/);
    is(s, "review", "fail", /audit verdict.*"reject"/);
    verdict(s, "audit", "approve", AUDITOR);
    is(s, "audit", "pass");
    is(s, "review", "fail");
    s.approve(null);
    is(s, "review", "pass");
  });
  it("doesn't apply without a risk or without a change", () => {
    is(withRun(), "audit", "not applicable", /no risk/);
    is(withRun({ init: ["--risk", "auth"] }), "audit", "not applicable", /nothing changed/);
  });
});

describe("track", () => {
  const minimum = (path: string) => ({ config: { tracks: { minimum: [{ paths: [path], track: "full" }] } } });
  it("compares the files that really changed with the current track", () => {
    const s = withRun({ level: "2", ...minimum("src/api.v2") });
    is(s, "track", "pass");
    s.make("T1", "", "--owner", "main");
    s.done(s.dispatch("T1"));
    s.edit("src/api.v2/index.ts", "1\n");
    assert.match(
      is(s, "track", "fail", /src\/api\.v2\/index\.ts.*track full/).next!,
      /`workspace update --work w --track full`/,
    );
    s.git("add", "src/api.v2");
    s.git("commit", "-q", "-m", "api");
    is(s, "track", "fail");
    track(s, "full");
    is(s, "track", "pass");
    track(s, "standard");
    is(s, "track", "fail");
  });
  it("other files don't matter, nor does a project without such a rule", () => {
    const s = withRun({ level: "2", ...minimum("lib/**") });
    s.edit(A, "2\n");
    is(s, "track", "pass");
    is(withRun(), "track", "not applicable");
  });
});

describe("approval", () => {
  const yes = (s: Run) => s.done(s.cli("run", "approve", ...W, "--note", "yes, go ahead")).out;
  it("is needed on the full track, for each task as it was started", () => {
    const s = withRun({ level: "2", init: ["--track", "full"] });
    s.make("T1", A);
    assert.match(is(s, "approval", "fail", /T1: the user hasn't approved/).next!, /run approve --work w/);
    yes(s);
    s.work("T1", A, "2\n");
    assert.equal(s.run().tasks.T1.history[0].approved, "user");
    is(s, "approval", "pass");
  });
  it("a track that is raised late asks for one, and `run approve` takes finished tasks too", () => {
    const s = finished({ level: "2" });
    assert.ok(!("approved" in s.run().tasks.T1.history[0]));
    is(s, "approval", "not applicable");
    track(s, "full");
    is(s, "approval", "fail", /T1/);
    assert.match(yes(s), /T1\b.*VERIFIED already/);
    is(s, "approval", "pass");
    refused(
      s.cli("run", "approve", ...W, "--note", "again"),
      /^CN_TASK_NOT_FOUND.*nothing to approve.*VERIFIED and approved/,
      1,
    );
    track(s, "quick");
    is(s, "approval", "pass");
  });
  it("one from before the track was raised counts", () => {
    const s = withRun({ level: "2" });
    s.make("T1", A);
    yes(s);
    s.done(s.dispatch("T1"));
    track(s, "full");
    is(s, "approval", "pass");
  });
  it("a task inside an armed autopilot's scope has it, also after the autopilot stopped", () => {
    const s = withRun({ level: "2", init: ["--track", "full"] });
    s.make("T1", A);
    autopilot(s, { type: "tasks-verified" });
    s.done(s.dispatch("T1"));
    assert.equal(s.run().tasks.T1.history[0].approved, "autopilot");
    s.done(s.cli("run", "autonomy", "disarm", ...W));
    is(s, "approval", "pass", /autopilot.*T1/);
  });
  it("is unknown when the contract is gone", () => {
    const s = finished({ level: "2" });
    track(s, "full");
    rmSync(join(s.dir, `${RUN}/task-T1.md`));
    is(s, "approval", "unknown", /T1/);
  });
});

describe("what isn't on record", () => {
  for (const name of RUN_FIXTURES)
    it(`is unknown in a run of an older version: ${name}`, () => {
      const s = session({ dir: openFixture(name) });
      const { by, code } = check(s);
      assert.equal(code, 7);
      for (const id of ["checks", "review", "audit", "track"]) {
        assert.equal(by[id]!.outcome, "unknown", id);
        assert.match(by[id]!.why, /base/);
      }
      assert.match(s.cli("run", "check", ...W).out, /older version/);
      if (name === "in-progress") assert.equal(by.current!.outcome, "unknown");
      s.cli("workspace", "update", ...W, "--track", "full");
      is(s, "approval", "unknown", /older runs/);
    });
  it("is unknown when the base is gone from the repository", () => {
    const s = finished();
    patchRun(s, (r) => {
      r.base = "1".repeat(40);
    });
    for (const id of ["checks", "review", "audit", "track"]) is(s, id, "unknown", /base 111111111111/);
  });
  it("is unknown when more files changed than can be listed", () => {
    const s = finished();
    for (let i = 0; i < 1001; i++) writeFileSync(join(s.dir, "src", `gen-${i}.ts`), "x\n");
    is(s, "checks", "unknown", /too many/);
  });
});

describe("a repository without commits", () => {
  it("has the empty tree as its base, which reviews can use, also after the first commit", () => {
    const dir = mkdtempSync(join(tmpdir(), "cn-nocommit-"));
    execFileSync("git", ["init", "-q", "-b", "main"], { cwd: dir });
    for (const [k, v] of [
      ["user.email", "test@example.invalid"],
      ["user.name", "Test"],
      ["core.autocrlf", "false"],
    ])
      execFileSync("git", ["config", k!, v!], { cwd: dir });
    const s = withRun({ dir });
    const { base } = s.run();
    is(s, "review", "not applicable", /nothing changed/);
    s.edit(A, "1\n");
    is(s, "review", "fail");
    const pack = () => s.done(s.cli("review-package", ...W, "--base", base)).out;
    assert.match(s.get(/\S+review-1\.md/.exec(pack())![0]), /no commits in range[\s\S]*\+1/);
    s.approve(null, "codeneym:reviewer", base);
    s.done(s.cli("verdict", "check", ...W, "--base", base));
    is(s, "review", "pass");
    s.git("add", A);
    s.git("commit", "-q", "-m", "first");
    is(s, "review", "pass");
    assert.match(s.get(/\S+review-2\.md/.exec(pack())![0]), /[0-9a-f]{7} first/);
    s.edit(A, "2\n");
    is(s, "review", "stale");
    is(s, "checks", "fail");
    refused(s.cli("verdict", "check", ...W, "--base", `${base.slice(0, 12)}`), /^CN_GIT_INVALID_RANGE/, 3);
  });
});

describe("counts", () => {
  it("come from the records", () => {
    const s = finished();
    s.make("T2", B);
    s.done(s.dispatch("T2"));
    s.done(s.task("set-status", "T2", "--status", "FAILED", "--reason", "x", "--category", "review"));
    s.done(s.dispatch("T2"));
    verdict(s, "review", "reject", "codeneym:reviewer");
    const { counts } = check(s);
    const { createdAt, updatedAt } = s.run();
    assert.deepEqual(counts, {
      tasks: { VERIFIED: 1, IN_PROGRESS: 1 },
      attempts: { total: 3, unrecorded: 0 },
      failures: { review: 1 },
      verdicts: { review: { approve: 1, reject: 1 } },
      elapsed: {
        from: createdAt,
        to: updatedAt,
        seconds: Math.round((Date.parse(updatedAt) - Date.parse(createdAt)) / 1000),
      },
    });
  });
  it("say which attempts of an older run nothing is known about", () => {
    const s = session({ dir: openFixture("in-progress") });
    assert.deepEqual(check(s).counts.attempts, { total: 2, unrecorded: 2 });
  });
});
