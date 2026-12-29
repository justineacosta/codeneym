// Does VERIFIED still hold for the files as they are, and why can't a task start? Both are answered from records alone.

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { currentFiles, freshness, waiting } from "../../src/lib/current.ts";
import { type Files, recordable } from "../../src/lib/fingerprint.ts";
import { newRun, type RunState, type RunTask, readyTasks, type Verified } from "../../src/lib/run.ts";

type Some = Partial<RunTask>;

const task = (t: Some = {}): RunTask => ({
  status: "NOT_STARTED",
  owner: "codeneym:implementer",
  depends_on: [],
  files_owned: [],
  isolation: "none",
  attempt: 1,
  dispatch: null,
  verified: null,
  scopeViolations: [],
  updatedAt: "",
  ...t,
});
const record = (at: number, files: Files | null | undefined): Verified => ({
  gen: 1,
  session: "s1",
  state: "verified",
  at: `2026-12-28T10:00:0${at}.000Z`,
  ...(files === undefined ? {} : { files }),
});
/** A VERIFIED task that owned these files, and what they were. */
const done = (owned: string[], at: number, files: Files | null | undefined, more: Some = {}) =>
  task({ status: "VERIFIED", files_owned: owned, verified: record(at, files), ...more });
const started = (t: Some) =>
  task({ dispatch: { gen: 1, session: "s1", at: "2026-12-28T10:00:00.000Z" }, ...t });
const run = (tasks: Record<string, RunTask>, gates = true): RunState => ({
  ...newRun("w", 3, "feature", "goal"),
  ...(gates ? { gates: 1 as const } : {}),
  tasks,
});
/** What the project's files are now, for each task that is VERIFIED. */
const now = (r: RunState, files: Files) => Object.fromEntries(Object.keys(r.tasks).map((id) => [id, files]));
const states = (r: RunState, files: Files) =>
  Object.fromEntries(
    Object.entries(freshness(r, now(r, files))).map(([id, f]) => [
      id,
      f.changed.length ? `${f.state}: ${f.changed.join(", ")}` : f.state,
    ]),
  );
const A = "src/a.ts";
const B = "src/b.ts";
const C = "src/c.ts";

