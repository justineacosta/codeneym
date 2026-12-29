// `run check`: checks whose result can't be read, lines broken in the middle, and failures that must not be settled.

import assert from "node:assert/strict";
import { mkdirSync, readFileSync, rmSync, utimesSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { is, tested } from "./checked.ts";
import { A } from "./handed-in.ts";
import { withRun } from "./session.ts";

type Session = ReturnType<typeof withRun>;

const edited = (config?: object) => {
  const s = withRun({ level: "2", ...(config ? { config } : {}) });
  mkdirSync(join(s.dir, "app"));
  s.edit(A, "2\n");
  // Not "edited just before": a line with `&&` is judged by the time of the files.
  utimesSync(join(s.dir, A), 1_700_000_000, 1_700_000_000);
  return s;
};
const checks = (s: Session, outcome: string, why?: RegExp) => is(s, "checks", outcome, why);
const background = (s: Session, command: string) =>
  s.hook(
    "evidence-recorder",
    {
      hook_event_name: "PostToolUse",
      tool_name: "Bash",
      tool_input: { command, run_in_background: true },
      tool_response: { stdout: "", stderr: "" },
      duration_ms: 1,
    },
    s.dir,
    "pass",
  );
const state = (s: Session) => s.done(s.cli("ledger", "show", ...s.at())).out;

describe("a line that goes on in the next one", () => {
  for (const line of [
    "pnpm lint && \\\npnpm test",
    "pnpm lint &&\npnpm test",
    "pnpm lint && \\\n  pnpm test",
    "pnpm lint &&\r\n\r\npnpm test",
  ])
    it(JSON.stringify(line), () => {
      const s = edited();
      s.ran("pnpm lint", { ok: false });
      s.ran("pnpm test", { ok: false });
      tested(s, line);
      checks(s, "pass");
    });
});

describe("a project file isn't a test file", () => {
  for (const file of ["App.sln", "App.slnx", "src/App.Tests.csproj", "App.fsproj"])
    it(`dotnet test ${file}`, () => {
      const s = edited();
      s.ran(`dotnet test ${file}`, { ok: false });
      tested(s, "dotnet test other/OtherTests.cs");
      checks(s, "fail", /dotnet test/);
      tested(s, `dotnet test ${file}`);
      checks(s, "pass");
    });
});

describe("a check whose result can't be read", () => {
  for (const line of [
    "pnpm test 2>&1 | tail -30",
    "pnpm test; echo $?",
    "pnpm test || true",
    "pnpm test & sleep 1",
    "(pnpm test)",
    "(pnpm test) | tail",
    "pnpm lint && (pnpm test)",
    "pnpm test\necho done",
  ])
    it(JSON.stringify(line), () => {
      const s = edited();
      tested(s);
      s.ran(line);
      const { next } = checks(s, "unknown", /can't read the result of pnpm test/);
      assert.match(next!, /`pnpm test`/);
      assert.match(state(s), /verified/i);
      tested(s);
      checks(s, "pass");
    });
  it("in the background", () => {
    const s = edited();
    tested(s);
    background(s, "pnpm test");
    checks(s, "unknown", /pnpm test/);
    tested(s);
    checks(s, "pass");
  });
  it("also when the line failed, and when nothing else ran", () => {
    const s = edited();
    s.ran("pnpm test | tail", { ok: false });
    checks(s, "unknown", /pnpm test/);
    tested(s);
    checks(s, "pass");
  });
  it("what only named tests is settled by any pass, the whole by a whole run", () => {
    const s = edited();
    s.ran("npx vitest run src/a.test.ts | tail");
    s.ran("pnpm test | tail");
    tested(s, "npx vitest run src/b.test.ts");
    checks(s, "unknown", /result of pnpm test/);
    tested(s, "pnpm test src/a.test.ts");
    checks(s, "unknown", /result of pnpm test/);
    tested(s);
    checks(s, "pass");
  });
  it("the one before `;` too, while the last one counts", () => {
    const s = edited();
    s.ran("pnpm lint; pnpm test");
    checks(s, "unknown", /pnpm lint/);
    tested(s, "pnpm lint");
    checks(s, "pass");
  });
  it("a waiver for these files covers it", () => {
    const s = edited();
    tested(s);
    s.ran("pnpm test | tail");
    s.done(s.cli("ledger", "waive", "--reason", "cannot be run again on this machine", ...s.at()));
    checks(s, "waived");
  });
  it("not in a worktree, and not one that only printed its help", () => {
    const s = edited();
    tested(s);
    s.ran(`cd "${s.worktree().replace(/\\/g, "/")}" && pnpm test | tail`);
    s.ran("pnpm test --help | head");
    s.ran('echo "pnpm test" | cat');
    checks(s, "pass");
  });
});

describe("a `cd` that fails", () => {
  for (const line of [
    "cd frontend && pnpm test",
    "(cd frontend && pnpm test)",
    "cd frontend && pnpm lint && pnpm test",
    "cd frontend && pnpm test | tail",
  ])
    it(`${line} records nothing`, () => {
      const s = edited();
      tested(s);
      s.ran(line, { ok: false });
      checks(s, "pass");
    });
  it("keeps what ran before it", () => {
    const s = edited();
    tested(s);
    s.ran("pnpm lint && cd frontend && pnpm test", { ok: false });
    checks(s, "fail", /and pnpm lint hasn't passed here since$/);
  });
  for (const line of ["cd frontend; pnpm test", "cd app && pnpm -C nowhere test", "cd app && pnpm test"])
    it(`${line} still counts`, () => {
      const s = edited();
      tested(s);
      s.ran(line, { ok: false });
      checks(s, "fail", /pnpm/);
    });
});

describe("a static check has no test-first exception", () => {
  it("eslint on one file isn't settled by eslint on another", () => {
    const s = edited();
    tested(s);
    s.ran("npx eslint src/a.ts", { ok: false });
    tested(s, "npx eslint src/b.ts");
    checks(s, "fail", /eslint src\/a\.ts/);
    tested(s, "npx eslint src/a.ts");
    checks(s, "pass");
  });
  it("also when the config names only linters", () => {
    const s = edited({ verify: { commands: ["pnpm lint"] } });
    s.ran("pnpm lint src/a.ts", { ok: false });
    tested(s, "pnpm lint src/b.ts");
    tested(s, "pnpm lint");
    checks(s, "fail", /pnpm lint src\/a\.ts/);
    tested(s, "pnpm lint src/a.ts");
    checks(s, "pass");
  });
});

describe("bazel's -k isn't a name filter", () => {
  it("bazel test -k //...", () => {
    const s = edited();
    s.ran("bazel test -k //...", { ok: false });
    tested(s, "bazel test //app:small");
    checks(s, "fail", /bazel test -k/);
    tested(s, "bazel test -k //...");
    checks(s, "pass");
  });
});

/** A shell tool call with what the test says Claude Code reports about it. */
const reported = (
  s: Session,
  command: string,
  o: { tool?: string; fail?: boolean; response?: object } = {},
) =>
  s.hook(
    "evidence-recorder",
    {
      hook_event_name: o.fail ? "PostToolUseFailure" : "PostToolUse",
      tool_name: o.tool ?? "Bash",
      tool_input: { command },
      ...(o.fail
        ? { error: "Exit code 1\nfailed" }
        : {
            tool_response: { stdout: "5 passed", stderr: "", ...o.response },
          }),
      duration_ms: 1,
    },
    s.dir,
    o.fail ? "fail" : "pass",
  );
const ledger = (s: Session) => {
  const [, data, , id] = s.at();
  return JSON.parse(readFileSync(join(data!, "sessions", `${id}.json`), "utf8"));
};
describe("a `&` at the end puts the check in the background", () => {
  for (const line of [
    "pnpm test &",
    "pnpm test > log 2>&1 &",
    "pnpm test &\n",
    "(pnpm test) &",
    "(cd app && pnpm test) &",
    "pnpm test && (echo done) &",
    "{ pnpm test; } &",
  ])
    it(JSON.stringify(line), () => {
      const s = edited();
      s.ran("pnpm test", { ok: false });
      tested(s, line);
      const c = is(s, "checks", "fail", /"pnpm test" failed/);
      assert.ok(c.why);
    });
  it("says not known when it passed before", () => {
    const s = edited();
    tested(s);
    s.ran("pnpm test &");
    checks(s, "unknown", /pnpm test/);
  });
  it("but not one in parentheses before it", () => {
    const s = edited();
    tested(s, "(sleep 1 &) && pnpm test");
    checks(s, "pass");
  });
});

describe("a `cd` to a pattern or a variable isn't a missing folder", () => {
  for (const to of ["packages/*api", "packages/?pi", "app{1,2}", "a[p]p", "%APP%"])
    it(`cd ${to}`, () => {
      const s = edited();
      tested(s);
      s.ran(`cd ${to} && pnpm test`, { ok: false });
      checks(s, "fail", /nobody can tell in which folder/);
    });
});

describe("a comment ends nothing and goes on nowhere", () => {
  for (const line of [
    "pnpm test # full run \\\necho done",
    "pnpm test # then lint &&\necho done",
    "pnpm test # a | b\necho done",
  ])
    it(JSON.stringify(line), () => {
      const s = edited();
      // The line ends with `echo`, so its exit code says nothing about the test.
      tested(s, line);
      checks(s, "unknown", /result of pnpm test/);
    });
  it("and doesn't hide the check before it", () => {
    const s = edited();
    s.ran("pnpm test", { ok: false });
    tested(s, "pnpm test # don't ask; really && \\");
    checks(s, "pass");
  });
});

describe("PowerShell: a path may end in `\\`", () => {
  it("the check in the next line is read", () => {
    const s = edited();
    tested(s);
    reported(s, "Get-ChildItem .\\dist\\\npnpm test", { tool: "PowerShell", fail: true });
    checks(s, "fail", /pnpm test/);
  });
  it("and the commit in the next line is seen", () => {
    const s = edited();
    const out = s.hook("commit-gate", {
      hook_event_name: "PreToolUse",
      tool_name: "PowerShell",
      tool_input: { command: "git add .\\src\\\ngit commit -m x" },
    });
    assert.match(JSON.stringify(out), /committing code that isn't verified/);
  });
});

describe("what isn't a check leaves nothing unread", () => {
  for (const line of [
    "command -v pytest || echo missing",
    "command -V pytest; echo",
    "cat > ci.sh <<EOF\npnpm test\nEOF",
    "cat <<'END' > x.md\n# it's so\npnpm test | tail\nEND\necho ok",
    "cat <<-EOF | tee x\n\tpnpm test\n\tEOF",
  ])
    it(JSON.stringify(line), () => {
      const s = edited();
      tested(s);
      s.ran(line);
      checks(s, "pass");
    });
  it("`command -v` isn't a run", () => {
    const s = edited();
    s.ran("command -v pytest");
    checks(s, "fail");
  });
  it("a heredoc doesn't make the line unreadable", () => {
    const s = edited();
    tested(s, "pnpm test <<EOF\ny\nEOF");
    checks(s, "pass");
    tested(s, "cat <<EOF > n.md\nnotes\nEOF\npnpm test");
    checks(s, "pass");
  });
});

describe("`.slnf` is a solution too", () => {
  it("dotnet test App.slnf", () => {
    const s = edited();
    s.ran("dotnet test App.slnf", { ok: false });
    tested(s, "dotnet test other/OtherTests.cs");
    checks(s, "fail", /dotnet test/);
  });
});

describe("the unreadable checks on record are limited", () => {
  it("what is dropped never becomes `pass`", () => {
    const s = edited();
    s.ran("pnpm lint | tail");
    for (let i = 0; i < 50; i++) s.ran(`npx vitest run src/${i}.test.ts | tail`);
    assert.equal(ledger(s).unread.length, 50);
    tested(s, "npx vitest run src/x.test.ts");
    assert.match(checks(s, "unknown", /more than 50/).next!, /ledger waive/);
    s.done(s.cli("ledger", "waive", "--reason", "cannot be run again on this machine", ...s.at()));
    checks(s, "waived");
  });
  it("those of a worktree that is gone are dropped", () => {
    const s = edited();
    const wt = s.worktree().replace(/\\/g, "/");
    s.ran(`cd "${wt}" && pnpm test | tail`);
    assert.equal(ledger(s).unread.length, 1);
    rmSync(wt, { recursive: true, force: true });
    s.ran("pnpm lint | tail");
    assert.deepEqual(
      ledger(s).unread.map((u: { run: { runner: string } }) => u.run.runner),
      ["pnpm lint"],
    );
  });
});

describe("a command that Claude Code moved to the background", () => {
  for (const response of [
    { backgroundTaskId: "b1" },
    { backgroundTaskId: "b1", backgroundedByUser: true },
    { assistantAutoBackgrounded: true },
  ])
    it(JSON.stringify(response), () => {
      const s = edited();
      s.ran("pnpm test", { ok: false });
      reported(s, "pnpm test", { response });
      reported(s, "pnpm test", { response });
      checks(s, "fail", /"pnpm test" failed/);
    });
});

describe("PowerShell: a quoted path may end in `\\`", () => {
  it("the failing check behind it is recorded", () => {
    const s = edited();
    tested(s);
    reported(s, `cd "${s.dir.replace(/\//g, "\\")}\\"; pnpm test`, { tool: "PowerShell", fail: true });
    checks(s, "fail", /pnpm test/);
  });
  it("and the commit behind it is seen", () => {
    const s = edited();
    const out = s.hook("commit-gate", {
      hook_event_name: "PreToolUse",
      tool_name: "PowerShell",
      tool_input: { command: 'cd "C:\\My Projects\\app\\"; git commit -m x' },
    });
    assert.match(JSON.stringify(out ?? null), /committing code that isn't verified/);
  });
});

describe("a heredoc that a shell reads", () => {
  for (const line of [
    "bash <<'EOF'\npnpm test\nEOF",
    "sh -e <<EOF\npnpm test\nEOF",
    "cat <<EOF | bash\npnpm test\nEOF",
    "bash -s -- x <<EOF && echo ok\npnpm test\nEOF",
  ])
    it(JSON.stringify(line), () => {
      const s = edited();
      tested(s);
      s.ran(line);
      checks(s, "unknown", /result of pnpm test/);
    });
  it("in the folder it runs in", () => {
    const s = edited();
    tested(s);
    s.ran("bash <<EOF\ncd app\npnpm test\nEOF");
    checks(s, "unknown", /pnpm test in app/);
  });
  it("but not one that is data for a script", () => {
    const s = edited();
    tested(s);
    s.ran("bash import.sh <<EOF\npnpm test\nEOF");
    s.ran("bash -c 'cat' <<EOF\npnpm test\nEOF");
    checks(s, "pass");
  });
});

describe("a `<<word` inside a heredoc is text", () => {
  it("and takes no later line with it", () => {
    const s = edited();
    tested(s);
    s.ran("cat <<DOC > n.md\nwrite <<END\nDOC\necho a\npnpm test\nEND", { ok: false });
    // `END` follows the test as a command of its own, so the exit code is not the test's.
    checks(s, "unknown", /result of pnpm test/);
  });
});
