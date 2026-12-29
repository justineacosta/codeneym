// A task starts only on dependencies whose files are still what VERIFIED was given for, and the CLI says why one waits.

import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, it } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { openFixture } from "./fixtures.ts";
import { RUN, refused, W, withRun } from "./session.ts";

const CLI = resolve("plugins/codeneym/dist/cli.mjs");
const A = "src/a.ts";
const B = "src/b.ts";
const C = "src/c.ts";

type Run = ReturnType<typeof withRun>;
const show = (s: Run) => s.done(s.cli("run", "show", ...W)).out;
const graph = (s: Run) => s.done(s.cli("task", "graph", ...W)).out;
const showJson = (s: Run) => JSON.parse(s.done(s.cli("run", "show", ...W, "--json")).out);
const graphJson = (s: Run) => JSON.parse(s.done(s.cli("task", "graph", ...W, "--json")).out);
/** Change run.json as an older version or another program would have left it. */
const patch = (s: Run, change: (r: ReturnType<Run["run"]>) => void) => {
  const r = s.run();
  change(r);
  s.put(`${RUN}/run.json`, JSON.stringify(r));
};
/** T1 is VERIFIED with src/a.ts. */
const first = () => {
  const s = withRun();
  s.finish("T1", A, "1\n");
  return s;
};

describe("dispatch on a dependency that changed since", () => {
  it("is refused with the files' names and writes nothing, until the change is undone", () => {
    const s = first();
    s.make("T2", B, "--depends", "T1");
    s.put(A, "typed\n");
    const before = s.get(`${RUN}/run.json`);
    const contract = s.get(`${RUN}/task-T2.md`);
    const r = s.dispatch("T2");
    refused(r, /^CN_TASK_STALE.*T1.*src\/a\.ts.*task set-status --id T1 --status VERIFIED/);
    assert.equal(r.err.trim().split("\n").length, 1);
    assert.equal(s.get(`${RUN}/run.json`), before);
    assert.equal(s.get(`${RUN}/task-T2.md`), contract);
    s.put(A, "1\n");
    assert.doesNotMatch(s.done(s.dispatch("T2")).out, /WARNING/);
  });
  it("or until it is VERIFIED again, which the output of set-status says", () => {
    const s = first();
    s.finish("T2", B, "1\n");
    s.make("T3", C, "--depends", "T1,T2");
    s.make("T4", "src/d.ts", "--depends", "T2");
    s.edit(A, "2\n");
    s.ran("pnpm test");
    s.ran("pnpm test");
    const other = s.done(s.verified("T2", "--json"));
    assert.deepEqual(JSON.parse(other.out).ready, ["T4"]);
    assert.match(s.done(s.verified("T2")).out, /Now ready: T4\./);
    refused(s.dispatch("T3"), /^CN_TASK_STALE/);
    s.approve("T1");
    assert.match(s.done(s.verified("T1")).out, /Now ready: T3, T4\./);
    s.done(s.dispatch("T3"));
  });
  it("is refused for an indirect dependency too", () => {
    const s = first();
    s.finish("T2", B, "1\n", "--depends", "T1");
    s.make("T3", C, "--depends", "T2");
    s.put(A, "typed\n");
    refused(s.dispatch("T3"), /^CN_TASK_STALE.*T1.*src\/a\.ts/);
    assert.match(show(s), /^ {2}T3: T1 is stale \(src\/a\.ts\)$/m);
  });
  it("a first start is refused even if the file is its own; a retry isn't blocked by its own files", () => {
    const s = first();
    s.make("T2", "src/**", "--depends", "T1");
    s.make("T3", "lib/x.ts", "--depends", "T1");
    s.put(A, "typed\n");
    refused(s.dispatch("T2"), /^CN_TASK_STALE.*src\/a\.ts/);
    s.put(A, "1\n");
    s.done(s.dispatch("T2"));
    s.edit(A, "half done\n");
    s.done(s.task("set-status", "T2", "--status", "FAILED", "--reason", "red"));
    // T3 has nothing to do with it and waits.
    assert.deepEqual(showJson(s).ready, ["T2"]);
    refused(s.dispatch("T3"), /^CN_TASK_STALE/);
    s.done(s.dispatch("T2"));
  });
  it("a file of the project outside the retried task still blocks it", () => {
    const s = first();
    s.make("T2", B, "--depends", "T1");
    s.done(s.dispatch("T2"));
    s.done(s.task("set-status", "T2", "--status", "FAILED", "--reason", "red"));
    s.put(A, "typed\n");
    refused(s.dispatch("T2"), /^CN_TASK_STALE/);
  });
  it("a commit isn't a change, and neither is the work of a later VERIFIED task", () => {
    const s = first();
    s.git("add", ".");
    s.git("commit", "-q", "-m", "T1");
    s.finish("T2", A, "2\n");
    s.make("T3", C, "--depends", "T1");
    assert.doesNotMatch(show(s), /stale|Waiting/);
    s.done(s.dispatch("T3"));
  });
  it("a new file in its folder counts; a task without files_owned answers only for what it changed", () => {
    const s = withRun({ level: "2" });
    s.make("T1", "src/**");
    s.work("T1", A, "1\n");
    s.make("T2", "", "--owner", "main");
    s.ran("pnpm test");
    s.ran("pnpm test");
    s.done(s.verified("T1"));
    s.work("T2", "lib/x.ts", "1\n");
    s.ran("pnpm test");
    s.ran("pnpm test");
    s.done(s.verified("T2"));
    s.put("lib/other.ts", "x\n");
    assert.doesNotMatch(show(s), /stale/);
    s.put("src/new.ts", "x\n");
    s.put("lib/x.ts", "x\n");
    assert.match(
      show(s),
      /T1 {2}\[VERIFIED \(stale: src\/new\.ts\)\][\s\S]*T2 {2}\[VERIFIED \(stale: lib\/x\.ts\)\]/,
    );
  });
});