describe("how current works out", () => {
  it("unchanged files are current, committed or not", () => {
    assert.deepEqual(states(run({ T1: done([A], 1, { [A]: "1" }) }), { [A]: "1" }), { T1: "current" });
  });
  it("an edit by hand or by an unfinished task makes it stale, until it is undone", () => {
    const r = run({
      T1: done([A], 1, { [A]: "1" }),
      T2: started({ status: "IN_PROGRESS", files_owned: [A], depends_on: ["T1"] }),
    });
    assert.deepEqual(states(r, { [A]: "2" }), { T1: `stale: ${A}` });
    assert.deepEqual(states(r, { [A]: "1" }), { T1: "current" });
  });
  it("another task that changed the file and is VERIFIED keeps it current, whether it depends on T1 or not", () => {
    for (const depends_on of [[], ["T1"]]) {
      const r = run({
        T1: done([A], 1, { [A]: "1" }),
        T2: done([A], 2, { [A]: "2" }, { depends_on }),
      });
      assert.deepEqual(states(r, { [A]: "2" }), { T1: "current", T2: "current" });
      // Back to what T1 made: nobody checked that together with T2's work.
      assert.deepEqual(states(r, { [A]: "1" }), { T1: `stale: ${A}`, T2: `stale: ${A}` });
    }
  });
  it("so does one that took the file over", () => {
    const r = run({
      T1: done([A], 1, { [A]: "1" }),
      T2: done([B, A], 2, { [A]: "2", [B]: "2" }, { accepted: [A] }),
    });
    // Each task is asked about its own files only.
    const f = freshness(r, { T1: { [A]: "2" }, T2: { [A]: "2", [B]: "2" } });
    assert.deepEqual([f.T1!.state, f.T2!.state], ["current", "current"]);
  });
  it("a VERIFIED task that failed later has no say any more", () => {
    const r = run({ T1: done([A], 1, { [A]: "1" }), T2: started({ status: "FAILED", files_owned: [A] }) });
    assert.deepEqual(states(r, { [A]: "2" }), { T1: `stale: ${A}` });
  });
  it("a new file in an owned folder, unless a newer record has it", () => {
    const files = { [A]: "1", "src/new.ts": "1" };
    const T1 = done(["src/**"], 1, { [A]: "1" });
    assert.deepEqual(states(run({ T1 }), files), { T1: "stale: src/new.ts" });
    const later = done(["src/new.ts"], 2, { "src/new.ts": "1" });
    const earlier = done(["src/new.ts"], 0, { "src/new.ts": "1" });
    assert.equal(freshness(run({ T1, T2: later }), { T1: files }).T1!.state, "current");
    assert.equal(freshness(run({ T1, T2: earlier }), { T1: files }).T1!.state, "stale");
  });
  it("a deleted file, unless a newer record says that it is gone", () => {
    const T1 = done([A], 1, { [A]: "1" });
    assert.deepEqual(states(run({ T1 }), {}), { T1: `stale: ${A}` });
    assert.deepEqual(states(run({ T1 }), { [A]: "-" }), { T1: `stale: ${A}` });
    assert.equal(states(run({ T1, T2: done([A], 2, { [A]: "-" }) }), {}).T1, "current");
    // A committed deletion isn't in the list any more, but the folder was looked at.
    assert.equal(states(run({ T1, T2: done(["src/**"], 2, {}) }), {}).T1, "current");
    assert.deepEqual(states(run({ T1: done([A], 1, { [A]: "-" }) }), {}), { T1: "current" });
  });
  it("two records of the same moment: the higher id counts, in whatever order they were added", () => {
    const T2 = done([A], 1, { [A]: "2" });
    const T10 = done([A], 1, { [A]: "10" });
    for (const r of [run({ T2, T10 }), run({ T10, T2 })]) {
      assert.equal(states(r, { [A]: "10" }).T2, "current");
      assert.equal(states(r, { [A]: "2" }).T10, `stale: ${A}`);
    }
  });
  it("the answer doesn't depend on the order of the tasks", () => {
    const list: [string, RunTask][] = [
      ["T1", done(["src"], 3, { [A]: "3", [B]: "1" })],
      ["T2", done([A], 1, { [A]: "1" })],
      ["T3", done([B], 2, { [B]: "2" })],
    ];
    const files = { [A]: "3", [B]: "2" };
    const want = states(run(Object.fromEntries(list)), files);
    assert.deepEqual(states(run(Object.fromEntries(list.toReversed())), files), want);
    assert.equal(want.T3, `stale: ${B}`);
  });
  it("without a fingerprint, or without a look at the files, it is unknown", () => {
    for (const files of [null, undefined])
      assert.deepEqual(states(run({ T1: done([A], 1, files) }), { [A]: "1" }), { T1: "unknown" });
    const T1 = done([A], 1, { [A]: "1" });
    assert.deepEqual(freshness(run({ T1 }), {}).T1, { state: "unknown", changed: [] });
    // A look that failed is told apart, because trying again can help.
    assert.deepEqual(freshness(run({ T1 }), { T1: null }).T1, {
      state: "unknown",
      changed: [],
      unread: true,
    });
    // VERIFIED without any record.
    assert.deepEqual(states(run({ T1: task({ status: "VERIFIED" }) }), {}), { T1: "unknown" });
  });
  it("a newer record without a fingerprint leaves a changed file unknown, not stale", () => {
    const r = run({ T1: done([A], 1, { [A]: "1" }), T2: done(["src/**"], 2, null) });
    assert.deepEqual(states(r, { [A]: "2" }), { T1: "unknown", T2: "unknown" });
    assert.equal(states(r, { [A]: "1" }).T1, "current");
  });
  it("a task without files_owned is judged by the files in its record", () => {
    const r = run({ T1: done([], 1, { [A]: "1" }) });
    assert.deepEqual(states(r, { [A]: "1", [B]: "9" }), { T1: "current" });
    assert.deepEqual(states(r, { [A]: "2" }), { T1: `stale: ${A}` });
    // It doesn't answer for other files of other tasks.
    const two = run({ T1: done([B], 1, { [B]: "1" }), T2: done([], 2, { [A]: "1" }) });
    assert.equal(states(two, { [A]: "1", [B]: "2" }).T1, `stale: ${B}`);
  });
  it("an accepted task without code is current", () => {
    const verified: Verified = { ...record(1, undefined), state: "accepted", reason: "read it" };
    assert.deepEqual(states(run({ T1: task({ status: "VERIFIED", verified }) }), {}), { T1: "current" });
  });
  it("file names that are also words of the language are just names", () => {
    const r = run({ T1: done([A], 1, { [A]: "1" }), T2: done([], 2, { [B]: "1" }) });
    assert.equal(freshness(r, { T1: { [A]: "1", constructor: "1" } }).T1!.state, "stale");
  });
  it("says nothing about open tasks", () => {
    assert.deepEqual(
      states(run({ T1: task(), T2: started({ status: "IMPLEMENTED_NOT_VERIFIED" }) }), {}),
      {},
    );
  });
});

