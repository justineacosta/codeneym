// Every command on a run that the published 0.4.0-rc.3 made: it works, what isn't on record stays unknown, and no
// approval, result or status is made up.

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { check, tested, text } from "./checked.ts";
import { openFixture, RUN_FIXTURES, type RunFixture } from "./fixtures.ts";
import { A, B } from "./handed-in.ts";
import { RUN, session, W, withRun } from "./session.ts";

type Result = { code: number | null; out: string; err: string };
const done = (r: Result) => {
  assert.equal(r.code, 0, r.out + r.err);
  return r.out;
};

function older(name: RunFixture) {
  const s = session({ dir: openFixture(name) });
  const run = () => JSON.parse(s.get(`${RUN}/run.json`));
  const task = (sub: string, id: string, ...more: string[]) => s.cli("task", sub, ...W, "--id", id, ...more);
  return { ...s, run, task };
}

/** What older runs never had on record, and no command may add on its own. */
const noneMadeUp = (r: Record<string, unknown>) => {
  for (const k of ["gates", "base", "approvals", "risks", "peak", "closed"]) assert.equal(r[k], undefined, k);
};

describe("a run of 0.4.0-rc.3", () => {
  for (const name of RUN_FIXTURES)
    it(`${name}: everything that only reads changes nothing`, () => {
      const s = older(name);
      const before = s.get(`${RUN}/run.json`);
      assert.match(done(s.cli("run", "show", ...W)), /Run w: level L3/);
      done(s.cli("task", "graph", ...W));
      done(s.cli("task", "conflicts", ...W));
      done(s.cli("journal", "show", ...W));
      assert.equal(check(s).code, 7);
      assert.equal(s.get(`${RUN}/run.json`), before);
      // `validate` copies the contract into the run, as it did; it adds nothing else.
      done(s.cli("task", "validate", ...W, "--id", "T1"));
      const after = JSON.parse(s.get(`${RUN}/run.json`));
      noneMadeUp(after);
      assert.deepEqual(after.tasks, { ...JSON.parse(before).tasks, T1: after.tasks.T1 });
      assert.equal(after.tasks.T1.status, JSON.parse(before).tasks.T1.status);
    });

  it("a handed-in task is verified as before, after the checks ran here", () => {
    const s = older("collected");
    const verify = () => s.task("set-status", "T1", "--status", "VERIFIED", ...s.at());
    assert.notEqual(verify().code, 0, "no check ran in this session");
    assert.equal(s.run().tasks.T1.status, "IMPLEMENTED_NOT_VERIFIED");
    s.edit(A, s.get(A));
    tested(s);
    done(verify());
    assert.equal(s.run().tasks.T1.status, "VERIFIED");
    noneMadeUp(s.run());
  });

  it("a task in progress is collected, and a new one starts without an approval", () => {
    const s = older("in-progress");
    s.edit(B, "export const b = 2;\n");
    s.put(
      `${RUN}/task-T2-result.md`,
      "---\nschema: codeneym.result/1\ntask: T2\nstatus: IMPLEMENTED_NOT_VERIFIED\nagent: codeneym:implementer\nfiles_changed: [src/b.ts]\n---\n\n## Summary\nDone.\n\n## Evidence\n- green: ok\n\n## Blockers\nnone\n",
    );
    done(s.task("collect", "T2"));
    tested(s);
    s.agent("codeneym:reviewer");
    done(
      s.cli(
        ..."verdict add --kind review --result approve --base HEAD --by codeneym:reviewer --task T2".split(
          " ",
        ),
        ...W,
        ...s.at(),
      ),
    );
    done(s.cli("verdict", "check", ...W, "--base", "HEAD", "--task", "T2"));
    done(s.task("set-status", "T2", "--status", "VERIFIED", ...s.at()));
    // T1's file is as its worker left it, but rc3 kept no list of it.
    assert.match(done(s.cli("run", "show", ...W)), /T1/);
    noneMadeUp(s.run());
  });

  it("takes checkpoints and hand-offs, and keeps no base that it never had", () => {
    const s = older("in-progress");
    done(s.cli("run", "checkpoint", ...W, "--note", "here", "--next", "T2"));
    const r = s.cli("run", "handoff", ...W, "--playbook", "ship", "--reason", "next", ...s.at());
    assert.match(done(r), /base stays.*no base on record/);
    noneMadeUp(s.run());
  });

  it("closes as before: with a reason only while tasks are open", () => {
    const s = older("in-progress");
    const close = (...more: string[]) => s.cli("workspace", "update", ...W, "--status", "done", ...more);
    const r = close();
    assert.match(r.err, /^CN_RUN_UNFINISHED: .*T2/);
    done(close("--reason", "old work"));
    noneMadeUp(s.run());
    // Closed without a record: `run check` still says what it can't know.
    assert.equal(check(s).code, 7);
    assert.match(text(s).out, /unknown/);
  });

  it("a worktree task started now is brought into the main tree", () => {
    const s = older("collected");
    done(s.task("set-status", "T1", "--status", "FAILED", "--reason", "again"));
    s.git("checkout", "-q", "--", A);
    done(s.task("dispatch", "T1", ...s.at()));
    const wt = s.worktree();
    s.put(A, "export const a = 3;\n", wt);
    s.put(
      `${RUN}/task-T1-result.md`,
      "---\nschema: codeneym.result/1\ntask: T1\nstatus: IMPLEMENTED_NOT_VERIFIED\nagent: codeneym:implementer\nfiles_changed: [src/a.ts]\n---\n\n## Summary\nDone.\n\n## Evidence\n- green: ok\n\n## Blockers\nnone\n",
      wt,
    );
    done(s.task("collect", "T1", "--from", wt));
    done(s.task("integrate", "T1"));
    assert.match(s.get(A), /a = 3/);
    noneMadeUp(s.run());
  });
});

describe("run show", () => {
  it("with 20 tasks stays quick", () => {
    const s = withRun();
    for (let i = 1; i <= 20; i++) s.make(`T${i}`, `src/f${i}.ts`);
    const from = performance.now();
    done(s.cli("run", "show", ...W));
    const ms = Math.round(performance.now() - from);
    console.log(`run show, 20 tasks: ${ms} ms`);
    assert.ok(ms < 2000, `${ms} ms`);
  });
});