describe("an indirect dependency that isn't VERIFIED", () => {
  const chain = () => {
    const s = first();
    s.finish("T2", B, "1\n", "--depends", "T1");
    s.make("T3", C, "--depends", "T2");
    s.done(s.task("set-status", "T1", "--status", "FAILED", "--reason", "broke"));
    return s;
  };
  it("is refused and named, with a way out that works", () => {
    const s = chain();
    refused(s.dispatch("T3"), /^CN_TASK_DEPENDENCIES.*T3 waits for T1 \(FAILED\).*T2.*depends_on/);
    const j = showJson(s);
    assert.deepEqual(j.waiting.T3, ["T1 is FAILED"]);
    assert.deepEqual(j.ready, ["T1"]);
    // Either get it VERIFIED, or don't build on it.
    s.put(`${RUN}/task-T3.md`, s.get(`${RUN}/task-T3.md`).replace("depends_on: [T2]", "depends_on: []"));
    s.done(s.dispatch("T3"));
  });
  it("only warns in an older run", () => {
    const s = chain();
    patch(s, (r) => {
      delete r.gates;
    });
    assert.deepEqual(showJson(s).ready, ["T1", "T3"]);
    assert.match(s.done(s.dispatch("T3")).out, /^WARNING: .*T1 \(FAILED\)/m);
  });
});

