// What a worker did in a worktree has to reach the main tree, or be merged by hand on record, before it is VERIFIED.

import assert from "node:assert/strict";
import fs, { existsSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { join, resolve } from "node:path";
import { describe, it } from "node:test";
import { parseArgs } from "../../src/cli/args.ts";
import { taskIntegrate } from "../../src/cli/orchestration/task-work.ts";
import type { CnError } from "../../src/lib/errors.ts";
import {
  A,
  B,
  BOTH,
  byHand,
  commit,
  handedIn,
  journal,
  merge,
  patchRun,
  REASON,
  type Run,
  removed,
  tested,
  withoutFrom,
} from "./handed-in.ts";
import { RUN, refused, W, withRun } from "./session.ts";

describe("VERIFIED of a task done in a worktree", () => {
  for (const level of ["2", "3"])
    it(`is refused at level ${level} until its files are in the main tree`, () => {
      const s = handedIn({ level });
      tested(s);
      const before = s.get(`${RUN}/run.json`);
      const r = s.verified("T1");
      refused(r, BOTH);
      assert.equal(r.err.trim().split("\n").length, 1);
      assert.equal(s.get(`${RUN}/run.json`), before);
      s.done(s.task("integrate", "T1"));
      tested(s);
      if (level === "3") s.approve("T1");
      s.done(s.verified("T1"));
    });
  it("also when only the result came from a worktree", () => {
    const s = handedIn({ more: [] });
    tested(s);
    refused(s.verified("T1"), BOTH);
  });
  it("isn't refused when the files are the same here already, and stays so", () => {
    const s = handedIn();
    s.edit(A, "2\n");
    tested(s);
    s.done(s.verified("T1"));
    removed(s, s.wt);
    s.edit(A, "3\n");
    tested(s);
    assert.match(s.done(s.verified("T1")).out, /VERIFIED again/);
  });
  it("a branch that was merged with git counts, and still does when the main tree moves on", () => {
    const s = handedIn();
    merge(s, s.wt);
    assert.match(s.done(s.task("integrate", "T1")).out, /already in the main tree/);
    commit(s, A, "moved on\n");
    tested(s);
    s.done(s.verified("T1"));
  });
  it("is refused when the worktree is gone, and says that only a merge by hand is left", () => {
    const s = handedIn();
    removed(s, s.wt);
    tested(s);
    refused(s.verified("T1"), /^CN_TASK_NOT_INTEGRATED.*src\/a\.ts.*is gone.*--by-hand --reason/);
    refused(s.task("integrate", "T1"), /^CN_TASK_NOT_INTEGRATED.*is gone.*--by-hand --reason/);
    s.edit(A, "2\n");
    assert.match(s.done(s.task("integrate", "T1")).out, /already in the main tree/);
  });
  it("only warns in an older run", () => {
    const s = handedIn();
    const r = s.run();
    delete r.gates;
    s.put(`${RUN}/run.json`, JSON.stringify(r));
    tested(s);
    const out = s.done(s.verified("T1")).out;
    assert.match(out, /^WARNING: .*T1.*src\/a\.ts.*`task integrate --id T1`.*--by-hand --reason/m);
    assert.equal(s.run().tasks.T1.integrated ?? null, null);
  });
  it("a new attempt starts without what the last one left", () => {
    const s = handedIn();
    assert.deepEqual(s.run().tasks.T1.changed, [A]);
    s.done(s.task("integrate", "T1"));
    s.done(byHand(s, ...REASON));
    assert.ok(s.run().tasks.T1.integrated);
    s.done(s.task("set-status", "T1", "--status", "FAILED", "--reason", "red"));
    s.done(s.dispatch("T1"));
    const { changed, integrated, byHand: hand, worktree } = s.run().tasks.T1;
    assert.deepEqual([changed, integrated, hand, worktree], [undefined, undefined, undefined, undefined]);
  });
});

describe("what the main tree has now decides, not that it was integrated once", () => {
  it("an integration that was undone is refused, and can be repeated", () => {
    const s = handedIn();
    s.done(s.task("integrate", "T1"));
    s.git("checkout", "--", A);
    tested(s);
    refused(s.verified("T1"), BOTH);
    assert.match(s.done(s.task("integrate", "T1")).out, /copied src\/a\.ts/);
    tested(s);
    s.done(s.verified("T1"));
  });
  it("also when the worktree is gone", () => {
    const s = handedIn();
    s.done(s.task("integrate", "T1"));
    s.git("checkout", "--", A);
    removed(s, s.wt);
    tested(s);
    refused(s.verified("T1"), /^CN_TASK_NOT_INTEGRATED.*src\/a\.ts.*is gone/);
    refused(s.task("integrate", "T1"), /^CN_TASK_NOT_INTEGRATED.*src\/a\.ts.*is gone/);
  });
  it("only the file that isn't here is named and brought again", () => {
    const s = handedIn({ files: "src/", edits: { [A]: "2\n", [B]: "2\n" } });
    s.done(s.task("integrate", "T1"));
    s.put(B, "went on\n");
    s.git("checkout", "--", A);
    tested(s);
    const r = s.verified("T1");
    refused(r, BOTH);
    assert.doesNotMatch(r.err, /src\/b\.ts/);
    assert.match(s.done(s.task("integrate", "T1")).out, /copied src\/a\.ts\./);
    assert.deepEqual([s.get(A), s.get(B)], ["2\n", "went on\n"]);
  });
  it("a merge that was reverted is refused, and task integrate brings the files again", () => {
    const s = handedIn();
    merge(s, s.wt);
    s.git("revert", "--no-edit", "-m", "1", "HEAD");
    tested(s);
    refused(s.verified("T1"), BOTH);
    assert.match(s.done(s.task("integrate", "T1")).out, /copied src\/a\.ts/);
    assert.equal(s.get(A), "2\n");
  });
  it("a merge that kept the main tree's version is refused, and is no integration", () => {
    const s = handedIn();
    commit(s, A, "mine\n");
    merge(s, s.wt, "-s", "ours");
    tested(s);
    refused(s.verified("T1"), BOTH);
    refused(s.task("integrate", "T1"), /^CN_INTEGRATE_CONFLICT.*src\/a\.ts/);
    refused(s.verified("T1"), BOTH);
    assert.equal(s.get(A), "mine\n");
  });
  it("a branch merged before the result was collected still counts as changed", () => {
    const s = handedIn({ late: (x, wt) => merge(x, wt) });
    assert.deepEqual(s.run().tasks.T1.changed, [A]);
    s.git("reset", "-q", "--hard", "HEAD~1");
    tested(s);
    refused(s.verified("T1"), BOTH);
    assert.match(s.done(s.task("integrate", "T1")).out, /copied src\/a\.ts/);
  });
  it("with the worktree gone, only the changed files are compared", () => {
    const s = handedIn({ files: "src/" });
    s.edit(A, "2\n");
    s.edit(B, "somebody else\n");
    removed(s, s.wt);
    tested(s);
    s.done(s.verified("T1"));
  });
  it("a folder that git no longer has as a worktree counts as gone", () => {
    const s = handedIn();
    const list = join(s.dir, ".git", "worktrees");
    for (const name of readdirSync(list)) rmSync(join(list, name), { recursive: true });
    assert.ok(existsSync(s.wt));
    tested(s);
    refused(s.verified("T1"), /^CN_TASK_NOT_INTEGRATED.*src\/a\.ts.*is gone/);
    refused(s.task("integrate", "T1"), /^CN_TASK_NOT_INTEGRATED.*src\/a\.ts.*is gone/);
    s.edit(A, "2\n");
    s.done(s.task("integrate", "T1"));
  });
});

describe("a worktree task that changed nothing", () => {
  it("isn't refused, also when the main tree moved on and the worktree is gone", () => {
    const s = handedIn({ edits: {} });
    assert.deepEqual(s.run().tasks.T1.changed, []);
    commit(s, A, "moved on\n");
    assert.match(s.done(s.task("integrate", "T1")).out, /T1 changed none of its files/);
    removed(s, s.wt);
    assert.match(s.done(s.task("integrate", "T1")).out, /T1 changed none of its files/);
    assert.equal(s.get(A), "moved on\n");
    tested(s);
    s.done(s.verified("T1"));
  });
  it("isn't told to bring anything over", () => {
    const s = withRun({ level: "2" });
    s.make("T1", A, "--isolation", "worktree");
    const wt = s.worktree();
    s.done(s.dispatch("T1"));
    s.report("T1", "", wt);
    assert.doesNotMatch(s.done(s.task("collect", "T1", "--from", wt)).out, /task integrate/);
  });
  it("nor is one whose only changes were dropped", () => {
    const s = handedIn({ edits: { [B]: "2\n" } });
    refused(s.verified("T1"), /^CN_TASK_SCOPE/);
    s.done(s.task("scope", "T1", "--decision", "drop", "--reason", "not needed"));
    commit(s, A, "moved on\n");
    tested(s);
    s.done(s.verified("T1"));
    assert.equal(s.get(B), "export const b = 1;\n");
  });
  it("nor one that can't change files", () => {
    const s = handedIn({
      files: "",
      edits: {},
      more: ["--isolation", "worktree", "--owner", "codeneym:researcher"],
    });
    s.done(s.verified("T1", "--reason", "read its sources"));
  });
});

describe("collected without --from", () => {
  it("the warning says what follows, and VERIFIED is refused", () => {
    const s = withoutFrom(A);
    assert.match(
      s.out,
      /^WARNING: .*couldn't be compared.*Before T1 is VERIFIED.*task integrate --id T1 --by-hand --reason/m,
    );
    tested(s);
    refused(s.verified("T1"), /^CN_TASK_NOT_INTEGRATED.*T1.*without --from.*--by-hand --reason/);
    refused(s.task("integrate", "T1"), /^CN_TASK_NOT_INTEGRATED.*without --from.*--by-hand --reason/);
    s.edit(A, "2\n");
    tested(s);
    s.done(byHand(s, ...REASON));
    s.done(s.verified("T1"));
  });
  it("a result without changed files has nothing to bring", () => {
    const s = withoutFrom("");
    assert.doesNotMatch(s.out, /by-hand/);
    assert.match(s.done(s.task("integrate", "T1")).out, /T1 changed none of its files/);
    tested(s);
    s.done(s.verified("T1"));
  });
});

describe("collected without --from, then with it", () => {
  it("a result that doesn't say which files changed isn't one without changes", () => {
    const s = withRun({ level: "2" });
    s.make("T1", A, "--isolation", "worktree");
    s.done(s.dispatch("T1"));
    s.report("T1", "");
    const result = `${RUN}/task-T1-result.md`;
    s.put(result, s.get(result).replace("files_changed: []\n", ""));
    assert.match(s.done(s.task("collect", "T1")).out, /Before T1 is VERIFIED/);
    tested(s);
    refused(s.verified("T1"), /^CN_TASK_NOT_INTEGRATED.*without --from/);
    s.report("T1", "");
    refused(s.verified("T1"), /^CN_TASK_NOT_INTEGRATED.*without --from/);
  });
  it("can be collected once more, from its worktree", () => {
    const s = withRun({ level: "2" });
    s.make("T1", A, "--isolation", "worktree");
    const wt = s.worktree();
    s.done(s.dispatch("T1"));
    s.edit(A, "2\n", wt);
    s.report("T1", A, wt);
    s.report("T1", A);
    assert.match(s.done(s.task("collect", "T1")).out, /task collect --id T1 --from/);
    refused(s.task("collect", "T1"), /^CN_TASK_TRANSITION/);
    s.done(s.task("collect", "T1", "--from", wt));
    assert.deepEqual(s.run().tasks.T1.changed, [A]);
    refused(s.task("collect", "T1", "--from", wt), /^CN_TASK_TRANSITION/);
    s.done(s.task("integrate", "T1"));
    assert.equal(s.get(A), "2\n");
  });
  it("a refused collect leaves the result as it was", () => {
    const s = handedIn();
    const result = `${RUN}/task-T1-result.md`;
    const before = s.get(result);
    s.put(result, `${before}more\n`, s.wt);
    refused(s.task("collect", "T1", "--from", s.wt), /^CN_TASK_TRANSITION/);
    assert.equal(s.get(result), before);
  });
});

describe("a task that is VERIFIED in an older run", () => {
  const verified = () => {
    const s = handedIn();
    patchRun(s, (r) => {
      delete r.gates;
    });
    tested(s);
    assert.match(s.done(s.verified("T1")).out, /^WARNING: .*task integrate/m);
    return s;
  };
  it("can still be integrated, once", () => {
    const s = verified();
    assert.match(s.done(s.task("integrate", "T1")).out, /set-status --id T1 --status VERIFIED/);
    assert.equal(s.get(A), "2\n");
    refused(s.task("integrate", "T1"), /^CN_TASK_TRANSITION.*VERIFIED/);
    refused(byHand(s, ...REASON), /^CN_TASK_TRANSITION.*VERIFIED/);
  });
  it("or put on record as merged by hand", () => {
    const s = verified();
    s.edit(A, "2 and mine\n");
    s.done(byHand(s, ...REASON));
    assert.equal(s.run().tasks.T1.byHand, REASON[1]);
  });
});

describe("another command changes the task meanwhile", () => {
  const failed = (s: Run) => s.done(s.task("set-status", "T1", "--status", "FAILED", "--reason", "stopped"));
  const args = (s: Run) =>
    parseArgs([
      "task",
      "integrate",
      ...W,
      "--id",
      "T1",
      "--plugin-root",
      resolve("plugins/codeneym"),
      "--project",
      s.dir,
    ]);
  it("before the files are copied: nothing is written", () => {
    const s = handedIn();
    const old = s.run();
    failed(s);
    const before = s.get(`${RUN}/run.json`);
    assert.throws(() => taskIntegrate(args(s), s.dir, "w", old), /T1 was changed by another command/);
    assert.equal(s.get(A), "export const a = 1;\n");
    assert.equal(s.get(`${RUN}/run.json`), before);
  });
  /** Runs `during` in place of copying the file `name`, which is copied afterwards if it returns. */
  const copying = (name: string, during: () => void, run: () => void) => {
    const real = fs.copyFileSync;
    fs.copyFileSync = (from, to, mode) => {
      if (String(from).endsWith(name)) during();
      real(from, to, mode);
    };
    syncBuiltinESMExports();
    try {
      run();
    } finally {
      fs.copyFileSync = real;
      syncBuiltinESMExports();
    }
  };
  it("while they are copied: says which ones were, also in the journal", () => {
    const s = handedIn();
    copying(
      "a.ts",
      () => failed(s),
      () =>
        assert.throws(
          () => taskIntegrate(args(s), s.dir, "w", s.run()),
          (err: CnError) =>
            err.code === "CN_TASK_TRANSITION" &&
            /T1 was changed by another command.*copied src\/a\.ts/.test(err.message),
        ),
    );
    assert.equal(s.get(A), "2\n");
    assert.match(journal(s), /T1 · integration not recorded · copied src\/a\.ts/);
    assert.equal(s.run().tasks.T1.integrated ?? null, null);
  });
  it("a file that somebody writes while others are copied isn't overwritten", () => {
    for (const old of [true, false]) {
      const file = old ? B : "src/new.ts";
      const s = handedIn({ files: "src/", edits: { [A]: "2\n", [file]: "2\n" } });
      copying(
        "a.ts",
        () => s.put(file, "typed just now\n"),
        () =>
          assert.throws(
            () => taskIntegrate(args(s), s.dir, "w", s.run()),
            /src\/(?:b|new)\.ts changed in the main tree just now.*copied src\/a\.ts/,
          ),
      );
      assert.equal(s.get(file), "typed just now\n");
    }
  });
  it("the first copy fails halfway: names the file that may be written in part", () => {
    const s = handedIn();
    const broken = () => {
      s.put(A, "ha");
      throw new Error("ENOSPC: no space left");
    };
    copying("a.ts", broken, () =>
      assert.throws(
        () => taskIntegrate(args(s), s.dir, "w", s.run()),
        (err: CnError) =>
          err.code === "CN_TASK_NOT_INTEGRATED" &&
          /ENOSPC.*src\/a\.ts may be written only in part/.test(err.message) &&
          !/Nothing was written/.test(err.message),
      ),
    );
    assert.match(journal(s), /integration not recorded · src\/a\.ts may be written only in part/);
  });
  it("a copy that fails halfway says the same", () => {
    const s = handedIn({ files: "src/", edits: { [A]: "2\n", [B]: "2\n" } });
    const broken = () => {
      throw new Error("EBUSY: the file is in use");
    };
    copying("b.ts", broken, () =>
      assert.throws(() => taskIntegrate(args(s), s.dir, "w", s.run()), /EBUSY.*copied src\/a\.ts/),
    );
    assert.match(journal(s), /integration not recorded · copied src\/a\.ts/);
    s.done(s.task("integrate", "T1"));
    assert.deepEqual([s.get(A), s.get(B)], ["2\n", "2\n"]);
  });
});

describe("task integrate --by-hand", () => {
  it("warns about files that are still what they were", () => {
    const s = handedIn({ files: "src/", edits: { [A]: "2\n", [B]: "2\n" } });
    s.edit(A, "2 and mine\n");
    const out = s.done(byHand(s, ...REASON)).out;
    assert.match(out, /^WARNING: .*src\/b\.ts/m);
    assert.doesNotMatch(out, /src\/a\.ts/);
    tested(s);
    s.done(s.verified("T1"));
  });
  it("is refused again when the merge was undone, except for what was left on purpose", () => {
    const s = handedIn({ files: "src/", edits: { [A]: "2\n", [B]: "2\n" } });
    s.edit(A, "2 and mine\n");
    s.done(byHand(s, ...REASON));
    assert.deepEqual(s.run().tasks.T1.untouched, [B]);
    assert.match(s.done(s.task("integrate", "T1")).out, /src\/b\.ts.*left as/);
    s.git("checkout", "--", A);
    tested(s);
    const r = s.verified("T1");
    refused(r, BOTH);
    assert.doesNotMatch(r.err, /src\/b\.ts/);
    s.done(s.task("integrate", "T1"));
    assert.deepEqual([s.get(A), s.get(B)], ["2\n", "export const b = 1;\n"]);
  });
  /** The main tree went on with a version of its own, which the worker never took in. */
  const conflict = () => {
    const s = handedIn();
    commit(s, A, "main's\n");
    refused(s.task("integrate", "T1"), /^CN_INTEGRATE_CONFLICT.*src\/a\.ts/);
    return s;
  };
  const undone = (s: Run) => {
    s.git("checkout", "--", A);
    assert.equal(s.get(A), "main's\n");
    tested(s);
    refused(s.verified("T1"), BOTH);
  };
  it("is refused when undoing the merge brings back what the main tree had committed", () => {
    const s = conflict();
    s.edit(A, "both\n");
    assert.doesNotMatch(s.done(byHand(s, ...REASON)).out, /WARNING/);
    undone(s);
    refused(s.task("integrate", "T1"), /^CN_INTEGRATE_CONFLICT.*src\/a\.ts/);
    // Recorded once more as it is, it was left so on purpose.
    assert.match(s.done(byHand(s, ...REASON)).out, /^WARNING: .*src\/a\.ts/m);
    s.done(s.verified("T1"));
  });
  it("also when the worker's version was taken as it is", () => {
    for (const how of ["integrate", "VERIFIED"]) {
      const s = conflict();
      s.edit(A, "2\n");
      if (how === "integrate")
        assert.match(s.done(s.task("integrate", "T1")).out, /already in the main tree/);
      else {
        tested(s);
        s.done(s.verified("T1"));
      }
      undone(s);
    }
  });
  it("also when it was recorded again after the merge was committed", () => {
    const s = conflict();
    s.edit(A, "both\n");
    s.done(byHand(s, ...REASON));
    commit(s, A, "both\n");
    s.done(byHand(s, ...REASON));
    s.git("revert", "--no-edit", "HEAD");
    assert.equal(s.get(A), "main's\n");
    tested(s);
    refused(s.verified("T1"), BOTH);
  });
  it("warns when nothing was merged over the main tree's own version", () => {
    const s = conflict();
    assert.match(s.done(byHand(s, ...REASON)).out, /^WARNING: .*last commit.*src\/a\.ts/m);
    // The merge follows, and is recorded.
    s.edit(A, "both\n");
    s.done(byHand(s, ...REASON));
    undone(s);
  });
  it("counts when the merge was committed before it was recorded, also when work goes on", () => {
    const s = conflict();
    commit(s, A, "both\n");
    s.done(byHand(s, ...REASON));
    tested(s);
    s.done(s.verified("T1"));
    s.edit(A, "both, and more\n");
    tested(s);
    s.done(s.verified("T1"));
  });
  it("doesn't outlast a result that is collected again", () => {
    const s = withRun({ level: "2" });
    s.make("T1", A, "--isolation", "worktree");
    const wt = s.worktree();
    s.done(s.dispatch("T1"));
    s.edit(A, "2\n", wt);
    s.report("T1", A, wt);
    s.report("T1", A);
    s.done(s.task("collect", "T1"));
    s.done(byHand(s, ...REASON));
    s.done(s.task("collect", "T1", "--from", wt));
    assert.equal(s.run().tasks.T1.byHand ?? null, null);
    tested(s);
    refused(s.verified("T1"), BOTH);
  });
  it("needs a reason, and takes no value", () => {
    const s = handedIn();
    const before = s.get(`${RUN}/run.json`);
    refused(byHand(s), /^CN_ARG_MISSING.*--reason/, 2);
    refused(byHand(s, "--reason", "  "), /^CN_ARG_MISSING.*--reason/, 2);
    refused(s.task("integrate", "T1", "--by-hand=yes", ...REASON), /^CN_ARG_INVALID.*--by-hand/, 2);
    assert.equal(s.get(`${RUN}/run.json`), before);
    assert.equal(s.get(A), "export const a = 1;\n");
  });
  it("needs a collected result, a scope decision and a worktree task", () => {
    const s = withRun({ level: "2" });
    s.make("T1", A, "--isolation", "worktree");
    refused(byHand(s, ...REASON), /^CN_TASK_TRANSITION.*NOT_STARTED/);
    const wt = s.worktree();
    s.done(s.dispatch("T1"));
    refused(byHand(s, ...REASON), /^CN_TASK_TRANSITION.*IN_PROGRESS/);
    s.edit(B, "2\n", wt);
    s.report("T1", B, wt);
    s.done(s.task("collect", "T1", "--from", wt));
    refused(byHand(s, ...REASON), /^CN_TASK_SCOPE/);
    const here = withRun({ level: "2" });
    here.make("T1", A);
    here.work("T1", A, "2\n");
    refused(byHand(here, ...REASON), /^CN_ARG_INVALID.*here already/, 2);
  });
  it("records what was done without writing files, and makes the lead an author", () => {
    const s = handedIn({ level: "3" });
    removed(s, s.wt);
    s.edit(A, "2\n");
    s.approve("T1", "main");
    s.done(byHand(s, ...REASON));
    assert.equal(s.get(A), "2\n");
    assert.equal(s.run().tasks.T1.byHand, REASON[1]);
    assert.match(journal(s), /T1 · integrated by hand · merged both versions of the parser/);
    tested(s);
    refused(s.verified("T1"), /^CN_TASK_REVIEW_REQUIRED.*merged by hand.*main/);
    assert.match(s.approve("T1", "main").out, /doesn't count for T1.*merged by hand/);
    s.approve("T1");
    s.done(s.verified("T1"));
  });
  it("is what a conflict points to", () => {
    const s = handedIn();
    commit(s, A, "mine\n");
    refused(
      s.task("integrate", "T1"),
      /^CN_INTEGRATE_CONFLICT.*src\/a\.ts.*task integrate --id T1 --by-hand --reason/,
    );
    assert.equal(s.get(A), "mine\n");
  });
});

describe("an interrupted task integrate", () => {
  it("can be repeated: files that are here already don't stop the others", () => {
    const s = handedIn({ files: "src/", edits: { [A]: "2\n", [B]: "2\n" } });
    s.put(A, "2\n");
    assert.match(s.done(s.task("integrate", "T1")).out, /copied src\/b\.ts/);
    assert.deepEqual([s.get(A), s.get(B)], ["2\n", "2\n"]);
    assert.match(s.done(s.task("integrate", "T1")).out, /already in the main tree/);
  });
});

describe("tasks that own a folder with a dot in its name", () => {
  const FOLDER = "src/api.v2";
  const start = () => {
    const s = withRun({ level: "2" });
    mkdirSync(join(s.dir, FOLDER), { recursive: true });
    const worth = ["--blocking", "none", "--streams", "2", "--shared", "none", "--worth", "yes"];
    s.done(s.cli("run", "throughput", ...W, ...worth));
    return s;
  };
  it("don't run beside one that owns files in it", () => {
    const s = start();
    s.make("T1", FOLDER, "--isolation", "worktree");
    s.make("T2", `${FOLDER}/**`, "--isolation", "worktree");
    assert.match(s.done(s.cli("task", "conflicts", ...W)).out, /T1 ~ T2: src\/api\.v2 ~ src\/api\.v2\/\*\*/);
    s.done(s.dispatch("T1"));
    refused(s.dispatch("T2"), /^CN_TASK_OVERLAP.*T2 and T1/);
    // Without the folder, the name is taken for a file.
    rmSync(join(s.dir, FOLDER), { recursive: true });
    assert.equal(existsSync(join(s.dir, FOLDER)), false);
    s.done(s.dispatch("T2"));
  });
  it("don't get it with task scope while another one works in it", () => {
    const s = start();
    s.make("T1", A, "--isolation", "worktree");
    s.make("T2", `${FOLDER}/**`, "--isolation", "worktree");
    const wt = s.worktree();
    s.done(s.dispatch("T1"));
    s.done(s.dispatch("T2"));
    s.report("T1", FOLDER, wt);
    s.done(s.task("collect", "T1", "--from", wt));
    refused(
      s.task("scope", "T1", "--decision", "accept", "--reason", "needed"),
      /^CN_TASK_OVERLAP.*T2 is changing/,
    );
  });
});
