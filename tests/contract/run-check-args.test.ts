// `run check` and the autopilot's goal: what a check ran on its command and where decides what it settles and satisfies.

import assert from "node:assert/strict";
import { mkdirSync, utimesSync } from "node:fs";
import { basename, join } from "node:path";
import { describe, it } from "node:test";
import { autopilot, is, tested, tick } from "./checked.ts";
import { A } from "./handed-in.ts";
import { RUN, refused, type Session, withRun } from "./session.ts";

const edited = (config?: object) => {
  const s = withRun({ level: "2", ...(config ? { config } : {}) });
  mkdirSync(join(s.dir, "app"));
  s.edit(A, "2\n");
  // Not "edited just before": a line with `&&` is judged by the time of the files.
  utimesSync(join(s.dir, A), 1_700_000_000, 1_700_000_000);
  return s;
};
const named = { verify: { commands: ["pnpm test"] } };
const checks = (s: Session, outcome: string, why?: RegExp) => is(s, "checks", outcome, why);

describe("a failure stays open", () => {
  for (const [fail, pass] of [
    ["npx vitest run --reporter=verbose", "npx vitest run src/a.test.ts"],
    ["go test ./...", "go test"],
    ["tsc -b && pnpm test", "tsc --noEmit && pnpm test"],
    ["./gradlew check", "./gradlew test"],
    ["npx vitest run --shard=1/2", "npx vitest run --shard=2/2"],
    ["npx playwright test --project a", "npx playwright test --project b"],
    ["npm test --workspace api", "npm test"],
    ["npx vitest run --coverage", "npx vitest run"],
    ["TEST=src/a.test.ts pnpm test", "pnpm test"],
    ["(cd app && pnpm test)", "pnpm test"],
  ] as const)
    it(`${fail}, then ${pass}`, () => {
      const s = edited();
      s.ran(fail, { ok: false });
      tested(s, pass);
      const { why, next } = checks(s, "fail");
      assert.ok(why.startsWith(`"${fail}" failed`), why);
      assert.ok(next!.includes(`\`${fail}\``), next);
      assert.match(next!, /exactly as it was.*`ledger waive/);
      tested(s, fail);
      checks(s, "pass");
    });
  it("until each line ran again, and several can go in one", () => {
    const s = edited();
    s.ran("npx vitest run --shard=1/2", { ok: false });
    s.ran("(cd app && pnpm lint)", { ok: false });
    tested(s);
    assert.match(checks(s, "fail").next!, /one line with `&&`, each `cd` in parentheses/);
    tested(s, "npx vitest run --shard=1/2 && (cd app && pnpm lint) && pnpm test");
    checks(s, "pass");
    s.ran("pnpm test", { ok: false });
    s.ran("(cd app && pnpm lint)", { ok: false });
    checks(s, "fail");
    tested(s, "pnpm test && (cd app && pnpm lint)");
    checks(s, "pass");
  });
});

describe("a pass somewhere else counts for nothing here", () => {
  for (const line of [
    "(cd WT && pnpm test)",
    "pnpm -C WT test",
    'cd "$WT" && pnpm test',
    "cd nowhere && pnpm test",
  ])
    it(line, () => {
      const s = edited();
      const wt = join(s.worktree()).replace(/\\/g, "/");
      const cmd = line.replace(/(?<!\$)WT/, `"${wt}"`);
      tested(s, cmd);
      checks(s, "fail", /pnpm (-C \S+ )?test\b/);
      s.ran("pnpm test", { ok: false });
      tested(s, cmd);
      checks(s, "fail", /"pnpm test" failed/);
      tested(s);
      checks(s, "pass");
    });
  it("a failure whose folder nobody can tell counts here", () => {
    const s = edited();
    tested(s);
    s.ran('cd "$WT" && pnpm test', { ok: false });
    assert.match(checks(s, "fail", /nobody can tell in which folder/).next!, /no variable/);
    tested(s, 'cd "$WT" && pnpm test');
    checks(s, "fail");
    tested(s);
    checks(s, "pass");
  });
  it("in a line with several checks, each has its own place", () => {
    const s = edited();
    const wt = s.worktree().replace(/\\/g, "/");
    const line = `pnpm test && cd "${wt}" && pnpm lint`;
    s.ran(line, { ok: false });
    checks(s, "fail", /, and pnpm test hasn't passed here since$/);
    tested(s, line);
    checks(s, "pass", /^pnpm test passed/);
    s.ran(`cd "${wt}" && pnpm lint`, { ok: false });
    checks(s, "pass");
  });
});

describe("a check that the config names", () => {
  it("has to pass as a whole in the project's folder", () => {
    const s = edited(named);
    tested(s, "pnpm test src/a.test.ts");
    checks(s, "fail", /only "pnpm test src\/a\.test\.ts" passed/);
    tested(s, "cd app && pnpm test");
    checks(s, "fail", /only "pnpm test in app" passed/);
    tested(s);
    checks(s, "pass", /^pnpm test passed/);
    tested(s, "pnpm test src/a.test.ts");
    checks(s, "pass", /^pnpm test passed/);
  });
  it("also that of an area, and with `required`", () => {
    const areas = [{ paths: [A], commands: ["test-a"] }];
    const s = edited({ verify: { areas } });
    tested(s, "test-a one");
    checks(s, "fail", /only "test-a one" passed/);
    tested(s, "test-a");
    checks(s, "pass");
    const t = edited({ verify: { commands: ["pnpm test", "pnpm lint"], required: "all" } });
    tested(t, "pnpm lint && pnpm test --changed");
    checks(t, "fail", /only "pnpm test --changed" passed/);
    tested(t);
    checks(t, "pass");
  });
  it("without one, any test counts, and the answer names what ran", () => {
    const s = edited();
    tested(s, "npx vitest run src/a.test.ts");
    checks(s, "pass", /^vitest run src\/a\.test\.ts passed/);
    tested(s, "cd app && pnpm test");
    checks(s, "pass", /^pnpm test in app passed/);
  });
});

describe("the autopilot's goal", () => {
  const armed = (run: string) => {
    const s = edited();
    autopilot(s, { type: "command", run });
    return s;
  };
  it("isn't reached by a part of it, nor in another folder", () => {
    const s = armed("pnpm test");
    s.ran("pnpm test src/a.test.ts");
    refused(tick(s), /^CN_AUTONOMY_UNPROVEN.*"pnpm test" hasn't run.*only "pnpm test src\/a\.test\.ts"/);
    s.ran("cd app && pnpm test");
    s.ran('cd "$WT" && pnpm test');
    refused(tick(s), /^CN_AUTONOMY_UNPROVEN.*"pnpm test" hasn't run/);
    s.ran("pnpm test");
    s.done(tick(s));
  });
  it("isn't reached while a part failed after it", () => {
    const s = armed("pnpm test");
    s.ran("pnpm test");
    s.ran("pnpm test src/a.test.ts", { ok: false });
    refused(tick(s), /^CN_AUTONOMY_UNPROVEN.*"pnpm test" failed/);
  });
  it("needs every check of its line, each where the line runs it", () => {
    const s = armed("(cd app && pnpm lint) && pnpm test");
    s.ran("pnpm lint && pnpm test");
    refused(tick(s), /^CN_AUTONOMY_UNPROVEN.*"pnpm lint in app" hasn't run/);
    s.ran("cd app && pnpm lint");
    s.done(tick(s));
  });
});

describe("VERIFIED", () => {
  it("wants a check that the contract names with these arguments, or as a whole, in the main tree", () => {
    const start = () => {
      const s = withRun({ level: "2" });
      s.make("T1", A);
      const contract = `${RUN}/task-T1.md`;
      s.put(contract, s.get(contract).replace("Look at it", "`pnpm test src/a.test.ts`"));
      s.work("T1", A, "2\n");
      return s;
    };
    const s = start();
    tested(s, "pnpm test src/b.test.ts");
    refused(s.verified("T1"), /^CN_TASK_UNVERIFIED.*pnpm test src\/a\.test\.ts/);
    tested(s, 'cd "$WT" && pnpm test src/a.test.ts');
    refused(s.verified("T1"), /^CN_TASK_UNVERIFIED/);
    tested(s, "pnpm test src/a.test.ts");
    s.done(s.verified("T1"));
    assert.deepEqual(s.run().tasks.T1.verified.checks, ["pnpm test"]);
    const t = start();
    tested(t);
    t.done(t.verified("T1"));
  });
});

describe("honest sessions reach `pass`", () => {
  for (const [name, steps] of [
    [
      "one file, another, then all",
      ["-npx vitest run src/new.test.ts", "+npx vitest run src/a.test.ts", "+npx vitest run"],
    ],
    [
      "a pattern, then all",
      ["-npx vitest run -t 'adds two'", "+npx vitest run -t 'adds two'", "+npx vitest run"],
    ],
    ["a pattern in Go", ["-go test ./... -run TestNew", "+go test ./..."]],
    ["pytest", ["-pytest tests/test_a.py::test_new", "+pytest tests/test_a.py", "+pytest"]],
    ["npm hands a file on", ["-npm test -- src/new.test.ts", "+npm test"]],
    ["lint and tests in one line", ["-pnpm lint && pnpm test", "+pnpm lint && pnpm test"]],
    ["by the project's absolute path", ["-pnpm test", "+cd DIR && pnpm test"]],
    ["in a folder of the project", ["-cd app && pnpm test", "+pnpm --dir app test", "+cd app && pnpm test"]],
  ] as const)
    it(name, () => {
      const s = edited();
      const dir = s.dir.replace(/\\/g, "/");
      for (const step of steps) {
        const cmd = step.slice(1).replace("DIR", `"${dir}"`);
        if (step.startsWith("-")) s.ran(cmd, { ok: false });
        else tested(s, cmd);
      }
      checks(s, "pass");
    });
  it("with a subagent's checks in the main tree", () => {
    const s = edited(named);
    const sub = (ok: boolean, command: string) =>
      s.hook(
        "evidence-recorder",
        {
          hook_event_name: ok ? "PostToolUse" : "PostToolUseFailure",
          tool_name: "Bash",
          agent_type: "codeneym:implementer",
          tool_input: { command },
          ...(ok ? { tool_response: { stdout: "5 passed" } } : { error: "Exit code 1\nfailed" }),
          duration_ms: 1,
        },
        s.dir,
        ok ? "pass" : "fail",
      );
    sub(false, "pnpm test src/new.test.ts");
    const line = `cd "${s.dir.replace(/\\/g, "/")}" && pnpm test`;
    sub(true, line);
    sub(true, "pnpm test");
    checks(s, "pass");
  });
  it("when the shell stays in a folder after `cd`, as the hook is told then", () => {
    const s = edited();
    const cwd = join(s.dir, "app");
    assert.equal(basename(cwd), "app");
    s.ran("cd app && pnpm test", { ok: false });
    s.ran("cd app && pnpm test", { cwd });
    s.ran("pnpm test", { cwd });
    checks(s, "pass", /pnpm test in app/);
  });
});