describe("starting again after parallel work", () => {
  /** T2 changed src/a.ts and T4 src/b.ts of T1, each in a worktree, and both are in the main tree. */
  const parallel = () => {
    const s = withRun({ level: "2" });
    s.make("T1", `${A},${B}`);
    s.work("T1", A, "1\n");
    s.ran("pnpm test");
    s.ran("pnpm test");
    s.done(s.verified("T1"));
    s.git("add", ".");
    s.git("commit", "-q", "-m", "T1");
    const answers = ["--blocking", "none", "--streams", "2", "--shared", "none", "--worth", "yes"];
    s.done(s.cli("run", "throughput", ...W, ...answers));
    const tasks = [["T2", A] as const, ["T4", B] as const];
    for (const [id, file] of tasks) s.make(id, file, "--depends", "T1", "--isolation", "worktree");
    for (const [id] of tasks) s.done(s.dispatch(id));
    for (const [id, file] of tasks) {
      const wt = s.worktree();
      s.edit(file, `${id}\n`, wt);
      s.report(id, file, wt);
      s.done(s.task("collect", id, "--from", wt));
    }
    for (const [id] of tasks) s.done(s.task("integrate", id));
    s.make("T5", C, "--depends", "T1", "--isolation", "worktree");
    return s;
  };
  const fail = (s: Run, id: string) =>
    s.done(s.task("set-status", id, "--status", "FAILED", "--reason", "red"));
  it("isn't blocked by the files of the others, which a warning names", () => {
    const s = parallel();
    fail(s, "T2");
    assert.deepEqual(showJson(s).ready, ["T2"]);
    // T5 starts for the first time, so it has to wait, and is told for whom.
    refused(s.dispatch("T5"), /^CN_TASK_STALE.*T1 \(src\/a\.ts, src\/b\.ts\).*T2, T4/);
    const out = s.done(s.dispatch("T2")).out;
    assert.match(out, /^WARNING: .*src\/b\.ts.*T4/m);
    assert.doesNotMatch(out, /src\/a\.ts/);
  });
  it("a first start works once the others are VERIFIED, as its refusal says", () => {
    const s = parallel();
    refused(s.dispatch("T5"), /^CN_TASK_STALE.*get T2, T4 VERIFIED/);
    s.ran("pnpm test");
    s.ran("pnpm test");
    s.done(s.verified("T2"));
    refused(s.dispatch("T5"), /^CN_TASK_STALE.*T1 \(src\/b\.ts\).*get T4 VERIFIED/);
    s.done(s.verified("T4"));
    assert.doesNotMatch(s.done(s.dispatch("T5")).out, /WARNING/);
  });
  it("also when both need a repair", () => {
    const s = parallel();
    fail(s, "T2");
    fail(s, "T4");
    assert.deepEqual(showJson(s).ready, ["T2", "T4"]);
    s.done(s.dispatch("T2"));
    assert.match(s.done(s.dispatch("T4")).out, /^WARNING: .*src\/a\.ts.*T2/m);
  });
  it("a task without a list of files counts with what it changed", () => {
    const s = withRun({ level: "2" });
    s.make("T1", `${A},${B}`);
    s.work("T1", A, "1\n");
    s.ran("pnpm test");
    s.ran("pnpm test");
    s.done(s.verified("T1"));
    s.make("T2", A, "--depends", "T1");
    s.make("T4", "", "--owner", "main", "--depends", "T1");
    s.make("T5", C, "--depends", "T1");
    s.done(s.dispatch("T2"));
    fail(s, "T2");
    s.done(s.dispatch("T4"));
    s.edit(B, "T4\n");
    fail(s, "T4");
    assert.deepEqual(showJson(s).ready, ["T2", "T4"]);
    refused(s.dispatch("T5"), /^CN_TASK_STALE.*T1 \(src\/b\.ts\).*get T4 VERIFIED/);
    assert.match(s.done(s.dispatch("T2")).out, /^WARNING: src\/b\.ts.*T4/m);
    // What T4 didn't change isn't excused by it.
    fail(s, "T2");
    s.done(s.task("set-status", "T4", "--status", "DEFERRED", "--reason", "not needed"));
    refused(s.dispatch("T2"), /^CN_TASK_STALE.*T1 \(src\/b\.ts\)/);
  });
  it("a file that nobody owns still blocks it", () => {
    const s = parallel();
    fail(s, "T2");
    s.done(s.task("set-status", "T4", "--status", "FAILED", "--reason", "red"));
    s.done(s.task("set-status", "T4", "--status", "DEFERRED", "--reason", "not needed"));
    refused(s.dispatch("T2"), /^CN_TASK_STALE.*T1 \(src\/b\.ts\)/);
  });
});