describe("why a task waits", () => {
  const why = (r: RunState, files: Files = {}) => waiting(r, freshness(r, now(r, files)));
  const T1 = done([A], 1, { [A]: "1" });

  it("names a dependency that is missing or not VERIFIED", () => {
    const r = run({
      T1: started({ status: "IN_PROGRESS" }),
      T2: task({ depends_on: ["T9", "T1"] }),
      T3: task(),
    });
    assert.deepEqual(why(r), { T2: ["T1 is IN_PROGRESS", "T9 is missing"] });
  });
  it("names the changed files of a stale one, also when it is indirect", () => {
    const r = run({
      T1,
      T2: done([B], 1, { [B]: "1" }, { depends_on: ["T1"] }),
      T3: task({ depends_on: ["T2"] }),
    });
    const files = { [A]: "2", [B]: "1" };
    const fresh = freshness(r, { T1: files, T2: { [B]: "1" } });
    assert.deepEqual(waiting(r, fresh), { T3: [`T1 is stale (${A})`] });
    // In an older run that is only a warning, so it doesn't keep a task waiting.
    assert.deepEqual(waiting({ ...r, gates: undefined }, fresh), {});
  });
  it("names an indirect one that isn't VERIFIED, unless something nearer waits for it", () => {
    const T2 = done([B], 1, { [B]: "1" }, { depends_on: ["T1"] });
    const r = run({ T1: started({ status: "FAILED" }), T2, T3: task({ depends_on: ["T2"] }) });
    assert.deepEqual(why(r, { [B]: "1" }), { T3: ["T1 is FAILED"] });
    assert.deepEqual(why({ ...r, gates: undefined }, { [B]: "1" }), {}, "an older run only warns");
    const far = run({ T1: task(), T2: task({ depends_on: ["T1"] }), T3: task({ depends_on: ["T2"] }) });
    assert.deepEqual(why(far), { T2: ["T1 is NOT_STARTED"], T3: ["T2 is NOT_STARTED"] });
  });
  it("on a retry, also leaves out what other unfinished tasks on the same stale one changed", () => {
    const T1 = done([A, B], 1, { [A]: "1", [B]: "1" });
    const files = { [A]: "2", [B]: "2" };
    const on = { depends_on: ["T1"] };
    const T2 = started({ ...on, status: "FAILED", files_owned: [A] });
    const other = (t: Some) => run({ T1, T2, T4: started({ files_owned: [B], ...on, ...t }) });
    const blocked = { T2: [`T1 is stale (${B})`] };
    for (const status of ["IN_PROGRESS", "IMPLEMENTED_NOT_VERIFIED", "FAILED"] as const)
      assert.deepEqual(why(other({ status }), files), {}, status);
    assert.deepEqual(why(other({ status: "DEFERRED" }), files), blocked);
    assert.deepEqual(why(other({ status: "IN_PROGRESS", depends_on: [] }), files), blocked);
    assert.deepEqual(why(other({ status: "NOT_STARTED", dispatch: null }), files).T2, blocked.T2);
    const first = { ...other({ status: "IN_PROGRESS" }) };
    first.tasks.T2 = task({ ...on, files_owned: [A] });
    assert.deepEqual(why(first, files), { T2: [`T1 is stale (${A}, ${B})`] }, "not on a first attempt");
  });
  it("leaves out what a task without files_owned changed since it first began", () => {
    const r = run({ T1, T2: started({ status: "FAILED", depends_on: ["T1"] }) });
    const fresh = freshness(r, now(r, { [A]: "2" }));
    assert.deepEqual(waiting(r, fresh), { T2: [`T1 is stale (${A})`] });
    assert.deepEqual(waiting(r, fresh, { T2: [A] }), {});
    assert.deepEqual(waiting(r, fresh, { T2: [B] }), { T2: [`T1 is stale (${A})`] });
  });
  it("leaves out a task's own files, but only once it was started before", () => {
    const mine = { files_owned: ["src/**"], depends_on: ["T1"] };
    const files = { [A]: "2" };
    assert.deepEqual(why(run({ T1, T2: task(mine) }), files), { T2: [`T1 is stale (${A})`] });
    const again = run({
      T1,
      T2: started({ ...mine, status: "FAILED" }),
      T3: task({ depends_on: ["T1"], files_owned: [B] }),
    });
    assert.deepEqual(why(again, files), { T3: [`T1 is stale (${A})`] });
  });
  it("one whose files couldn't be read keeps it waiting", () => {
    const r = run({ T1, T2: task({ depends_on: ["T1"] }) });
    const fresh = freshness(r, { T1: null });
    assert.deepEqual(waiting(r, fresh), { T2: ["the files of T1 couldn't be read, try again"] });
    assert.deepEqual(waiting({ ...r, gates: undefined }, fresh), {});
  });
  it("on a retry, another unfinished task without files_owned counts with what it changed", () => {
    const T1 = done([A, B], 1, { [A]: "1", [B]: "1" });
    const T2 = started({ status: "FAILED", files_owned: [A], depends_on: ["T1"] });
    const r = run({ T1, T2, T4: started({ status: "IN_PROGRESS", depends_on: ["T1"] }) });
    const fresh = freshness(r, now(r, { [A]: "2", [B]: "2" }));
    assert.deepEqual(waiting(r, fresh, { T4: [B] }), {});
    assert.deepEqual(waiting(r, fresh, { T4: [C] }), { T2: [`T1 is stale (${B})`] });
    assert.deepEqual(waiting(r, fresh), { T2: [`T1 is stale (${B})`] });
  });
  it("an unknown dependency doesn't keep it waiting", () => {
    assert.deepEqual(why(run({ T1: done([A], 1, null), T2: task({ depends_on: ["T1"] }) })), {});
  });
  it("names an open decision, used up attempts and a cycle", () => {
    const got = why(
      run({
        T1: started({ status: "BLOCKED" }),
        T2: started({ status: "FAILED", attempt: 3 }),
        T3: started({ status: "IMPLEMENTED_NOT_VERIFIED", scopeViolations: [B] }),
        T4: started({ status: "FAILED", depends_on: ["T5"] }),
        T5: done([A], 1, { [A]: "1" }, { depends_on: ["T4"] }),
      }),
      { [A]: "1" },
    );
    assert.match(got.T1!.join(), /BLOCKED.*decision is open/);
    assert.match(got.T2!.join(), /3 of 3 attempts/);
    assert.match(got.T3!.join(), /decision is open.*src\/b\.ts/);
    assert.match(got.T4!.join(), /cycle.*T4 → T5 → T4/);
    assert.deepEqual(Object.keys(got), ["T1", "T2", "T3", "T4"]);
  });
  it("comes in the order of the ids, however the tasks were added", () => {
    const open = task({ depends_on: ["T1"] });
    const wait = started({ status: "IN_PROGRESS" });
    const a = why(run({ T10: open, T2: open, T1: wait }));
    const b = why(run({ T1: wait, T2: open, T10: open }));
    assert.equal(JSON.stringify(a), JSON.stringify(b));
    assert.deepEqual(Object.keys(a), ["T2", "T10"]);
  });
  it("what waits isn't ready", () => {
    const r = run({ T1, T2: task({ depends_on: ["T1"] }), T3: task() });
    assert.deepEqual(readyTasks(r, why(r, { [A]: "2" })), ["T3"]);
    assert.deepEqual(readyTasks(r, why(r, { [A]: "1" })), ["T2", "T3"]);
  });
});

