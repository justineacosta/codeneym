// waiver-gate (PreToolUse, Bash|PowerShell). With `stopGate.waivers: "ask"` in the project's config, Claude
// can't waive its own checks: Claude Code asks the user first. It never allows anything, and is silent by
// default. hooks.json starts it for `node` commands only, so that other commands don't wait for it.

import type { HookInput } from "../lib/hook-io.ts";
import type { HookContext } from "./common.ts";

const WAIVE_RE = /\bcli\.mjs\b[\s\S]*\bledger\s+waive\b/;

export function handleWaiver(input: HookInput | null, ctx: HookContext): Record<string, unknown> | undefined {
  if (ctx.config.config.stopGate.waivers !== "ask") return undefined;
  const command = input?.tool_input?.command;
  if (typeof command !== "string" || !WAIVE_RE.test(command)) return undefined;
  return {
    hookSpecificOutput: {
      hookEventName: "PreToolUse",
      permissionDecision: "ask",
      permissionDecisionReason:
        "codeneym: Claude wants to waive the checks for the current code instead of running them. This project lets only you decide that. The reason is in the command.",
    },
  };
}
