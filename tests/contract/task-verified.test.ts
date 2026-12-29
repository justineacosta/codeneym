// VERIFIED holds for the files as they are: what the checks ran on, in this session or a new one.

import assert from "node:assert/strict";
import { rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { recordEdit, recordVerify, updateLedger } from "../../src/lib/ledger.ts";
import { RUN, refused, W, withRun } from "./session.ts";

/** T1 changed src/a.ts and was handed in. */
const collected = (o: Parameters<typeof withRun>[0] = {}) => {
  const s = withRun({ level: "2", ...o });
  s.make("T1", "src/a.ts");
  s.work("T1", "src/a.ts", "2\n");
  return s;
};
/** Run by itself a second time, so that the contents show what it changed. */
const tested = (s: { ran: (c: string) => void }, c = "pnpm test") => {
  s.ran(c);
  s.ran(c);
};

describe("the checks have to have run on these files", () => {
  it("keeps what VERIFIED rested on", () => {
    const s = collected();
    tested(s);
    s.done(s.verified("T1"));
    const v = s.run().tasks.T1.verified;
    assert.deepEqual(Object.keys(v.files), ["src/a.ts"]);
    assert.deepEqual(v.checks, ["pnpm test"]);
    assert.equal(v.head, s.git("rev-parse", "HEAD"));
    assert.equal(v.session, "s1");
    assert.equal(v.compared, true);
  });
  it("a change in an editor after the check is noticed", () => {
    const s = collected();
    tested(s);
    s.put("src/a.ts", "typed\n");
    refused(s.verified("T1"), /^CN_TASK_UNVERIFIED.*src\/a\.ts.*pnpm test/);
    tested(s);
    s.done(s.verified("T1"));
  });
  it("a file replaced by a folder of that name can be VERIFIED", () => {
    const s = withRun({ level: "2" });
    s.put("src/x", "one file\n");
    s.git("add", ".");
    s.git("commit", "-q", "-m", "x");
    s.make("T1", "src/x");
    s.done(s.dispatch("T1"));
    rmSync(join(s.dir, "src/x"));
    s.edit("src/x/index.ts", "1\n");
    s.report("T1", "src/x/index.ts");
    s.done(s.task("collect", "T1"));
    tested(s);
    s.done(s.verified("T1"));
    assert.doesNotMatch(s.cli("run", "show", ...W).out, /stale|unknown/);
    s.git("add", ".");
    s.git("commit", "-q", "-m", "folder");
    assert.doesNotMatch(s.cli("run", "show", ...W).out, /stale|unknown/);
  });
  it("one in a file of another task isn't this task's concern", () => {
    const s = collected();
    tested(s);
    s.put("src/b.ts", "typed\n");
    s.done(s.verified("T1"));
  });
  it("a check that rewrote the file has to run again", () => {
    const s = collected();
    tested(s);
    s.put("src/a.ts", "formatted by the check\n");
    s.ran("pnpm test");
    refused(s.verified("T1"), /^CN_TASK_UNVERIFIED.*pnpm test.*src\/a\.ts.*run it again/);
    s.ran("pnpm test");
    s.done(s.verified("T1"));
  });
  it("says so when it couldn't look for rewrites", () => {
    const s = collected();
    s.edit("src/a.ts", "3\n");
    s.ran("pnpm test", { ms: null });
    assert.match(s.done(s.verified("T1")).out, /couldn't tell whether a check changed files while it ran/);
  });
  it("a check that ran only in the worker's worktree doesn't count here", () => {
    const s = withRun({ level: "2" });
    const wt = s.worktree();
    s.make("T1", "src/a.ts", "--isolation", "worktree");
    s.done(s.dispatch("T1"));
    s.edit("src/a.ts", "2\n", wt);
    s.ran("pnpm test", { cwd: wt });
    s.ran("pnpm test", { cwd: wt });
    s.report("T1", "src/a.ts", wt);
    s.done(s.task("collect", "T1", "--from", wt));
    s.done(s.task("integrate", "T1"));
    refused(s.verified("T1"), /^CN_TASK_UNVERIFIED.*pnpm test.*worktree/);
    tested(s);
    s.done(s.verified("T1"));
  });
  it("a linter alone doesn't, nor does the check of another area", () => {
    const s = collected();
    tested(s, "pnpm lint");
    refused(s.verified("T1"), /^CN_TASK_UNVERIFIED/);
    const areas = [
      { paths: ["src/a.ts"], commands: ["test-a"] },
      { paths: ["src/b.ts"], commands: ["test-b"] },
    ];
    const t = collected({ config: { verify: { areas } } });
    t.next("s2");
    tested(t, "test-b");
    refused(t.verified("T1"), /^CN_TASK_UNVERIFIED.*test-a/);
    tested(t, "test-a");
    t.done(t.verified("T1"));
  });
  it("a folder with a dot in its name is in the area that covers its files", () => {
    const areas = [{ paths: ["src/api.v2/**"], commands: ["test-api"] }];
    const s = withRun({ level: "2", config: { verify: { areas } } });
    s.put("src/api.v2/index.ts", "1\n");
    s.git("add", ".");
    s.git("commit", "-q", "-m", "api");
    s.make("T1", "src/api.v2");
    s.work("T1", "src/api.v2/index.ts", "2\n");
    // Only the areas ask for test-api: the session's own edits are in another one.
    s.next("s2");
    tested(s);
    refused(s.verified("T1"), /^CN_TASK_UNVERIFIED.*test-api/);
    tested(s, "test-api");
    s.done(s.verified("T1"));
  });
  it("a check of the whole project covers an area", () => {
    const areas = [{ paths: ["src/a.ts"], commands: ["test-a"] }];
    const s = collected({ config: { verify: { commands: ["test-all"], areas } } });
    tested(s, "test-all");
    s.done(s.verified("T1"));
  });
  it("an area's result holds while other areas change", () => {
    const areas = [
      { paths: ["src/a.ts"], commands: ["test-a"] },
      { paths: ["src/b.ts"], commands: ["test-b"] },
    ];
    const s = collected({ config: { verify: { areas } } });
    tested(s, "test-a");
    s.edit("src/b.ts", "2\n");
    tested(s, "test-b");
    s.done(s.verified("T1"));
  });
  it("a task without a file list is compared with everything that changed", () => {
    const s = withRun({ level: "2" });
    s.make("T1", "", "--owner", "main");
    s.done(s.dispatch("T1"));
    s.edit("src/b.ts", "2\n");
    s.report("T1", "src/b.ts");
    s.done(s.task("collect", "T1"));
    tested(s);
    s.put("src/b.ts", "typed\n");
    refused(s.verified("T1"), /^CN_TASK_UNVERIFIED.*src\/b\.ts/);
    tested(s);
    s.done(s.verified("T1"));
    assert.deepEqual(Object.keys(s.run().tasks.T1.verified.files), ["src/b.ts"]);
  });
  it("files that don't count as code aren't compared", () => {
    const s = withRun({ level: "2" });
    s.make("T1", "src/a.ts,README.md");
    s.work("T1", "src/a.ts", "2\n");
    tested(s);
    s.put("README.md", "typed\n");
    s.done(s.verified("T1"));
  });
});

describe("a waiver", () => {
  const waive = (s: ReturnType<typeof collected>) =>
    s.done(s.cli("ledger", "waive", ...s.at(), "--reason", "needs the staging server"));
  it("counts for the files it was given for", () => {
    const s = collected();
    waive(s);
    s.put("src/a.ts", "typed\n");
    refused(s.verified("T1"), /^CN_TASK_UNVERIFIED.*waive.*src\/a\.ts/);
    waive(s);
    s.done(s.verified("T1"));
    assert.equal(s.run().tasks.T1.verified.state, "waived");
  });
});

describe("a record without files, from an older hook", () => {
  const older = (s: ReturnType<typeof collected>, editAfter: boolean) =>
    updateLedger(s.data, "s1", s.dir, (l) => {
      recordVerify(l, { cmd: "pnpm test", runner: "pnpm test", outcome: "pass", exit: 0, agentType: null });
      if (editAfter) recordEdit(l, "src/b.ts", null);
    });
  it("counts, with a note, if nothing was edited since", () => {
    const s = collected();
    older(s, false);
    assert.match(s.done(s.verified("T1")).out, /couldn't be compared with those the checks ran on/);
    assert.equal(s.run().tasks.T1.verified.compared, false);
    const t = collected();
    older(t, true);
    refused(t.verified("T1"), /^CN_TASK_UNVERIFIED/);
  });
  it("too many changed files are such a case too", () => {
    const s = collected();
    for (let i = 0; i < 1001; i++) writeFileSync(join(s.dir, "src", `gen-${i}.ts`), "x\n");
    tested(s);
    assert.match(s.done(s.verified("T1")).out, /couldn't be compared/);
  });
  it("a check pushed out by newer ones isn't", () => {
    const s = collected();
    s.put(`${RUN}/task-T1.md`, s.get(`${RUN}/task-T1.md`).replace("Look at it", "`pnpm test:main`"));
    tested(s, "pnpm test:main");
    for (let i = 0; i < 10; i++) s.ran(`pnpm test:${i}`);
    refused(s.verified("T1"), /^CN_TASK_UNVERIFIED.*pnpm test:main/);
    tested(s, "pnpm test:main");
    s.done(s.verified("T1"));
  });
});

describe("a new session", () => {
  it("a finished task can be VERIFIED once its checks pass there, without an edit", () => {
    const s = withRun();
    s.make("T1", "src/a.ts");
    s.work("T1", "src/a.ts", "2\n");
    s.approve("T1");
    s.next("s2");
    refused(s.verified("T1"), /^CN_TASK_UNVERIFIED/);
    s.ran("pnpm test", { ok: false });
    refused(s.verified("T1"), /^CN_TASK_UNVERIFIED.*failed/);
    s.ran("pnpm test");
    s.done(s.verified("T1"));
    assert.equal(s.run().tasks.T1.verified.session, "s2");
  });
  it("the review rules stay", () => {
    const s = withRun();
    s.make("T1", "src/a.ts");
    s.work("T1", "src/a.ts", "2\n");
    s.next("s2");
    s.ran("pnpm test");
    refused(s.verified("T1"), /^CN_TASK_REVIEW_REQUIRED/);
  });
});

describe("verifying again", () => {
  it("renews the record without using an attempt, and keeps the old one", () => {
    const s = withRun();
    s.finish("T1", "src/a.ts", "2\n");
    const first = s.run().tasks.T1.verified;
    s.git("add", ".");
    s.git("commit", "-q", "-m", "x");
    s.next("s2");
    s.ran("pnpm test");
    assert.match(s.done(s.verified("T1")).out, /T1: VERIFIED again/);
    const t = s.run().tasks.T1;
    assert.equal(t.attempt, 1);
    assert.equal(t.verified.session, "s2");
    assert.deepEqual(t.verified.files, first.files);
    const { files: _, ...old } = first;
    assert.deepEqual(t.past, [old]);
  });
  it("needs evidence and a review of the new code; without them the old record stays", () => {
    const s = withRun();
    s.finish("T1", "src/a.ts", "2\n");
    const before = s.get(`${RUN}/run.json`);
    s.edit("src/a.ts", "3\n");
    refused(s.verified("T1"), /^CN_TASK_UNVERIFIED/);
    tested(s);
    refused(s.verified("T1"), /^CN_TASK_REVIEW_REQUIRED/);
    assert.equal(s.get(`${RUN}/run.json`), before);
    s.approve("T1");
    s.done(s.verified("T1"));
  });
  it("what no longer holds stays in the history", () => {
    const s = withRun();
    s.finish("T1", "src/a.ts", "2\n");
    s.done(s.task("set-status", "T1", "--status", "FAILED", "--reason", "broke"));
    assert.equal(s.run().tasks.T1.verified, null);
    assert.equal(s.run().tasks.T1.past.length, 1);
    s.done(s.dispatch("T1", "--decision", "try again"));
    assert.equal(s.run().tasks.T1.past.length, 1, "also after the next attempt began");
  });
});

describe("a task without code", () => {
  const research = () => {
    const s = withRun();
    s.make("T1", "", "--owner", "codeneym:researcher");
    s.done(s.dispatch("T1"));
    s.report("T1", "");
    s.done(s.task("collect", "T1"));
    return s;
  };
  it("is accepted with a reason, called that, and lets others start", () => {
    const s = research();
    refused(s.verified("T1"), /^CN_TASK_UNVERIFIED.*--reason/);
    const r = s.done(
      s.task("set-status", "T1", "--status", "VERIFIED", "--reason", "read its three sources"),
    );
    assert.match(r.out, /accepted, no code/);
    assert.equal(s.run().tasks.T1.verified.state, "accepted");
    assert.match(s.cli("run", "show", ...W).out, /T1 {2}\[VERIFIED\].*accepted, no code/);
    s.make("T2", "src/a.ts", "--depends", "T1");
    s.done(s.dispatch("T2"));
  });
  it("a task that may change files can't take that way", () => {
    const s = withRun();
    s.make("T1", "src/a.ts");
    s.work("T1", "src/a.ts", "2\n");
    refused(s.verified("T1", "--reason", "looks right to me"), /^CN_TASK_UNVERIFIED/);
    s.make("T2", "", "--owner", "main");
    s.done(s.dispatch("T2"));
    s.report("T2", "");
    s.done(s.task("collect", "T2"));
    refused(s.verified("T2", "--reason", "looks right to me"), /^CN_TASK_UNVERIFIED/);
  });
});
