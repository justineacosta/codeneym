// Which changes in a worktree are the worker's, and what is never overwritten in the main tree.

import assert from "node:assert/strict";
import fs, { existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import {
  A,
  B,
  BOTH,
  byHand,
  commit,
  handedIn,
  inWt,
  merge,
  REASON,
  type Run,
  type Setup,
  tested,
} from "./handed-in.ts";
import { refused } from "./session.ts";

describe("what the worker did, and what it only took in from the main tree", () => {
  /** The main tree commits `file`, and the worker merges that before it hands in. */
  const tookIn = (s: Run, wt: string, file: string, text: string, ...how: string[]) => {
    commit(s, file, text);
    inWt(wt, "merge", "-q", ...how, "main");
  };
  const both = { files: "src/", edits: {} };
  /** T1 owns src/, took in a change of src/b.ts and edited only src/a.ts. */
  const mixed = (o: Setup = both, ...how: string[]) =>
    handedIn({
      ...o,
      late: (s, wt) => {
        tookIn(s, wt, B, "main's\n", ...how);
        s.put(A, "2\n", wt);
        s.report("T1", A, wt);
      },
    });
  for (const hand of [false, true])
    it(`undoing work built on a newer commit is refused${hand ? " after a merge by hand too" : ""}`, () => {
      const s = handedIn({
        edits: {},
        late: (x, wt) => {
          tookIn(x, wt, A, "1\n");
          x.put(A, "2\n", wt);
        },
      });
      if (hand) {
        s.put(A, "2\n");
        s.done(byHand(s, ...REASON));
      } else s.done(s.task("integrate", "T1"));
      s.git("checkout", "--", A);
      assert.equal(s.get(A), "1\n");
      tested(s);
      refused(s.verified("T1"), BOTH);
    });
  for (const [who, o] of [
    ["", both],
    [
      " by main without a list of files",
      { files: "", edits: {}, more: ["--isolation", "worktree", "--owner", "main"] },
    ],
  ] as const)
    for (const how of [["--no-ff"], ["--ff-only"]]) {
      it(`a change it took in with ${how[0]} isn't asked for when it is reverted${who}`, () => {
        const s = mixed({ ...o }, ...how);
        assert.deepEqual(s.run().tasks.T1.changed, [A]);
        s.git("revert", "--no-edit", "HEAD");
        assert.match(s.done(s.task("integrate", "T1")).out, /copied src\/a\.ts\./);
        assert.equal(s.get(B), "export const b = 1;\n");
        tested(s);
        s.done(s.verified("T1"));
      });
      it(`nor a conflict with ${how[0]} when it changes again${who}`, () => {
        const s = mixed({ ...o }, ...how);
        commit(s, B, "newer\n");
        s.done(s.task("integrate", "T1"));
        assert.deepEqual([s.get(A), s.get(B)], ["2\n", "newer\n"]);
      });
    }
  it("the same when its branch was merged before the result was collected", () => {
    const s = handedIn({
      files: "src/",
      edits: {},
      late: (x, wt) => {
        tookIn(x, wt, B, "main's\n", "--ff-only");
        x.put(A, "2\n", wt);
        merge(x, wt);
      },
    });
    assert.deepEqual(s.run().tasks.T1.changed, [A]);
  });
  it("also when it was put on top of the main tree's commits first", () => {
    const s = handedIn({
      files: "src/",
      edits: { [A]: "2\n" },
      late: (x, wt) => {
        inWt(wt, "commit", "-q", "-am", "work");
        commit(x, B, "main's\n");
        inWt(wt, "rebase", "-q", "main");
        x.git("merge", "-q", "--ff-only", inWt(wt, "rev-parse", "HEAD").trim());
      },
    });
    assert.deepEqual(s.run().tasks.T1.changed, [A]);
    s.git("revert", "--no-edit", "HEAD");
    s.done(s.task("integrate", "T1"));
    assert.deepEqual([s.get(A), s.get(B)], ["2\n", "main's\n"]);
  });
  it("a branch merged before the result was collected doesn't hide changes outside the task", () => {
    const s = handedIn({
      edits: { [A]: "2\n", [B]: "2\n" },
      late: (x, wt) => {
        x.report("T1", A, wt);
        merge(x, wt);
      },
    });
    assert.match(s.out, /SCOPE VIOLATION: .*src\/b\.ts/);
  });
  it("a file that the main tree took back on purpose isn't overwritten", () => {
    const s = handedIn({
      edits: {},
      late: (x, wt) => {
        tookIn(x, wt, A, "1\n");
        x.put(A, "2\n", wt);
      },
    });
    commit(s, A, "export const a = 1;\n");
    refused(s.task("integrate", "T1"), /^CN_INTEGRATE_CONFLICT.*src\/a\.ts/);
    assert.equal(s.get(A), "export const a = 1;\n");
  });
});

describe("names in another case, where the file system doesn't care", () => {
  const skip = process.platform !== "win32" && "only file systems of Windows are treated so";
  const NOWHERE = "typed, and nowhere else\n";
  for (const [how, files, reported] of [
    ["in the contract", "Src/a.ts,src/b.ts", B],
    ["in the report", `${A},${B}`, `SRC/A.ts, ${B}`],
    ["in the report of a task that owns the folder", "src/", `SRC/A.ts, ${B}`],
  ] as const)
    it(`never lose what somebody typed: ${how}`, { skip }, () => {
      const s = handedIn({
        files,
        edits: { [B]: "2\n" },
        late: (x, wt) => {
          x.report("T1", reported, wt);
          x.put(A, NOWHERE);
        },
      });
      s.done(s.task("integrate", "T1"));
      assert.deepEqual([s.get(A), s.get(B)], [NOWHERE, "2\n"]);
      assert.deepEqual(s.run().tasks.T1.changed, [B]);
      assert.deepEqual(Object.keys(s.run().tasks.T1.work.after), [B]);
    });
  it("are the same file for a scope decision", { skip }, () => {
    const s = handedIn({ edits: { [B]: "2\n" }, late: (x, wt) => x.report("T1", "SRC/B.ts", wt) });
    assert.deepEqual(s.run().tasks.T1.scopeViolations, [B]);
    assert.doesNotMatch(s.out, /not changed/);
  });
});

describe("a file that a later task changed back", () => {
  const HELPER = "src/helper.ts";
  const start = (copiedByLead = false) => {
    const s = handedIn({ files: `${A},${HELPER}`, edits: { [A]: "2\n", [HELPER]: "help\n" } });
    if (copiedByLead) {
      s.put(A, "2\n");
      s.put(HELPER, "help\n");
    } else s.done(s.task("integrate", "T1"));
    tested(s);
    s.done(s.verified("T1"));
    s.git("add", ".");
    s.git("commit", "-q", "-m", "T1");
    return s;
  };
  /** T2 builds on T1, deletes its helper and is VERIFIED. */
  const helperDeleted = (s: Run) => {
    s.make("T2", HELPER, "--depends", "T1");
    s.done(s.dispatch("T2"));
    rmSync(join(s.dir, HELPER));
    s.report("T2", HELPER);
    s.done(s.task("collect", "T2"));
    tested(s);
    s.done(s.verified("T2"));
  };
  for (const copiedByLead of [false, true])
    it(`isn't asked for when the earlier one is verified again${copiedByLead ? ", whose files the lead copied" : ""}`, () => {
      const s = start(copiedByLead);
      helperDeleted(s);
      for (const text of ["3\n", "4\n"]) {
        s.edit(A, text);
        tested(s);
        s.done(s.verified("T1"));
      }
      refused(s.task("integrate", "T1"), /^CN_TASK_TRANSITION.*VERIFIED/);
      assert.equal(existsSync(join(s.dir, HELPER)), false);
    });
  for (const deletedFirst of [true, false])
    it(`nor when the rest was brought again ${deletedFirst ? "after" : "before"} that`, () => {
      const s = start();
      if (deletedFirst) helperDeleted(s);
      s.put(A, "export const a = 1;\n");
      assert.match(s.done(s.task("integrate", "T1")).out, /copied src\/a\.ts\./);
      if (!deletedFirst) helperDeleted(s);
      tested(s);
      s.done(s.verified("T1"));
      assert.equal(existsSync(join(s.dir, HELPER)), false);
    });
  it("is asked for when nobody verified that", () => {
    const s = start();
    rmSync(join(s.dir, HELPER));
    tested(s);
    refused(s.verified("T1"), /^CN_TASK_NOT_INTEGRATED.*src\/helper\.ts/);
  });
  it("a task that was VERIFIED while the files were gone again doesn't excuse them", () => {
    const s = handedIn();
    s.done(s.task("integrate", "T1"));
    s.git("checkout", "--", A);
    s.make("T2", "src/", "--owner", "main");
    s.work("T2", B, "2\n");
    tested(s);
    s.done(s.verified("T2"));
    refused(s.verified("T1"), BOTH);
    assert.match(s.done(s.task("integrate", "T1")).out, /copied src\/a\.ts/);
    assert.equal(s.get(A), "2\n");
    tested(s);
    s.done(s.verified("T1"));
  });
  it("a task that was VERIFIED before the files came doesn't excuse them", () => {
    const s = handedIn();
    s.make("T2", "src/", "--owner", "main");
    s.work("T2", B, "2\n");
    tested(s);
    s.done(s.verified("T2"));
    tested(s);
    refused(s.verified("T1"), BOTH);
    s.done(s.task("integrate", "T1"));
    s.git("checkout", "--", A);
    tested(s);
    refused(s.verified("T1"), BOTH);
  });
});

describe("files that git ignores", () => {
  const LOCAL = "config/local.json";
  const VALUE = "only-on-this-machine";
  const first = (s: Run) => commit(s, ".gitignore", ".codeneym/run/\nconfig/\n");
  /** Says whose the file is without putting it into git or showing it. */
  const discreet = (text: string) => {
    assert.match(text, /git ignores config\/local\.json/);
    assert.doesNotMatch(text, new RegExp(`${VALUE}|git add`));
  };
  for (const [how, files] of [
    ["named one by one", `${A},${LOCAL}`],
    ["reported in a folder of the task", `${A},config`],
  ] as const)
    it(`are left for the lead to copy: ${how}`, () => {
      const s = handedIn({ files, first, edits: { [A]: "2\n", [LOCAL]: VALUE } });
      assert.doesNotMatch(s.out, /not changed/);
      tested(s);
      const r = s.verified("T1");
      refused(r, /^CN_TASK_NOT_INTEGRATED.*config\/local\.json/);
      discreet(r.err);
      const out = s.done(s.task("integrate", "T1")).out;
      assert.match(out, /copied src\/a\.ts/);
      discreet(out);
      assert.equal(existsSync(join(s.dir, LOCAL)), false);
      const left = s.task("integrate", "T1");
      refused(left, /^CN_TASK_NOT_INTEGRATED.*--by-hand --reason/);
      discreet(left.err);
      tested(s);
      refused(s.verified("T1"), /^CN_TASK_NOT_INTEGRATED.*config\/local\.json/);
      s.put(LOCAL, VALUE);
      s.done(s.verified("T1"));
    });
  it("named, but not reported, are found too", () => {
    const s = handedIn({
      files: LOCAL,
      first,
      edits: {},
      late: (x, wt) => x.put(LOCAL, VALUE, wt),
    });
    assert.deepEqual(s.run().tasks.T1.changed, [LOCAL]);
    refused(s.task("integrate", "T1"), /^CN_TASK_NOT_INTEGRATED.*config\/local\.json/);
  });
  it("another version in the main tree needs a merge on record", () => {
    const s = handedIn({ files: LOCAL, first, edits: { [LOCAL]: VALUE } });
    s.put(LOCAL, "mine");
    tested(s);
    refused(s.verified("T1"), /^CN_TASK_NOT_INTEGRATED.*config\/local\.json/);
    s.done(byHand(s, ...REASON));
    s.done(s.verified("T1"));
    assert.equal(s.get(LOCAL), "mine");
  });
  it("aren't the worker's when the worktree only got a copy", () => {
    const s = handedIn({
      files: `${A},${LOCAL}`,
      first: (x) => {
        first(x);
        x.put(LOCAL, "mine");
      },
      late: (x, wt) => x.put(LOCAL, "mine", wt),
    });
    s.put(LOCAL, "mine, later");
    s.done(s.task("integrate", "T1"));
    tested(s);
    s.done(s.verified("T1"));
  });
});

describe("a folder of the main tree that is a link", () => {
  it("isn't written through", () => {
    const s = handedIn({
      files: "src/",
      edits: { "src/gen/new.ts": "2\n" },
      first: (x) => commit(x, ".gitignore", ".codeneym/run/\nsrc/gen\n"),
      late: (_, wt) => void inWt(wt, "add", "-f", "src/gen/new.ts"),
    });
    const outside = mkdtempSync(join(tmpdir(), "cn-outside-"));
    fs.symlinkSync(outside, join(s.dir, "src/gen"), "junction");
    // Not ignored any more, so that only the link is in the way.
    s.put(".gitignore", ".codeneym/run/\n");
    refused(s.task("integrate", "T1"), /^CN_INTEGRATE_CONFLICT.*src\/gen\/new\.ts/);
    assert.deepEqual(readdirSync(outside), []);
  });
});

describe("a worktree task without a list of files", () => {
  const more = (owner: string) => ["--isolation", "worktree", "--owner", owner];
  it("doesn't own what was dropped", () => {
    const s = handedIn({ files: "", more: more("other:writer") });
    refused(s.task("integrate", "T1"), /^CN_TASK_SCOPE.*src\/a\.ts/);
    s.done(s.task("scope", "T1", "--decision", "drop", "--reason", "not needed"));
    assert.match(s.done(s.task("integrate", "T1")).out, /nothing to bring over/);
    assert.equal(s.get(A), "export const a = 1;\n");
  });
  it("owns what was accepted", () => {
    const s = handedIn({ files: "", more: more("other:writer") });
    s.done(s.task("scope", "T1", "--decision", "accept", "--reason", "needed"));
    s.done(s.task("integrate", "T1"));
    assert.equal(s.get(A), "2\n");
  });
  it("owns whatever it changed when main did it", () => {
    const s = handedIn({ files: "", more: more("main") });
    tested(s);
    refused(s.verified("T1"), BOTH);
    s.done(s.task("integrate", "T1"));
    assert.equal(s.get(A), "2\n");
  });
});
