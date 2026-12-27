// Hooks added on 2026-12-28: a check before a commit or pull request, a record of the agents that ran, limits
// for autopilot, and the status line. Documented payloads in, documented output out.

import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { beforeEach, describe, it } from "node:test";
import { handleAgentStop } from "../../src/hooks/agent-recorder.ts";
import { handleChange } from "../../src/hooks/change-tracker.ts";
import { handleCommit } from "../../src/hooks/commit-gate.ts";
import { makeContext } from "../../src/hooks/common.ts";
import { handleEvidence } from "../../src/hooks/evidence-recorder.ts";
import { handleSessionStart } from "../../src/hooks/session-digest.ts";
import { statusText } from "../../src/hooks/statusline.ts";
import { handleStop } from "../../src/hooks/stop-gate.ts";
import type { HookInput } from "../../src/lib/hook-io.ts";
import { readLedger } from "../../src/lib/ledger.ts";
import { newRun, writeRun } from "../../src/lib/run.ts";
import { WORK_SCHEMA, writeWork } from "../../src/lib/workspace.ts";

const SID = "sess-new";
let project: string;
let data: string;
let env: NodeJS.ProcessEnv;
const input = (extra: Partial<HookInput>): HookInput => ({ session_id: SID, cwd: project, ...extra });
const ctx = (i: HookInput) => makeContext(i, "test", env);
const put = (f: string, body: string) => {
  mkdirSync(dirname(join(project, f)), { recursive: true });
  writeFileSync(join(project, f), body);
};
const start = () => {
  const i = input({ hook_event_name: "SessionStart", source: "startup" });
  handleSessionStart(i, ctx(i));
};
const edit = (file: string, base = project) => {
  const i = input({ tool_name: "Edit", tool_input: { file_path: join(base, file) }, cwd: base });
  return handleChange(i, ctx(i)) as { decision?: string; reason?: string } | undefined;
};
const bash = (command: string, exit = 0) => {
  const i = input({
    tool_name: "Bash",
    tool_input: { command },
    ...(exit ? { error: `Exit code ${exit}` } : { tool_response: { stdout: "", interrupted: false } }),
  });
  handleEvidence(exit ? "fail" : "pass", i, ctx(i));
};
const before = (command: string, tool = "Bash") => {
  const i = input({ hook_event_name: "PreToolUse", tool_name: tool, tool_input: { command } });
  return handleCommit(i, ctx(i)) as
    | {
        systemMessage?: string;
        hookSpecificOutput?: { permissionDecision: string; permissionDecisionReason: string };
      }
    | undefined;
};
const git = (...a: string[]) =>
  execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.invalid", ...a], { cwd: project });

beforeEach(() => {
  project = mkdtempSync(join(tmpdir(), "cn-new-"));
  data = mkdtempSync(join(tmpdir(), "cn-new-data-"));
  env = {
    CLAUDE_PLUGIN_DATA: data,
    CLAUDE_PLUGIN_ROOT: resolve("plugins/codeneym"),
    CLAUDE_PROJECT_DIR: project,
  };
  put("src/a.js", "1\n");
  git("init", "-q", "-b", "main");
  git("add", ".");
  git("commit", "-qm", "base");
  start();
});

