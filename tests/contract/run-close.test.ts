// Closing a run, checking it afterwards, and moving its base from one phase to the next.

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { finished, tested, text, verdict } from "./checked.ts";
import { openFixture } from "./fixtures.ts";
import { A, B } from "./handed-in.ts";
import { refused, type Session, session, W, withRun } from "./session.ts";

const update = (s: Session, ...more: string[]) => s.cli("workspace", "update", ...W, ...more);
const close = (s: Session, ...more: string[]) => update(s, "--status", "done", ...s.at(), ...more);
const done = (r: { code: number | null; out: string; err: string }) => {
  assert.equal(r.code, 0, r.out + r.err);
  return r.out;
};
const show = (s: Session) => done(s.cli("run", "show", ...W));
const journal = (s: Session) => done(s.cli("journal", "show", ...W));
const work = (s: Session) => JSON.parse(s.get(".codeneym/run/w/state.json"));

/** A run with a task that isn't VERIFIED: tasks and checks are open. */
const unfinishedRun = () => {
  const s = withRun();
  s.make("T1", A);
  s.work("T1", A, "2\n");
  return s;
};

describe("closing a run", () => {
  it("with an open condition is refused with the list, and nothing changes", () => {
    const s = unfinishedRun();
    for (const args of [
      ["--status", "done"],
      ["--phase", "done"],
    ]) {
      const r = update(s, ...args, ...s.at());
      refused(r, /^CN_RUN_UNFINISHED: .*tasks \(fail\): not finished: T1.*checks \(fail\)/);
      assert.match(r.err, /run check --work w/);
    }
    assert.equal(work(s).status, "active");
    assert.equal(s.run().closed, undefined);
  });
  it("with --reason closes it with open points, which stay on record", () => {
    const s = unfinishedRun();
    assert.match(done(close(s, "--reason", "out of time")), /with open points/);
    assert.equal(s.run().closed.result, "open");
    assert.match(show(s), /Closed with open points .*reason: out of time.*\n {2}tasks \(fail\)/);
    assert.match(journal(s), /closed with open tasks/);
    assert.match(journal(s), /closed with open points/);
    const r = text(s);
    assert.equal(r.code, 7);
    assert.match(r.out, /tasks \(fail\)[\s\S]*Its files are as they were then/);
  });
  it("of a finished one needs no reason", () => {
    const s = finished();
    done(close(s));
    assert.equal(s.run().closed.result, "complete");
    assert.match(show(s), /Closed as complete/);
    assert.doesNotMatch(journal(s), /closed with/);
  });
  it("as abandoned never needs one, and setting it back to active removes the record", () => {
    const s = unfinishedRun();
    done(update(s, "--status", "abandoned"));
    done(update(s, "--status", "active"));
    done(close(s, "--reason", "enough"));
    done(update(s, "--status", "active"));
    assert.equal(s.run().closed, null);
    assert.doesNotMatch(show(s), /Closed/);
  });
  it("judges with the track that the same command sets", () => {
    const s = withRun({ level: "2" });
    s.finish("T1", A, "2\n");
    refused(close(s, "--track", "full"), /approval \(fail\)/);
    assert.equal(work(s).status, "active");
    assert.equal(work(s).track, "full");
  });
  it("that is refused changes neither phase nor status, also when the track changes with it", () => {
    const s = unfinishedRun();
    done(update(s, "--status", "abandoned"));
    const phase = work(s).phase;
    refused(update(s, "--phase", "done", "--track", "full", ...s.at()), /CN_RUN_UNFINISHED/);
    assert.deepEqual([work(s).phase, work(s).status, work(s).track], [phase, "abandoned", "full"]);
  });
  it("keeps no secret from the reason", () => {
    const s = unfinishedRun();
    const key = ["ghp", "a1B2c3D4e5F6g7H8i9J0k1L2m3N4o5P6q7R8"].join("_");
    done(close(s, "--reason", `token ${key}`));
    for (const f of ["run.json", "journal.md"]) assert.ok(!s.get(`.codeneym/run/w/${f}`).includes(key), f);
  });
  it("of an older run works as before", () => {
    const s = session({ dir: openFixture("in-progress") });
    const r = s.cli("workspace", "update", ...W, "--status", "done", "--reason", "old");
    done(r);
    assert.equal(JSON.parse(s.get(".codeneym/run/w/run.json")).closed, undefined);
  });
});

describe("a closed run", () => {
  it("is still complete in a later session and after a commit, and stale after a change", () => {
    const s = finished();
    done(close(s));
    s.next("s2");
    assert.match(done(text(s)), /closed\.\nClosed as complete[\s\S]*Its files are as they were then/);
    s.git("add", A);
    s.git("commit", "-q", "-m", "work");
    done(text(s));
    s.put(A, "3\n");
    const r = text(s);
    assert.equal(r.code, 7);
    assert.match(r.out, /Stale: changed since then: src\/a\.ts/);
    assert.match(r.out, /--status active/);
  });
  it("is stale when a changed file is put back, or a new one appears", () => {
    const s = finished();
    done(close(s));
    s.put(A, "export const a = 1;\n");
    assert.match(text(s).out, /changed since then: src\/a\.ts/);
    s.put(A, "2\n");
    done(text(s));
    s.put("src/new.ts", "1\n");
    assert.match(text(s).out, /changed since then: src\/new\.ts/);
  });
  it("says what didn't pass, though nothing was open", () => {
    const s = withRun();
    s.make("T1", A);
    s.make("T2", B);
    s.work("T1", A, "2\n");
    tested(s);
    s.approve("T1");
    done(s.verified("T1"));
    done(s.task("set-status", "T2", "--status", "DEFERRED", "--reason", "not now"));
    s.approve(null);
    done(close(s));
    assert.match(done(text(s)), /Not passed, though not open: tasks \(accepted\)/);
  });
});

describe("the end of a phase", () => {
  const next = (s: Session) =>
    done(s.cli("run", "handoff", ...W, "--playbook", "ship", "--reason", "next phase", ...s.at()));
  const commit = (s: Session) => {
    s.git("add", "src");
    s.git("commit", "-q", "-m", "phase");
    return s.git("rev-parse", "HEAD");
  };
  it("moves the base when everything passes and is committed", () => {
    const s = finished();
    const head = commit(s);
    assert.match(next(s), new RegExp(`next phase starts at ${head.slice(0, 12)}`));
    assert.equal(s.run().base, head);
    // The next review is of this phase only.
    s.make("T2", B);
    s.work("T2", B, "2\n");
    tested(s);
    done(s.cli("review-package", "--base", head, ...W));
    verdict(s, "review", "approve", "codeneym:reviewer", ...s.at());
    assert.doesNotMatch(s.cli("review-package", "--base", head, ...W).out, /src\/a\.ts/);
  });
  it("keeps it, and says why, while something is uncommitted or open", () => {
    const s = finished();
    const base = s.run().base;
    assert.match(next(s), /base stays.*not committed: src\/a\.ts/);
    s.make("T2", B);
    commit(s);
    assert.match(
      done(s.cli("run", "handoff", ...W, "--playbook", "investigate", "--reason", "x", ...s.at())),
      /base stays.*`run check .*doesn't pass: tasks \(fail\)/,
    );
    assert.equal(s.run().base, base);
  });
});