describe("a task without files_owned that needs several attempts", () => {
  const twice = (id: string, s: Run, ...more: string[]) => {
    s.make(id, "", "--owner", "main", ...more);
    s.done(s.dispatch(id));
    s.edit(A, "attempt 1\n");
    s.done(s.task("set-status", id, "--status", "FAILED", "--reason", "red"));
  };
  it("answers for what all of them changed", () => {
    const s = withRun({ level: "2" });
    twice("T1", s);
    s.work("T1", B, "attempt 2\n");
    s.ran("pnpm test");
    s.ran("pnpm test");
    s.done(s.verified("T1"));
    assert.deepEqual(Object.keys(s.run().tasks.T1.verified.files), [A, B]);
    assert.doesNotMatch(show(s), /stale/);
    s.put(A, "typed\n");
    assert.match(show(s), /T1 {2}\[VERIFIED \(stale: src\/a\.ts\)\]/);
  });
  it("isn't blocked by its own edits, collected or not, also on the third", () => {
    const s = first();
    twice("T2", s, "--depends", "T1");
    s.make("T3", C, "--depends", "T1");
    for (let i = 2; i <= 3; i++) {
      assert.deepEqual(showJson(s).ready, ["T2"]);
      refused(s.dispatch("T3"), /^CN_TASK_STALE/);
      s.done(s.dispatch("T2"));
      s.done(s.task("set-status", "T2", "--status", "FAILED", "--reason", "red"));
    }
  });
  it("keeps the first state only while it has no list of files", () => {
    const s = withRun({ level: "2" });
    twice("T1", s);
    const began = s.run().tasks.T1.began;
    assert.deepEqual(began, s.run().tasks.T1.dispatch.tree);
    s.done(s.dispatch("T1"));
    assert.deepEqual(s.run().tasks.T1.began, began);
    s.done(s.task("set-status", "T1", "--status", "FAILED", "--reason", "red"));
    s.put(`${RUN}/task-T1.md`, s.get(`${RUN}/task-T1.md`).replace("files_owned: []", `files_owned: [${A}]`));
    s.done(s.dispatch("T1"));
    assert.equal("began" in s.run().tasks.T1, false);
  });
});