describe("the files of all tasks, with one look", () => {
  const repo = () => {
    const dir = mkdtempSync(join(tmpdir(), "cn-cur-"));
    execFileSync("git", ["init", "-q"], { cwd: dir });
    const put = (p: string, text: string) => {
      mkdirSync(join(dir, p, ".."), { recursive: true });
      writeFileSync(join(dir, p), text);
    };
    put(A, "a\n");
    put("src/[id].ts", "id\n");
    return { dir, put };
  };
  it("gives what the record of a task was made of", () => {
    const { dir, put } = repo();
    const look = (tasks: Record<string, RunTask>) => currentFiles(dir, run(tasks)).now;
    const first = look({ T1: done(["src"], 1, {}) }).T1!;
    assert.deepEqual(Object.keys(first), ["src/[id].ts", A]);
    const tasks = { T1: done(["src"], 1, first), T2: done([], 1, first), T3: done([], 1, {}) };
    const is = () => {
      const f = freshness(run(tasks), look(tasks));
      return [f.T1!.state, f.T2!.state, f.T3!.state];
    };
    assert.deepEqual(is(), ["current", "current", "current"]);
    put(B, "new\n");
    assert.deepEqual(is(), ["stale", "current", "current"]);
    rmSync(join(dir, "src/[id].ts"));
    assert.deepEqual(is(), ["stale", "stale", "current"]);
  });
  it("sees files that git ignores where a task names them, and a later owner of the folder doesn't speak for those", () => {
    const { dir, put } = repo();
    put(".gitignore", "*.log\n");
    put("src/x.log", "1\n");
    const state = (tasks: Record<string, RunTask>) => {
      const { now, unlisted } = currentFiles(dir, run(tasks));
      return Object.values(freshness(run(tasks), now, unlisted)).map((f) => f.state);
    };
    const print = (id: "own" | "folder") =>
      recordable(dir, { owned: id === "own" ? ["src/x.log"] : ["src"] }).files!;
    const T1 = done(["src/x.log"], 1, print("own"));
    const T2 = done(["src"], 2, print("folder"));
    const T3 = done([], 1, print("own"));
    assert.deepEqual(Object.keys(T1.verified!.files!), ["src/x.log"]);
    assert.deepEqual(state({ T1, T2, T3 }), ["current", "current", "current"]);
    put("src/x.log", "2\n");
    assert.deepEqual(state({ T1, T2, T3 }), ["stale", "current", "stale"]);
    rmSync(join(dir, "src/x.log"));
    assert.deepEqual(state({ T1, T3 }), ["stale", "stale"]);
  });
  it("a file of a folder that git ignores since is still compared", () => {
    const { dir, put } = repo();
    const T1 = done(["src"], 1, recordable(dir, { owned: ["src"] }).files);
    put(".gitignore", "src/a.ts\n");
    const T2 = done([".gitignore"], 2, recordable(dir, { owned: [".gitignore"] }).files);
    const state = () => {
      const { now, unlisted } = currentFiles(dir, run({ T1, T2 }));
      return freshness(run({ T1, T2 }), now, unlisted).T1;
    };
    assert.deepEqual(state(), { state: "current", changed: [] });
    put(A, "other\n");
    assert.deepEqual(state(), { state: "stale", changed: [A] });
    rmSync(join(dir, A));
    assert.deepEqual(state(), { state: "stale", changed: [A] });
  });
  it("a folder with nothing but ignored files is unknown, an empty one isn't", () => {
    const { dir, put } = repo();
    put(".gitignore", "dist/\n");
    const state = (files: Files | null) => {
      const r = run({ T1: done(["dist/**"], 1, files) });
      const { now, unlisted } = currentFiles(dir, r);
      assert.notEqual(now.T1, null, "that would mean that git failed");
      return freshness(r, now, unlisted).T1!.state;
    };
    const empty = recordable(dir, { owned: ["dist/**"] });
    assert.deepEqual(empty, { files: {} });
    assert.equal(state({}), "current");
    put("dist/app.js", "1\n");
    assert.deepEqual(recordable(dir, { owned: ["dist/**"] }), { files: null, why: "only ignored" });
    assert.equal(state({}), "unknown");
    assert.equal(state({ "dist/old.js": "1" }), "stale", "what it had is gone");
  });
  it("looks only where there is something to compare, and knows nothing without git", () => {
    const none = mkdtempSync(join(tmpdir(), "cn-nogit-"));
    assert.deepEqual(currentFiles(none, run({ T1: task(), T2: done([A], 1, null) })).now, {});
    assert.deepEqual(currentFiles(none, run({ T1: done([A], 1, { [A]: "1" }) })).now, { T1: null });
  });
});
