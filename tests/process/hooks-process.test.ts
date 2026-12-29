// Process tests: spawn the committed bundles exactly as Claude Code's exec form does
// (`node <bundle>` with JSON on stdin), check stdout/exit codes and measure latency (R-03).
// Set CODENEYM_LATENCY_RUNS to change the sample size (default 15).

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, it } from "node:test";

const CORE = resolve("plugins/codeneym/dist/hooks");
const GUARD = resolve("plugins/codeneym-guard/dist/hooks");

function runHook(bundle: string, payload: unknown, env: NodeJS.ProcessEnv, args: string[] = []) {
  const t0 = performance.now();
  const r = spawnSync(process.execPath, [bundle, ...args], {
    input: typeof payload === "string" ? payload : JSON.stringify(payload),
    encoding: "utf8",
    env: { ...process.env, ...env },
    timeout: 10_000,
  });
  return { code: r.status, out: r.stdout.trim(), err: r.stderr.trim(), ms: performance.now() - t0 };
}

function p95(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.ceil(s.length * 0.95) - 1)]!;
}

const project = mkdtempSync(join(tmpdir(), "cn-proc-"));
mkdirSync(join(project, ".git"));
const data = mkdtempSync(join(tmpdir(), "cn-proc-data-"));
const env = {
  CLAUDE_PLUGIN_DATA: data,
  CLAUDE_PLUGIN_ROOT: resolve("plugins/codeneym"),
  CLAUDE_PROJECT_DIR: project,
};
const base = { session_id: "proc-1", cwd: project, transcript_path: "/t.jsonl", permission_mode: "default" };

describe("core bundles end to end", () => {
  it("session-digest → change-tracker → stop-gate advise → evidence pass → silent stop", () => {
    const s = runHook(
      join(CORE, "session-digest.mjs"),
      { ...base, hook_event_name: "SessionStart", source: "startup" },
      env,
    );
    assert.equal(s.code, 0, s.err);
    assert.equal(JSON.parse(s.out).hookSpecificOutput.hookEventName, "SessionStart");

    const e = runHook(
      join(CORE, "change-tracker.mjs"),
      {
        ...base,
        hook_event_name: "PostToolUse",
        tool_name: "Write",
        tool_input: { file_path: join(project, "src", "x.ts"), content: "x" },
        tool_response: {},
      },
      env,
    );
    assert.equal(e.code, 0);
    assert.equal(e.out, "");

    const st = runHook(
      join(CORE, "stop-gate.mjs"),
      { ...base, hook_event_name: "Stop", stop_hook_active: false, last_assistant_message: "done" },
      env,
    );
    assert.equal(st.code, 0);
    assert.match(JSON.parse(st.out).systemMessage, /codeneym: 1 code edit/);

    const f = runHook(
      join(CORE, "evidence-recorder.mjs"),
      {
        ...base,
        hook_event_name: "PostToolUseFailure",
        tool_name: "Bash",
        tool_input: { command: "npm test" },
        error: "Exit code 1\nfail",
        is_interrupt: false,
      },
      env,
      ["fail"],
    );
    assert.equal(f.code, 0);
    const p = runHook(
      join(CORE, "evidence-recorder.mjs"),
      {
        ...base,
        hook_event_name: "PostToolUse",
        tool_name: "Bash",
        tool_input: { command: "npm test" },
        tool_response: { stdout: "", stderr: "", interrupted: false },
      },
      env,
      ["pass"],
    );
    assert.equal(p.code, 0);
    const st2 = runHook(
      join(CORE, "stop-gate.mjs"),
      { ...base, hook_event_name: "Stop", stop_hook_active: false },
      env,
    );
    assert.equal(st2.out, "");
  });

  it("waiver-gate asks only in a project that wants it", () => {
    const p = mkdtempSync(join(tmpdir(), "cn-proc-waive-"));
    mkdirSync(join(p, ".git"));
    mkdirSync(join(p, ".codeneym"));
    const payload = {
      ...base,
      cwd: p,
      hook_event_name: "PreToolUse",
      tool_name: "Bash",
      tool_input: { command: 'node "/x/dist/cli.mjs" ledger waive --reason "no harness for this"' },
    };
    const run = () => runHook(join(CORE, "waiver-gate.mjs"), payload, { ...env, CLAUDE_PROJECT_DIR: p });
    assert.deepEqual([run().code, run().out], [0, ""]);
    writeFileSync(
      join(p, ".codeneym", "config.json"),
      JSON.stringify({ version: 1, stopGate: { waivers: "ask" } }),
    );
    assert.equal(JSON.parse(run().out).hookSpecificOutput.permissionDecision, "ask");
  });

  it("fails open: garbage stdin, empty stdin and missing env all exit 0 silently", () => {
    for (const b of [
      "session-digest.mjs",
      "change-tracker.mjs",
      "evidence-recorder.mjs",
      "stop-gate.mjs",
      "waiver-gate.mjs",
      "commit-gate.mjs",
      "agent-recorder.mjs",
      "statusline.mjs",
    ]) {
      for (const payload of ["not json", "", "[]"]) {
        const r = runHook(join(CORE, b), payload, {});
        assert.equal(r.code, 0, `${b} with ${JSON.stringify(payload)}`);
        if (b !== "session-digest.mjs") assert.equal(r.out, "");
      }
    }
  });
});