describe("commit-gate", () => {
  it("advise: tells the user once per change that unchecked code is being committed", () => {
    edit("src/a.js");
    const m = before("git add -A && git commit -m 'x'");
    assert.match(String(m?.systemMessage), /committing code that isn't verified: 1 code edit since/);
    assert.equal(m?.hookSpecificOutput, undefined, "it doesn't get in the way");
    assert.equal(before("git commit -m y"), undefined);
    edit("src/b.js");
    assert.match(String(before("git commit -m z")?.systemMessage), /isn't verified/);
  });
  it("says it instead of the note at the end, not in addition", () => {
    edit("src/a.js");
    before("git commit -m x");
    const i = input({ hook_event_name: "Stop" });
    assert.equal(handleStop(i, ctx(i)), undefined);
  });
  it("names a failed check, a linter alone, and edits made through the shell", () => {
    edit("src/a.js");
    bash("npm test", 1);
    assert.match(String(before("git commit -m x")?.systemMessage), /npm test failed/);
    edit("src/a.js");
    bash("npm run lint");
    assert.match(String(before("git commit -m x")?.systemMessage), /no test has run/);
    bash("npm test");
    put("src/a.js", "2\n");
    bash("sed -i s/1/2/ src/a.js");
    assert.match(
      String(before("gh pr create --fill")?.systemMessage),
      /opening a pull request with code that/,
    );
  });
  it("enforce: Claude Code asks the user", () => {
    env.CLAUDE_PLUGIN_OPTION_ENFORCEMENT = "enforce";
    edit("src/a.js");
    for (const tool of ["Bash", "PowerShell"]) {
      const o = before("git commit -m x", tool)!.hookSpecificOutput!;
      assert.equal(o.permissionDecision, "ask");
      assert.match(o.permissionDecisionReason, /isn't verified.*npm|isn't verified.*test/);
    }
  });
  it("is silent when verified, waived by a check in the same line, off, or for other commands", () => {
    assert.equal(before("git commit -m x"), undefined, "nothing changed");
    edit("src/a.js");
    for (const c of [
      "git status",
      "git log --grep commit",
      "echo git commit",
      "gh pr view",
      "git commit --help",
    ])
      assert.equal(before(c), undefined, c);
    assert.equal(
      before("npm test && git commit -m x"),
      undefined,
      "the commit only happens if the tests pass",
    );
    assert.ok(before("npm run lint && git commit -m x"), "a linter isn't enough for that");
    env.CLAUDE_PLUGIN_OPTION_ENFORCEMENT = "off";
    edit("src/a.js");
    assert.equal(before("git commit -m x"), undefined);
    env.CLAUDE_PLUGIN_OPTION_ENFORCEMENT = "advise";
    bash("npm test");
    assert.equal(before("git commit -m x"), undefined);
  });
  it("tests after the commit in the same line don't count for it", () => {
    edit("src/a.js");
    assert.ok(before("git commit -m x && npm test"));
  });
});

describe("agent-recorder", () => {
  const stop = (agent_type: string) => {
    const i = input({ hook_event_name: "SubagentStop", agent_type, agent_id: "a1" });
    assert.equal(handleAgentStop(i, ctx(i)), undefined);
  };
  it("records codeneym's agents that finished, and nothing they said", () => {
    stop("codeneym:reviewer");
    const [a] = readLedger(data, SID)!.agents!;
    assert.deepEqual(Object.keys(a!).sort(), ["at", "gen", "type"]);
    assert.equal(a!.type, "codeneym:reviewer");
  });
  it("ignores others, and keeps at most 50", () => {
    stop("Explore");
    stop("");
    assert.deepEqual(readLedger(data, SID)!.agents, []);
    for (let i = 0; i < 60; i++) stop("codeneym:verifier");
    assert.equal(readLedger(data, SID)!.agents!.length, 50);
  });
});

function armed(scope: string[], commits: "none" | "work-branch-only-with-yes" = "none") {
  const at = new Date().toISOString();
  writeWork(project, {
    schema: WORK_SCHEMA,
    id: "w",
    title: "w",
    track: "standard",
    phase: "build",
    status: "active",
    artifacts: {},
    tasks: { total: 0, done: [] },
    createdAt: at,
    updatedAt: at,
  } as Parameters<typeof writeWork>[1]);
  const run = newRun("w", 4, "autonomous-run", "goal");
  run.autonomy = {
    contract: {
      goal: "finish it",
      predicate: { type: "tasks-verified" },
      scope,
      limits: { max_iterations: 5, max_consecutive_failures: 2, deadline: null },
      ceiling: { commits, push: false, install: false, network: false },
      stop_conditions: [],
    },
    armed: true,
    armedAt: at,
    iterations: 0,
    consecutiveFailures: 0,
    stopped: null,
  };
  writeRun(project, run);
}

describe("autopilot stays inside its contract", () => {
  it("an edit outside the scope is reported to Claude at once", () => {
    armed(["src/**"]);
    assert.equal(edit("src/a.js"), undefined);
    assert.equal(edit(".codeneym/run/w/notes.md"), undefined, "its own notes are always allowed");
    for (const [file, base] of [
      ["README.md", project],
      ["lib/x.js", project],
      ["x.js", tmpdir()],
    ] as const) {
      const r = edit(file, base);
      assert.equal(r?.decision, "block", file);
      assert.match(r!.reason!, /outside.*src\/\*\*.*undo/i);
    }
  });
  it("without an armed run nothing changes", () => {
    assert.equal(edit("README.md"), undefined);
  });
  it("it can't push, and commits only if the contract allows it", () => {
    armed(["src/**"]);
    for (const c of ["git push", "git -C . push origin main", "npm test && git push", "git commit -m x"]) {
      const o = before(c)?.hookSpecificOutput;
      assert.equal(o?.permissionDecision, "deny", c);
      assert.match(o!.permissionDecisionReason, /autopilot/);
    }
    armed(["src/**"], "work-branch-only-with-yes");
    assert.notEqual(before("git commit -m x")?.hookSpecificOutput?.permissionDecision, "deny");
    assert.equal(before("git push")?.hookSpecificOutput?.permissionDecision, "deny");
  });
});

describe("status line", () => {
  const line = () => statusText({ session_id: SID, cwd: project }, data);
  it("shows the state in a few words", () => {
    assert.equal(line(), "codeneym: no changes");
    edit("src/a.js");
    assert.equal(line(), "codeneym: 1 edit unchecked");
    edit("src/a.js");
    assert.equal(line(), "codeneym: 2 edits unchecked");
    bash("npm run lint");
    assert.equal(line(), "codeneym: not tested");
    bash("npm test", 1);
    assert.equal(line(), "codeneym: npm test failed");
    bash("npm test");
    assert.equal(line(), "codeneym: verified");
    bash("ls");
    assert.equal(line(), "codeneym: verified, shell used since");
  });
  it("is empty without a record, and one safe line whatever the record says", () => {
    assert.equal(statusText({ session_id: "other", cwd: project }, data), "");
    assert.equal(statusText(null, data), "");
    edit("src/a.js");
    bash("npm test", 1);
    const file = join(data, "sessions", `${SID}.json`);
    writeFileSync(file, readFileSync(file, "utf8").replaceAll('"npm test"', '"x\\u001b[31m\\ny"'));
    assert.doesNotMatch(line(), /[\u0000-\u001f]/);
  });
  it("a start file with a fixed place leads to the installed version", () => {
    edit("src/a.js");
    const launcher = join(data, "statusline.mjs");
    const r = spawnSync(process.execPath, [launcher], {
      input: JSON.stringify({ session_id: SID, cwd: project }),
      encoding: "utf8",
    });
    assert.equal(r.stdout.trim(), "codeneym: 1 edit unchecked", r.stderr);
  });
});
