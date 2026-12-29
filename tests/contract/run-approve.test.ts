// On the full track a task starts only with the user's approval on record, for the contract as it is now.

import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, it } from "node:test";
import { openFixture } from "./fixtures.ts";
import { RUN, refused, session, W, withRun } from "./session.ts";

const A = "src/a.ts";
const B = "src/b.ts";
const NOTE = "yes, go ahead";

type Run = ReturnType<typeof withRun>;
const full = () => withRun({ init: ["--track", "full"] });
const yes = (s: Run, ...more: string[]) => s.cli("run", "approve", ...W, "--note", NOTE, ...more);
const contract = (id: string) => `${RUN}/task-${id}.md`;
/** Change a contract by hand, as the lead may until the task starts. */
const rewrite = (s: Run, id: string, from: string | RegExp, to: string) => {
  const text = s.get(contract(id));
  assert.notEqual(text.replace(from, to), text);
  s.put(contract(id), text.replace(from, to));
};
const older = (s: Run) => {
  const { gates, peak, ...r } = s.run();
  assert.ok(gates && peak);
  s.put(`${RUN}/run.json`, JSON.stringify(r));
};
/** Start T1, let it change a file that isn't its own, and accept that. */
const acceptB = (s: Run, file = B) => {
  s.done(s.dispatch("T1"));
  s.edit(file, `export const x = ${Math.random()};\n`);
  s.report("T1", file);
  s.done(s.task("collect", "T1"));
  s.done(s.task("scope", "T1", "--decision", "accept", "--reason", "needed"));
};
const show = (s: Run) => JSON.parse(s.done(s.cli("run", "show", ...W, "--json")).out);
const fail = (s: Run, id: string) =>
  s.done(s.task("set-status", id, "--status", "FAILED", "--reason", "it broke"));
/** An autopilot contract with this scope; `arm` says whether it is switched on. */
const autopilot = (
  s: Run,
  scope: string[],
  arm = true,
  more: { deadline?: string; ceiling?: object } = {},
) => {
  s.put(
    "auto.json",
    JSON.stringify({
      goal: "Finish the work",
      predicate: { type: "tasks-verified" },
      scope,
      limits: { max_iterations: 5, max_consecutive_failures: 2, deadline: more.deadline ?? null },
      ceiling: { commits: "none", push: false, install: false, network: false, ...more.ceiling },
      stop_conditions: [],
    }),
  );
  s.done(s.cli("run", "autonomy", "set", ...W, "--file", "auto.json"));
  if (arm) s.done(s.cli("run", "autonomy", "arm", ...W));
};

