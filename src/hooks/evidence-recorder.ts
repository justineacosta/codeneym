// HK-3 / HK-4 evidence-recorder (PostToolUse and PostToolUseFailure, matcher Bash|PowerShell).
// Records pass/fail of verification commands at the current change generation. Silent, except that it
// shows the user the route that `cli capabilities` just printed (F-07 in docs/archive/evals: Claude often
// decides on a route without telling the user).

import type { HookInput } from "../lib/hook-io.ts";
import {
  lookAtTree,
  observeTree,
  readLedger,
  recordEdit,
  recordVerify,
  updateLedger,
} from "../lib/ledger.ts";
import { redact } from "../lib/redact.ts";
import { classifyCommand } from "../lib/verify-classifier.ts";
import { inScope } from "./change-tracker.ts";
import { agentType, type HookContext } from "./common.ts";

const SHELL_TOOLS = new Set(["Bash", "PowerShell"]);
const MAX_CMD = 300;

/** `Exit code N` on the first line of a Bash/PowerShell failure (hooks#posttoolusefailure). */
export function parseExitCode(error: unknown): number | null {
  if (typeof error !== "string") return null;
  const m = /^Exit code (-?\d+)/.exec(error);
  return m ? Number(m[1]) : null;
}

/** Absolute paths from `tool_response.bashEditDiff.changedFiles` (beta, best effort). */
export function bashChangedFiles(toolResponse: unknown): string[] {
  if (typeof toolResponse !== "object" || toolResponse === null) return [];
  const diff = (toolResponse as { bashEditDiff?: unknown }).bashEditDiff;
  if (typeof diff !== "object" || diff === null) return [];
  const files = (diff as { changedFiles?: unknown }).changedFiles;
  return Array.isArray(files) ? files.filter((f): f is string => typeof f === "string").slice(0, 200) : [];
}

/** The route line printed by codeneym's own `capabilities` command, or null. */
export function printedRoute(command: string, toolResponse: unknown): string | null {
  if (!/\bcli\.mjs["']?\s+capabilities\b/.test(command)) return null;
  const out =
    typeof toolResponse === "string" ? toolResponse : (toolResponse as { stdout?: unknown } | null)?.stdout;
  if (typeof out !== "string") return null;
  const line = /^ROUTE: L[0-4]\b.*$/m.exec(out)?.[0];
  return line
    ? redact(line.replace(/[\u0000-\u001f\u007f]/g, " "))
        .slice(0, 300)
        .trim()
    : null;
}

/** Does the line do more than change folder and run a check? Then it may have edited files itself. */
const doesMore = (command: string) => /[\n;>]|&&/.test(command.trim().replace(/^cd\s+[^\n;&>]+&&/, ""));

/** Remember that a shell command ran: the next look at the files may find edits. */
function noteShell(ctx: HookContext): void {
  const l = readLedger(ctx.dataDir!, ctx.sessionId!);
  if (l && !l.shell)
    updateLedger(ctx.dataDir!, ctx.sessionId!, ctx.project, (x) => {
      x.shell = true;
    });
}

export type EvidenceOutput = {
  systemMessage: string;
};

export function handleEvidence(
  mode: "pass" | "fail",
  input: HookInput | null,
  ctx: HookContext,
): EvidenceOutput | undefined {
  if (!input || !SHELL_TOOLS.has(input.tool_name ?? "")) return undefined;
  const route =
    mode === "pass" ? printedRoute(String(input.tool_input?.command ?? ""), input.tool_response) : null;
  if (route) return { systemMessage: `codeneym ${route}` };
  if (!ctx.dataDir || !ctx.sessionId) return undefined;
  const ti = input.tool_input ?? {};
  const command = typeof ti.command === "string" ? ti.command : "";
  if (!command) return undefined;
  if (ti.run_in_background === true) {
    noteShell(ctx);
    return undefined;
  }

  // Files changed by the command itself (sed -i, generators, formatters) make evidence stale.
  const changed =
    mode === "pass"
      ? bashChangedFiles(input.tool_response)
          .map((f) => inScope(ctx, f))
          .filter((p): p is string => p !== null)
      : [];

  const cls = classifyCommand(command, ctx.config.config.verify.commands);
  let exit: number | null = 0;
  if (mode === "pass") {
    const resp = input.tool_response as { interrupted?: unknown } | undefined;
    if (resp?.interrupted === true) {
      noteShell(ctx);
      return undefined;
    }
  } else {
    if (input.is_interrupt === true) {
      noteShell(ctx);
      return undefined;
    }
    exit = parseExitCode(input.error);
    if (exit === null) return undefined; // the shell never started; not evidence either way
  }

  if (!cls.isVerification && changed.length === 0) {
    if (cls.unreliable) ctx.log.log("verify-unreliable", { runner: cls.runner, why: cls.unreliable });
    noteShell(ctx);
    return undefined;
  }

  const look = cls.isVerification ? lookAtTree(ctx.project) : null;
  updateLedger(ctx.dataDir, ctx.sessionId, ctx.project, (l) => {
    if (cls.isVerification) {
      // Edits made through the shell before this check belong to an earlier generation than its result.
      if (doesMore(command)) l.shell = true;
      if (look) observeTree(l, look, ctx.now);
      recordVerify(
        l,
        {
          cmd: redact(command).slice(0, MAX_CMD),
          runner: cls.runner ?? "",
          ...(mode === "pass" && (cls.runners?.length ?? 0) > 1 ? { runners: cls.runners } : {}),
          outcome: mode,
          exit,
          agentType: agentType(input),
        },
        ctx.now,
      );
    }
    // Recorded after the verification, so files the verifying command itself changed count as
    // unverified edits (never used to prove that nothing changed; ADR-006).
    for (const rel of changed) recordEdit(l, rel, agentType(input), ctx.now);
    l.lastHookAt = ctx.now.toISOString();
  });
  ctx.log.log("verify", { runner: cls.runner, outcome: mode, exit, staleFiles: changed.length });
  return undefined;
}
