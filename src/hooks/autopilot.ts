// What an armed autopilot run may do, for the hooks. Its contract is in the main project, also when an agent
// works in a worktree, which doesn't contain `.codeneym/run`.

import { matchesAny } from "../lib/glob.ts";
import { findGitRoot } from "../lib/hook-io.ts";
import { relativeInside } from "../lib/paths.ts";
import { type AutonomyState, readRun } from "../lib/run.ts";
import { activeWork } from "../lib/workspace.ts";
import type { HookContext } from "./common.ts";

export function armedRun(ctx: HookContext): AutonomyState | undefined {
  const session = ctx.env.CLAUDE_PROJECT_DIR;
  for (const root of new Set([ctx.project, (session && findGitRoot(session)) || ctx.project])) {
    const work = activeWork(root);
    const run = work && readRun(root, work.id)?.autonomy;
    if (run?.armed) return run;
  }
  return undefined;
}

/** A message for Claude when an armed run changed a file outside its scope. */
export function outsideScope(ctx: HookContext, file: string): Record<string, unknown> | undefined {
  const run = armedRun(ctx);
  if (!run) return undefined;
  const rel = relativeInside(ctx.project, file);
  if (rel !== null && matchesAny(rel, [".codeneym/run/**", ...run.contract.scope])) return undefined;
  return {
    decision: "block",
    reason: `codeneym: this file is outside the scope of the armed autopilot run (${run.contract.scope.join(", ")}). Undo this change now. If the goal needs it, stop and ask the user.`,
  };
}
