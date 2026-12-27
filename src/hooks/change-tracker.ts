// HK-2 change-tracker (PostToolUse, matcher Edit|Write|NotebookEdit). Silent, except
// that an armed autopilot run hears at once when it left its scope.
// Increments the session's change generation for in-scope file edits.

import { matchesAny } from "../lib/glob.ts";
import type { HookInput } from "../lib/hook-io.ts";
import { recordEdit, updateLedger } from "../lib/ledger.ts";
import { relativeInside } from "../lib/paths.ts";
import { outsideScope } from "./autopilot.ts";
import { agentType, type HookContext, signIn } from "./common.ts";

export const EDIT_TOOLS = new Set(["Edit", "Write", "NotebookEdit", "MultiEdit"]);

/** Repository-relative path when the file is inside the project and in the evidence scope. */
export function inScope(ctx: HookContext, filePath: string): string | null {
  const rel = relativeInside(ctx.project, filePath);
  if (rel === null || rel === "") return null;
  if (matchesAny(rel, ctx.config.config.evidence.ignore)) return null;
  return rel;
}

export function handleChange(input: HookInput | null, ctx: HookContext): Record<string, unknown> | undefined {
  if (!input || !EDIT_TOOLS.has(input.tool_name ?? "")) return undefined;
  const ti = input.tool_input ?? {};
  const file =
    typeof ti.file_path === "string"
      ? ti.file_path
      : typeof ti.notebook_path === "string"
        ? ti.notebook_path
        : null;
  if (!file) return undefined;
  const outside = outsideScope(ctx, file);
  if (!ctx.dataDir || !ctx.sessionId) return outside;
  const rel = inScope(ctx, file);
  if (rel === null) {
    ctx.log.log("edit-ignored", { tool: input.tool_name });
    return outside;
  }
  updateLedger(ctx.dataDir, ctx.sessionId, ctx.project, (l) => {
    recordEdit(l, rel, agentType(input), ctx.now);
    signIn(l, ctx);
  });
  ctx.log.log("edit", { path: rel });
  return outside;
}