describe("guard bundles end to end", () => {
  it("bash-guard returns PreToolUse ask/deny JSON and nothing for benign commands", () => {
    const deny = runHook(
      join(GUARD, "bash-guard.mjs"),
      { ...base, hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: { command: "rm -rf ~" } },
      env,
    );
    const out = JSON.parse(deny.out).hookSpecificOutput;
    assert.equal(out.hookEventName, "PreToolUse");
    assert.equal(out.permissionDecision, "deny");
    assert.match(out.permissionDecisionReason, /^codeneym-guard \[recursive-delete-broad\]/);
    const ok = runHook(
      join(GUARD, "bash-guard.mjs"),
      { ...base, hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: { command: "ls" } },
      env,
    );
    assert.equal(ok.out, "");
    assert.equal(ok.code, 0);
  });
  // A `#` is read by Bash's rules only for Bash: PowerShell has other ways to escape, so the guard reads it all.
  for (const command of [
    "Write-Output a` #b; Remove-Item -Recurse -Force ~",
    "Write-Output @'\n#'@; Remove-Item -Recurse -Force ~",
  ])
    it(`bash-guard: a # hides nothing from PowerShell: ${JSON.stringify(command)}`, () => {
      const r = runHook(
        join(GUARD, "bash-guard.mjs"),
        { ...base, hook_event_name: "PreToolUse", tool_name: "PowerShell", tool_input: { command } },
        env,
      );
      assert.equal(JSON.parse(r.out || "{}").hookSpecificOutput?.permissionDecision, "deny");
    });
  it("write-guard denies a secret", () => {
    const r = runHook(
      join(GUARD, "write-guard.mjs"),
      {
        ...base,
        hook_event_name: "PreToolUse",
        tool_name: "Write",
        tool_input: { file_path: join(project, "a.ts"), content: `k="AKIA${"Q".repeat(16)}"` },
      },
      env,
    );
    assert.equal(JSON.parse(r.out).hookSpecificOutput.permissionDecision, "deny");
  });
  it("guard user options arrive as CLAUDE_PLUGIN_OPTION_* and tighten decisions", () => {
    const r = runHook(
      join(GUARD, "bash-guard.mjs"),
      { ...base, tool_name: "Bash", tool_input: { command: "npm publish" } },
      { ...env, CLAUDE_PLUGIN_OPTION_DESTRUCTIVE: "deny" },
    );
    assert.equal(JSON.parse(r.out).hookSpecificOutput.permissionDecision, "deny");
  });
});

describe("latency (R-03; target p95 ≤ 150 ms excluding machine noise)", () => {
  it("measures p95 per bundle and reports it", () => {
    const runs = Number(process.env.CODENEYM_LATENCY_RUNS ?? 15);
    const cases: [string, unknown, string[]][] = [
      [join(CORE, "session-digest.mjs"), { ...base, source: "resume" }, []],
      [
        join(CORE, "change-tracker.mjs"),
        { ...base, tool_name: "Edit", tool_input: { file_path: join(project, "a.ts") } },
        [],
      ],
      [
        join(CORE, "evidence-recorder.mjs"),
        { ...base, tool_name: "Bash", tool_input: { command: "pnpm test" }, tool_response: {} },
        ["pass"],
      ],
      [join(CORE, "stop-gate.mjs"), { ...base, stop_hook_active: false }, []],
      [
        join(GUARD, "bash-guard.mjs"),
        { ...base, tool_name: "Bash", tool_input: { command: "git status" } },
        [],
      ],
      [
        join(GUARD, "write-guard.mjs"),
        { ...base, tool_name: "Write", tool_input: { file_path: join(project, "a.ts"), content: "x" } },
        [],
      ],
    ];
    const report: string[] = [];
    for (const [bundle, payload, args] of cases) {
      const times: number[] = [];
      for (let i = 0; i < runs; i++) times.push(runHook(bundle, payload, env, args).ms);
      report.push(
        `${bundle.split(/[\\/]/).slice(-1)[0]}: p95 ${p95(times).toFixed(0)} ms, median ${[...times].sort((a, b) => a - b)[Math.floor(runs / 2)]!.toFixed(0)} ms`,
      );
    }
    const summary = `node ${process.version} ${process.platform}/${process.arch}, ${runs} runs each\n${report.join("\n")}`;
    console.log(summary);
    writeFileSync(join(tmpdir(), "codeneym-latency.txt"), summary);
    assert.ok(report.length === cases.length);
  });
});