describe("on the full track", () => {
  it("a task doesn't start without an approval, and `run show` says so", () => {
    const s = full();
    s.make("T1", A);
    const before = s.get(`${RUN}/run.json`);
    const r = s.dispatch("T1");
    refused(r, /^CN_TASK_UNAPPROVED.*T1.*hasn't approved.*user.*`run approve --work w --note "/);
    assert.equal(r.err.trim().split("\n").length, 1);
    assert.equal(s.get(`${RUN}/run.json`), before);
    const now = show(s);
    assert.deepEqual(now.ready, []);
    assert.match(now.waiting.T1.join(), /hasn't approved it.*run approve/);
    s.done(yes(s));
    assert.deepEqual(show(s).ready, ["T1"]);
    s.done(s.dispatch("T1"));
  });
  it("a read-only task and one without files need it too", () => {
    const s = full();
    s.make("T1", "", "--owner", "codeneym:reviewer");
    s.make("T2", "", "--owner", "main");
    for (const id of ["T1", "T2"]) refused(s.dispatch(id), /^CN_TASK_UNAPPROVED/);
    s.done(yes(s));
    s.done(s.dispatch("T1"));
  });
  it("a task that is added later needs a new one, the approved ones don't", () => {
    const s = full();
    s.make("T1", A);
    s.done(yes(s));
    s.make("T2", B);
    refused(s.dispatch("T2"), /^CN_TASK_UNAPPROVED.*T2.*hasn't approved/);
    assert.deepEqual(show(s).ready, ["T1"]);
    s.done(yes(s));
    assert.deepEqual(show(s).ready, ["T1", "T2"]);
  });
  for (const [what, from, to] of [
    ["title", "title: T1", "title: Something else"],
    ["owner", "owner: codeneym:implementer", "owner: main"],
    ["dependencies", "depends_on: []", "depends_on: [T2]"],
    ["list of files", `files_owned: [${A}]`, `files_owned: [${A}, ${B}]`],
    ["isolation", "isolation: none", "isolation: worktree"],
    ["permissions", "commits: false", "commits: true"],
    ["text", "Change it.", "Change it all."],
  ] as const)
    it(`a changed contract needs a new one, and the refusal names what changed: ${what}`, () => {
      const s = full();
      s.make("T1", A);
      s.make("T2", B);
      s.done(yes(s));
      rewrite(s, "T1", from, to);
      assert.match(show(s).waiting.T1.join(), new RegExp(`its ${what} changed since the user approved it`));
      if (what !== "dependencies")
        refused(
          s.dispatch("T1"),
          new RegExp(`^CN_TASK_UNAPPROVED.*T1: its ${what} changed since .*\`run approve`),
        );
      s.done(yes(s));
      if (what !== "dependencies") s.done(s.dispatch("T1"));
    });
  it("what isn't part of the plan may change", () => {
    const s = full();
    s.make("T1", `${A},${B}`);
    s.make("T2", "src/c.ts", "--depends", "T1");
    s.done(yes(s));
    rewrite(s, "T1", `[${A}, ${B}]`, `[${B}, "${A}"]`);
    rewrite(s, "T1", "level: 3", "level: 2");
    rewrite(s, "T1", "timeout_turns: 60", "timeout_turns: 90");
    s.put(contract("T1"), s.get(contract("T1")).replaceAll("\n", "\r\n"));
    s.done(s.dispatch("T1"));
  });
  it("of several approvals the newest one that names the task counts", () => {
    const s = full();
    s.make("T1", A);
    s.done(yes(s));
    const first = s.get(contract("T1"));
    rewrite(s, "T1", "Change it.", "Change it all.");
    s.done(yes(s));
    s.put(contract("T1"), first);
    refused(s.dispatch("T1"), /^CN_TASK_UNAPPROVED.*text changed/);
  });
  it("a retry, files accepted with `task scope`, and both together need no new one", () => {
    const s = full();
    // A title that the header has to quote, and that isn't written back as it was.
    s.make("T1", A);
    rewrite(s, "T1", "title: T1", 'title: Fix\tthe "login"');
    s.done(yes(s));
    s.done(s.dispatch("T1"));
    fail(s, "T1");
    s.done(s.dispatch("T1"));
    s.edit(A, "export const a = 2;\n");
    s.edit(B, "export const b = 2;\n");
    s.report("T1", `${A}, ${B}`);
    assert.match(s.done(s.task("collect", "T1")).out, /SCOPE VIOLATION/);
    s.done(s.task("scope", "T1", "--decision", "accept", "--reason", "needed"));
    assert.deepEqual(s.run().tasks.T1.accepted, [B]);
    fail(s, "T1");
    assert.deepEqual(show(s).ready, ["T1"]);
    s.done(s.dispatch("T1"));
    assert.deepEqual(s.run().tasks.T1.accepted, [B], "kept for the next attempt");
    assert.deepEqual(s.run().tasks.T1.files_owned, [A, B]);
  });
  it("a file accepted before the newest approval isn't exempt from it", () => {
    const s = full();
    s.make("T1", A);
    s.done(yes(s));
    acceptB(s);
    fail(s, "T1");
    const wide = s.get(contract("T1"));
    rewrite(s, "T1", `[${A}, ${B}]`, `[${A}]`);
    s.done(yes(s));
    assert.deepEqual(show(s).ready, ["T1"]);
    s.put(contract("T1"), wide);
    refused(s.dispatch("T1"), /^CN_TASK_UNAPPROVED.*list of files changed/);
    assert.equal(s.run().tasks.T1.accepted, undefined);
  });
  it("an approval after `task scope` covers the accepted file, and one accepted later is exempt again", () => {
    const s = full();
    s.make("T1", A);
    s.done(yes(s));
    acceptB(s);
    s.done(yes(s));
    fail(s, "T1");
    acceptB(s, "src/c.ts");
    assert.deepEqual(s.run().tasks.T1.accepted, ["src/c.ts"]);
    fail(s, "T1");
    s.done(s.dispatch("T1"));
    assert.deepEqual(s.run().tasks.T1.files_owned, [A, B, "src/c.ts"]);
  });
  it("only single files are exempt: an accepted folder or glob is the task's, but needs an approval", () => {
    for (const wide of ["lib", "lib/", "lib/*.ts", "notyet"]) {
      const s = full();
      s.make("T1", A);
      s.done(yes(s));
      s.done(s.dispatch("T1"));
      s.put("lib/x.ts", "1\n");
      s.report("T1", `"${wide}", ${B}, lib/x.ts`);
      s.put(B, "export const b = 2;\n");
      s.done(s.task("collect", "T1"));
      const { out } = s.done(s.task("scope", "T1", "--decision", "accept", "--reason", "needed"));
      assert.match(out, /new approval/, wide);
      const t = s.run().tasks.T1;
      assert.deepEqual([...t.accepted].sort(), ["lib/x.ts", B], wide);
      assert.ok(t.files_owned.includes(wide.replace(/\/$/, "")), wide);
      fail(s, "T1");
      refused(s.dispatch("T1"), /^CN_TASK_UNAPPROVED.*list of files changed/);
    }
  });
  it("a contract that is edited while the dispatch runs isn't handed out unseen", async () => {
    for (const s of [full(), withRun()]) {
      s.make("T1", A);
      s.done(yes(s));
      // The dispatch reads the contract, looks at the files, and then waits for this lock.
      const lock = join(s.dir, `${RUN}/run.json.lock`);
      s.put(`${RUN}/run.json.lock`, "");
      const cli = resolve("plugins/codeneym/dist/cli.mjs");
      const child = spawn(process.execPath, [cli, "task", "dispatch", ...W, "--id", "T1"], { cwd: s.dir });
      let err = "";
      child.stderr.on("data", (d) => {
        err += d;
      });
      const ended = new Promise<number | null>((r) => child.on("close", r));
      await new Promise((r) => setTimeout(r, 2000));
      rewrite(s, "T1", "Change it.", "Change it all.");
      rmSync(lock);
      assert.equal(await ended, 8, err);
      assert.match(err, /^CN_TASK_TRANSITION.*T1.*changed just now.*try again/);
      assert.equal(s.run().tasks.T1.status, "NOT_STARTED");
    }
  });
  it("files that were accepted don't cover others", () => {
    const s = full();
    s.make("T1", A);
    s.done(yes(s));
    s.done(s.dispatch("T1"));
    s.edit(B, "export const b = 2;\n");
    s.report("T1", B);
    s.done(s.task("collect", "T1"));
    s.done(s.task("scope", "T1", "--decision", "accept", "--reason", "needed"));
    fail(s, "T1");
    rewrite(s, "T1", `${A}, ${B}`, `${A}, ${B}, src/c.ts`);
    refused(s.dispatch("T1"), /^CN_TASK_UNAPPROVED.*list of files changed/);
  });
  it("lowering the track doesn't remove the rule, and raising it brings it", () => {
    const s = withRun();
    s.make("T1", A);
    assert.deepEqual(show(s).ready, ["T1"]);
    s.done(s.cli("workspace", "update", ...W, "--track", "full"));
    refused(s.dispatch("T1"), /^CN_TASK_UNAPPROVED/);
    s.done(s.cli("workspace", "update", ...W, "--track", "standard"));
    refused(s.dispatch("T1"), /^CN_TASK_UNAPPROVED/);
  });
  it("other tracks need none", () => {
    for (const track of ["quick", "standard"]) {
      const s = withRun({ init: ["--track", track] });
      s.make("T1", A);
      assert.deepEqual(show(s).ready, ["T1"]);
      assert.doesNotMatch(s.done(s.dispatch("T1")).out, /approve/);
    }
  });
  it("an older run only warns", () => {
    const s = full();
    s.make("T1", A);
    older(s);
    assert.deepEqual(show(s).ready, ["T1"]);
    assert.match(s.done(s.dispatch("T1")).out, /^WARNING: T1: the user hasn't approved it.*run approve/m);
  });
});

describe("while autopilot is armed", () => {
  it("a task inside the scope starts, one outside it or without files doesn't", () => {
    const s = full();
    s.make("T1", A);
    s.make("T2", `${B},lib/x.ts`);
    s.make("T3", "", "--owner", "main");
    autopilot(s, ["src/**"], false);
    refused(s.dispatch("T1"), /^CN_TASK_UNAPPROVED/);
    s.done(s.cli("run", "autonomy", "arm", ...W));
    for (const id of ["T2", "T3"]) refused(s.dispatch(id), /^CN_TASK_UNAPPROVED/);
    assert.deepEqual(show(s).ready, ["T1"]);
    s.done(s.cli("run", "autonomy", "disarm", ...W));
    refused(s.dispatch("T1"), /^CN_TASK_UNAPPROVED/);
    s.done(s.cli("run", "autonomy", "arm", ...W));
    s.done(s.dispatch("T1"));
  });
  it("only what surely lies inside the scope counts as inside", () => {
    const s = full();
    mkdirSync(join(s.dir, "src/api.v2"));
    s.put("src/Makefile", "x\n");
    const table: Array<[scope: string, inside: string[], outside: string[]]> = [
      [
        "src/*",
        [A, "src/new.ts", "src/Makefile", "src/*"],
        ["src/**", "src", "src/api.v2", "src/api.v3", "src/new", "src/lib/x.ts", "src/*.ts", "srcs/a.ts"],
      ],
      [
        "src/**",
        [A, "src", "src/", "./src/lib", "src/**", "src/**/*.ts", "src/lib/*"],
        ["src*", "**", "lib/a.ts"],
      ],
      ["src", [], [A, "src", "src/**", "src/new", "src2/a.ts"]],
      ["./src/**", [], [A, "src"]],
      ["src/**/*", [A, "src", "src/lib/*"], ["lib/a.ts"]],
      ["src/Makefile/**", [], ["src/Makefile"]],
      ["packages/*/src/**", ["packages/a/src", "packages/a/src/x/**"], ["packages/*/src/**/x", "packages/a"]],
      [A, [A], ["src", B, `${A}x`]],
    ];
    for (const [scope, inside, outside] of table) {
      autopilot(s, [scope]);
      const files = [...inside, ...outside];
      for (const [i, f] of files.entries()) {
        const id = `T${i + 1}`;
        if (!s.run().tasks[id]) s.make(id, A);
        const text = s
          .get(contract(id))
          .replace(/files_owned: .*/, () => `files_owned: [${JSON.stringify(f)}]`);
        s.put(contract(id), text);
      }
      const { ready } = show(s);
      assert.deepEqual(
        files.filter((_, i) => ready.includes(`T${i + 1}`)),
        inside,
        scope,
      );
    }
  });
  it("the autopilot's own limits hold: its deadline, its ceiling, and the project's setting", () => {
    const s = full();
    s.make("T1", A);
    const ready = () => show(s).ready.length === 1;
    const past = new Date(Date.now() - 60_000).toISOString();
    const later = new Date(Date.now() + 3_600_000).toISOString();
    autopilot(s, ["src/**"], true, { deadline: past });
    assert.equal(ready(), false, "deadline");
    refused(s.dispatch("T1"), /^CN_TASK_UNAPPROVED/);
    autopilot(s, ["src/**"], true, { deadline: later });
    assert.equal(ready(), true);
    s.put(".codeneym/config.json", JSON.stringify({ version: 1, orchestration: { autonomy: "off" } }));
    assert.equal(ready(), false, "off");
    s.put(".codeneym/config.json", JSON.stringify({ version: 1 }));
    const plain = s.get(contract("T1"));
    for (const [permission, ceiling] of [
      ["commits", { commits: "work-branch-only-with-yes" }],
      ["installs", { install: true }],
      ["network", { network: true }],
    ] as const) {
      s.put(contract("T1"), plain);
      autopilot(s, ["src/**"]);
      assert.equal(ready(), true);
      rewrite(s, "T1", `${permission}: false`, `${permission}: true`);
      assert.equal(ready(), false, permission);
      autopilot(s, ["src/**"], true, { ceiling });
      assert.equal(ready(), true, permission);
    }
  });
  it("a stopped one doesn't count, whatever `armed` says", () => {
    const s = full();
    s.make("T1", A);
    autopilot(s, ["src/**"]);
    const r = s.run();
    r.autonomy.stopped = "user said stop";
    s.put(`${RUN}/run.json`, JSON.stringify(r));
    assert.deepEqual(show(s).ready, []);
  });
  it("a path that climbs out of the scope isn't inside it", () => {
    const s = full();
    s.make("T1", A);
    autopilot(s, ["src/**"]);
    rewrite(s, "T1", /files_owned: .*/, 'files_owned: ["src\\\\..\\\\lib\\\\x.ts"]');
    assert.deepEqual(show(s).ready, []);
  });
  it("the approval of a task outside the scope counts as always", () => {
    const s = full();
    s.make("T1", "lib/x.ts");
    s.done(yes(s));
    autopilot(s, ["src/**"]);
    s.done(s.dispatch("T1"));
  });
});

describe("run approve", () => {
  it("covers the tasks that aren't finished, lists them, and keeps the user's words", () => {
    const s = full();
    s.make("T1", A);
    s.make("T2", B);
    s.make("T3", "src/c.ts");
    s.done(s.task("set-status", "T2", "--status", "DEFERRED", "--reason", "later"));
    rewrite(s, "T3", "network: false", "network: true");
    const { out } = s.done(yes(s));
    assert.match(out, /T1\b.*codeneym:implementer.*src\/a\.ts/);
    assert.match(out, /T3\b.*src\/c\.ts.*network/);
    assert.doesNotMatch(out, /T2\b/);
    const [a, ...rest] = s.run().approvals;
    assert.equal(rest.length, 0);
    assert.equal(a.note, NOTE);
    assert.deepEqual(Object.keys(a.tasks), ["T1", "T3"]);
    assert.match(s.get(`${RUN}/journal.md`), /· user · - · plan approved · T1, T3: yes, go ahead/);
    assert.equal(show(s).autonomy, "bounded");
  });
  it("needs the user's words", () => {
    const s = full();
    s.make("T1", A);
    for (const more of [[], ["--note", ""], ["--note", " \n "]])
      refused(s.cli("run", "approve", ...W, ...more), /^CN_ARG_MISSING.*--note/, 2);
    assert.equal(s.run().approvals, undefined);
    assert.match(s.done(yes(s, "--note", "y".repeat(400))).out, /Only the first 300 characters of the note/);
  });
  it("is refused when nothing is open", () => {
    const s = full();
    refused(yes(s), /^CN_TASK_NOT_FOUND.*nothing to approve.*`task new`/, 1);
    s.make("T1", A);
    s.done(s.task("set-status", "T1", "--status", "DEFERRED", "--reason", "later"));
    refused(yes(s), /^CN_TASK_NOT_FOUND.*nothing to approve/, 1);
  });
  it("is refused when a contract isn't fit to hand out, and names it", () => {
    const s = full();
    s.make("T1", A);
    s.make("T2", B);
    s.done(s.task("new", "T3", "--title", "x", "--files", "src/c.ts"));
    rewrite(s, "T2", "codeneym:implementer", "codeneym:implementor");
    const r = yes(s);
    refused(r, /^CN_TASK_INVALID.*T2: .*"codeneym:implementor".*T3: placeholders.*`task validate`/, 9);
    assert.equal(r.err.trim().split("\n").length, 1);
    assert.doesNotMatch(r.err, /T1/);
    assert.equal(s.run().approvals, undefined);
  });
  it("works on any track, and in a run of an older version", () => {
    const s = withRun();
    s.make("T1", A);
    s.done(yes(s));
    const old = session({ dir: openFixture("in-progress") });
    const r = old.cli("run", "approve", ...W, "--note", NOTE);
    assert.equal(r.code, 0, r.err);
    assert.match(r.out, /T2/);
  });
  it("is in the help", () => {
    assert.match(withRun().cli("help").out, /run approve --work <id> --note/);
  });
});