describe("files that git ignores", () => {
  const withDist = () => {
    const s = withRun({ level: "2" });
    s.put(".gitignore", ".codeneym/run/\ndist/\n");
    s.git("add", ".");
    s.git("commit", "-q", "-m", "ignore");
    return s;
  };
  const tested = (s: Run) => {
    s.ran("pnpm test");
    s.ran("pnpm test");
  };
  it("a file a task names can be VERIFIED, with a note, and a change of it is seen", () => {
    const s = withDist();
    s.make("T1", `${A},dist/app.js`);
    s.put("dist/app.js", "1\n");
    s.work("T1", A, "1\n");
    tested(s);
    assert.match(s.done(s.verified("T1")).out, /couldn't be compared/);
    const v = s.run().tasks.T1.verified;
    assert.deepEqual(Object.keys(v.files), ["dist/app.js", A]);
    assert.equal(v.compared, false);
    assert.doesNotMatch(show(s), /stale|unknown/);
    s.put("dist/app.js", "2\n");
    assert.match(show(s), /T1 {2}\[VERIFIED \(stale: dist\/app\.js\)\]/);
  });
  it("a review can't cover ignored files alone, and the refusal says what to do", () => {
    const s = withRun();
    s.put(".gitignore", ".codeneym/run/\ndist/\n");
    s.git("add", ".");
    s.git("commit", "-q", "-m", "ignore");
    s.make("T1", "dist/app.js");
    s.work("T1", "dist/app.js", "1\n");
    tested(s);
    s.put(B, "so that there is a diff\n");
    tested(s);
    s.approve("T1");
    const r = s.verified("T1");
    refused(
      r,
      /^CN_TASK_REVIEW_REQUIRED.*git ignores dist\/app\.js.*only the user decides.*FAILED.*files_owned/i,
    );
    // Ignored files are often settings or credentials: nothing to copy that would commit them.
    assert.doesNotMatch(r.err, /git add|--base/);
    s.done(s.task("set-status", "T1", "--status", "FAILED", "--reason", "ignored file"));
    const contract = s.get(`${RUN}/task-T1.md`);
    s.put(`${RUN}/task-T1.md`, contract.replace("files_owned: [dist/app.js]", `files_owned: [${B}]`));
    s.done(s.dispatch("T1"));
  });
  it("beside a committed file, the review's base is named first", () => {
    const s = withRun();
    const base = s.run().base;
    s.put(".gitignore", ".codeneym/run/\nconfig/local.json\n");
    s.put("config/local.json", "{}\n");
    s.make("T1", `${A},config/local.json`);
    s.work("T1", A, "1\n");
    s.git("add", ".");
    s.git("commit", "-q", "-m", "T1");
    s.put(B, "so that there is a diff\n");
    tested(s);
    s.approve("T1", "codeneym:reviewer", "HEAD");
    const r = s.verified("T1");
    refused(
      r,
      new RegExp(`^CN_TASK_REVIEW_REQUIRED.*src/a\\.ts.*--base ${base}.*git ignores config/local\\.json`),
    );
    assert.doesNotMatch(r.err, /git add/);
    s.approve("T1", "codeneym:reviewer", base);
    s.done(s.verified("T1"));
  });
  it("one that another task made git ignore later is still what it was", () => {
    const s = withRun({ level: "2" });
    s.put("src/gen.js", "generated\n");
    s.make("T1", "src/**");
    s.work("T1", A, "1\n");
    tested(s);
    s.done(s.verified("T1"));
    assert.ok("src/gen.js" in s.run().tasks.T1.verified.files);
    s.make("T2", "", "--owner", "main");
    s.work("T2", ".gitignore", ".codeneym/run/\nsrc/gen.js\n");
    tested(s);
    s.done(s.verified("T2"));
    assert.doesNotMatch(show(s), /stale|unknown/);
    s.put("src/gen.js", "changed\n");
    assert.match(show(s), /T1 {2}\[VERIFIED \(stale: src\/gen\.js\)\]/);
  });
  it("a folder with nothing else in it is unknown", () => {
    const s = withDist();
    s.make("T1", "dist/**");
    s.done(s.dispatch("T1"));
    s.put("dist/app.js", "1\n");
    s.edit(A, "1\n");
    s.put(A, "export const a = 1;\n");
    s.report("T1", "");
    s.done(s.task("collect", "T1"));
    tested(s);
    assert.match(s.done(s.verified("T1")).out, /couldn't be compared/);
    assert.equal(s.run().tasks.T1.verified.compared, false);
    assert.match(show(s), /T1 {2}\[VERIFIED\].*unknown/);
  });
  it("one that the task itself made git ignore is compared like the others", () => {
    const s = withRun({ level: "2" });
    s.put("NOTES.md", "mine\n");
    s.put("notes.txt", "mine\n");
    s.make("T1", "", "--owner", "main");
    s.work("T1", ".gitignore", ".codeneym/run/\nNOTES.md\nnotes.txt\n");
    tested(s);
    s.done(s.verified("T1"));
    assert.deepEqual(Object.keys(s.run().tasks.T1.verified.files), [".gitignore", "NOTES.md", "notes.txt"]);
    assert.doesNotMatch(show(s), /stale|unknown/);
    s.put("notes.txt", "changed\n");
    assert.match(show(s), /stale: notes\.txt\)/);
  });
});

describe("dispatch when it can't be known", () => {
  it("is refused while git can't read the files, and works once it can", () => {
    const s = first();
    s.make("T2", B, "--depends", "T1");
    const index = join(s.dir, ".git", "index");
    const good = readFileSync(index);
    writeFileSync(index, "broken");
    refused(s.dispatch("T2"), /^CN_GIT_FAILED.*T1.*try again/, 1);
    assert.equal(s.run().tasks.T2.status, "NOT_STARTED");
    for (const out of [show(s), graph(s)]) {
      assert.match(out, /T1 {2}\[VERIFIED\].*unknown/);
      assert.match(out, /^ {2}T2: the files of T1 couldn't be read/m);
      assert.match(out, /^Ready(?: to dispatch)?: none$/m);
    }
    patch(s, (r) => {
      delete r.gates;
    });
    assert.deepEqual(showJson(s).ready, ["T2"], "an older run only warns");
    patch(s, (r) => {
      r.gates = 1;
    });
    writeFileSync(index, good);
    assert.deepEqual(showJson(s).ready, ["T2"]);
    s.done(s.dispatch("T2"));
  });
  it("passes with a warning on a dependency without a fingerprint", () => {
    const s = first();
    s.make("T2", B, "--depends", "T1");
    patch(s, (r) => {
      r.tasks.T1.verified.files = null;
    });
    assert.match(show(s), /T1 {2}\[VERIFIED\].*unknown/);
    assert.deepEqual(showJson(s).ready, ["T2"]);
    assert.match(s.done(s.dispatch("T2")).out, /^WARNING: .*T1\b/m);
  });
  it("passes without one on an accepted task, which has no files", () => {
    const s = withRun();
    s.make("T1", "", "--owner", "codeneym:researcher");
    s.done(s.dispatch("T1"));
    s.report("T1", "");
    s.done(s.task("collect", "T1"));
    s.done(s.verified("T1", "--reason", "compared with the sources"));
    s.make("T2", B, "--depends", "T1");
    assert.doesNotMatch(s.done(s.dispatch("T2")).out, /WARNING/);
    assert.doesNotMatch(show(s), /unknown/);
  });
});

describe("an older run", () => {
  it("only warns about a stale dependency, but shows it", () => {
    const s = first();
    s.make("T2", B, "--depends", "T1");
    patch(s, (r) => {
      delete r.gates;
    });
    s.put(A, "typed\n");
    const out = show(s);
    assert.match(out, /T1 {2}\[VERIFIED \(stale: src\/a\.ts\)\]/);
    assert.match(out, /Ready to dispatch: T2$/m);
    assert.match(s.done(s.dispatch("T2")).out, /^WARNING: .*T1.*src\/a\.ts/m);
  });
  it("made by 0.4.0-rc.3 says that it doesn't know", () => {
    const dir = openFixture("in-progress");
    const r = spawnSync(process.execPath, [CLI, "run", "show", ...W], { cwd: dir, encoding: "utf8" });
    assert.match(r.stdout, /T1 {2}\[VERIFIED\].*unknown/);
  });
});

describe("what `run show` and `task graph` say", () => {
  it("mark what is stale and list what waits, the same on every call", () => {
    const s = first();
    s.make("T2", B, "--depends", "T1");
    s.make("T3", C, "--depends", "T2");
    s.make("T4", "src/d.ts");
    s.put(A, "typed\n");
    for (const say of [show, graph]) {
      const out = say(s);
      assert.match(out, /T1 {2}\[VERIFIED \(stale: src\/a\.ts\)\]/);
      assert.match(
        out,
        /^Waiting:\n {2}T2: T1 is stale \(src\/a\.ts\)\n {2}T3: T2 is NOT_STARTED, T1 is stale \(src\/a\.ts\)$/m,
      );
      assert.match(out, /^Ready(?: to dispatch)?: T4$/m);
      assert.equal(say(s), out);
    }
    const want = {
      T2: ["T1 is stale (src/a.ts)"],
      T3: ["T2 is NOT_STARTED", "T1 is stale (src/a.ts)"],
    };
    for (const j of [showJson(s), graphJson(s)]) {
      assert.deepEqual(j.waiting, want);
      assert.deepEqual(j.ready, ["T4"]);
      assert.deepEqual(j.freshness, { T1: { state: "stale", changed: [A] } });
    }
  });
  it("name missing dependencies, open decisions and used up attempts", () => {
    const s = withRun({ level: "2" });
    for (const id of ["T1", "T2", "T3", "T4"]) s.make(id, `src/${id}.ts`);
    s.put(`${RUN}/task-T1.md`, s.get(`${RUN}/task-T1.md`).replace("depends_on: []", "depends_on: [T9]"));
    s.done(s.dispatch("T2"));
    s.done(s.task("set-status", "T2", "--status", "BLOCKED", "--reason", "which key?"));
    for (let i = 0; i < 3; i++) {
      s.done(s.dispatch("T3"));
      s.done(s.task("set-status", "T3", "--status", "FAILED", "--reason", "red"));
    }
    s.work("T4", B, "outside\n");
    const out = show(s);
    assert.match(out, /^ {2}T1: T9 is missing$/m);
    assert.match(out, /^ {2}T2: .*decision is open/m);
    assert.match(out, /^ {2}T3: .*3 of 3 attempts/m);
    assert.match(out, /^ {2}T4: .*decision is open.*src\/b\.ts/m);
    assert.match(out, /Ready to dispatch: none/);
  });
  it("a contract that dispatch wouldn't take isn't ready", () => {
    const s = withRun();
    s.done(s.task("new", "T1", "--title", "T1", "--files", A));
    refused(s.dispatch("T1"), /^CN_TASK_INVALID/, 9);
    const j = showJson(s);
    assert.deepEqual(j.ready, []);
    assert.match(j.waiting.T1.join(), /contract.*task validate --id T1/);
  });
  it("ask git once for the list of files and once for their hashes", () => {
    const s = first();
    s.finish("T2", B, "1\n");
    s.make("T3", C, "--depends", "T1,T2");
    const calls = (...args: string[]) => {
      const log = join(mkdtempSync(join(tmpdir(), "cn-trace-")), "git.log");
      const r = spawnSync(process.execPath, [CLI, ...args], {
        cwd: s.dir,
        encoding: "utf8",
        env: { ...process.env, GIT_TRACE: log },
      });
      assert.equal(r.status, 0, r.stderr);
      const text = readFileSync(log, "utf8");
      const count = (re: RegExp) => text.split("\n").filter((l) => /built-in:/.test(l) && re.test(l)).length;
      return [count(/ls-files.*--stage/), count(/hash-object/)];
    };
    assert.deepEqual(calls("run", "show", ...W), [1, 1]);
    assert.deepEqual(calls("task", "graph", ...W), [1, 1]);
  });
});

describe("a dependency that another command changes meanwhile", () => {
  it("is noticed under the lock", async () => {
    const s = first();
    s.make("T2", B, "--depends", "T1");
    // While this file is there, the command has to wait after its look at the files.
    const lock = join(s.dir, RUN, "run.json.lock");
    writeFileSync(lock, "");
    const c = spawn(process.execPath, [CLI, "task", "dispatch", ...W, "--id", "T2", ...s.at()], {
      cwd: s.dir,
    });
    let err = "";
    c.stderr.on("data", (d) => (err += d));
    const ended = new Promise<number | null>((done) => c.on("close", done));
    await sleep(2500);
    patch(s, (r) => {
      r.tasks.T1.verified.at = new Date().toISOString();
      r.tasks.T1.verified.files[A] = "0".repeat(40);
    });
    rmSync(lock);
    assert.equal(await ended, 8);
    assert.match(err, /^CN_TASK_TRANSITION.*T1.*try again/);
    assert.equal(s.run().tasks.T2.status, "NOT_STARTED");
  });
});
