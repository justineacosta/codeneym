// HK-3 / HK-4 evidence-recorder (PostToolUse and PostToolUseFailure, matcher Bash|PowerShell).
// Records pass/fail of verification commands at the current change generation. Silent, except that it
// shows the user the route that `cli capabilities` just printed (F-07 in docs/archive/evals: Claude often
// decides on a route without telling the user).

import { type CheckRun, checkRuns } from "../lib/check-run.ts";
import { areaCommands, checkRules } from "../lib/config.ts";
import type { HookInput } from "../lib/hook-io.ts";
import {
  lookAtTree,
  MAX_CMD,
  readLedger,
  recordEdit,
  recordTested,
  recordUnread,
  recordVerify,
  rewritten,
  testedGen,
  updateLedger,
} from "../lib/ledger.ts";
import { samePlace, toPosix } from "../lib/paths.ts";
import { redact } from "../lib/redact.ts";
import { classifyCommand, type Run, ranNoTests } from "../lib/verify-classifier.ts";
import { isWorktree } from "../lib/worktree.ts";
import { inScope } from "./change-tracker.ts";
import { agentType, type HookContext, signIn } from "./common.ts";

const SHELL_TOOLS = new Set(["Bash", "PowerShell"]);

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

/** The project's worktrees among the folders these checks ran in. */
function worktreesOf(project: string, runs: readonly CheckRun[]): string[] {
  const folders = [...new Set(runs.flatMap((r) => r.folder ?? []))];
  return folders.filter((f) => {
    try {
      return !samePlace(f, project) && isWorktree(project, f);
    } catch {
      return false; // git can't say
    }
  });
}

/** The tree a line's record is about: the project, unless all its checks ran in worktrees. */
function recordedIn(project: string, runs: readonly CheckRun[]): string {
  const away = worktreesOf(project, runs);
  return runs.every((r) => r.folder && away.includes(r.folder)) ? (runs.at(-1)?.folder ?? project) : project;
}

/** Remember that a shell command ran: the next look at the files may find edits. */
function noteShell(ctx: HookContext): void {
  const l = readLedger(ctx.dataDir!, ctx.sessionId!);
  if (l)
    updateLedger(ctx.dataDir!, ctx.sessionId!, ctx.project, (x) => {
      x.shell = true;
      x.shellAt = ctx.now.toISOString();
    });
}

/** When the command started, if Claude Code says how long it took. */
const startedAt = (input: HookInput, now: Date): Date | null =>
  typeof input.duration_ms === "number" && input.duration_ms >= 0
    ? new Date(now.getTime() - input.duration_ms)
    : null;

/** Everything the command printed. */
function printed(toolResponse: unknown): string {
  if (typeof toolResponse === "string") return toolResponse;
  const r = (toolResponse ?? {}) as { stdout?: unknown; stderr?: unknown };
  return [r.stdout, r.stderr].filter((x) => typeof x === "string").join("\n");
}

/**
 * Was a command that started in the foreground moved to the background, on a timeout or by the user? It is still
 * running then, so its "success" says nothing. Any of these fields is taken to mean that.
 */
function movedAway(toolResponse: unknown): boolean {
  const r = (toolResponse ?? {}) as Record<string, unknown>;
  return !!(r.backgroundTaskId || r.backgroundedByUser || r.assistantAutoBackgrounded);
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
  const cls = classifyCommand(command, ctx.config.config.verify.commands, areaCommands(ctx.config.config), {
    powershell: input.tool_name === "PowerShell",
  });
  /** Keep these as checks whose result can't be read. */
  const unread = (checks: Run[] | undefined) => {
    if (!checks?.length) return;
    const cwd = input.cwd ?? ctx.project;
    const runs = checkRuns(cwd, ctx.project, { ...cls, runs: checks }, mode === "fail");
    if (!runs.length) return;
    updateLedger(ctx.dataDir!, ctx.sessionId!, ctx.project, (l) => {
      recordUnread(l, redact(command).slice(0, MAX_CMD), runs, ctx.now);
      signIn(l, ctx);
    });
  };
  if (ti.run_in_background === true || movedAway(input.tool_response)) {
    unread([...(cls.runs ?? []), ...(cls.unread ?? [])]);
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

  // Exit code 0, but not one test ran.
  const empty =
    mode === "pass" && cls.isVerification && !cls.static && ranNoTests(printed(input.tool_response));
  const counts = cls.isVerification && !empty;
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

  // Before this line's pass is recorded, which may settle them.
  unread(cls.unread);
  const runs = counts ? checkRuns(input.cwd ?? ctx.project, ctx.project, cls, mode === "fail") : [];
  // Nothing is left when every check stood behind a `cd` that failed.
  const ran = runs.length > 0;
  if (!ran && changed.length === 0) {
    if (empty) ctx.log.log("verify-empty", { runner: cls.runner });
    if (cls.unreliable) ctx.log.log("verify-unreliable", { runner: cls.runner, why: cls.unreliable });
    noteShell(ctx);
    return undefined;
  }

  const place = ran ? recordedIn(ctx.project, runs) : ctx.project;
  const look = ran ? lookAtTree(place) : null;
  // Without those that didn't run.
  const left = runs.length < (cls.runs?.length ?? 0);
  const runner = (left ? runs.at(-1)?.runner : cls.runner) ?? "";
  const began = startedAt(input, ctx.now);
  // A line that does more than check may have changed files itself, so the last look doesn't help.
  const before = look && !doesMore(command) ? readLedger(ctx.dataDir, ctx.sessionId) : undefined;
  // One line can have checks in several trees, and each tree has its own files.
  const trees = look
    ? [place, ...worktreesOf(ctx.project, runs).filter((f) => !samePlace(f, place))].map((folder, i) => {
        const files = i === 0 ? look : mode === "pass" ? lookAtTree(folder) : { ...look, cwd: folder };
        return {
          look: files,
          runs: runs.filter((r) => (r.lost ? mode === "fail" && i === 0 : samePlace(r.folder!, folder))),
          rewrote: mode === "pass" ? rewritten(i === 0 ? before : undefined, files, began) : null,
        };
      })
    : [];
  updateLedger(ctx.dataDir, ctx.sessionId, ctx.project, (l) => {
    if (look) {
      // Edits made through the shell before this check belong to an earlier generation than its result.
      if (doesMore(command)) l.shell = true;
      const gen = testedGen(l, look, began, ctx.now);
      const all = cls.runners ?? [runner];
      const runners = left ? all.filter((x) => runs.some((r) => r.runner === x)) : all;
      const short = runs.map(({ folder, ...r }) =>
        folder && !samePlace(folder, place) ? { ...r, folder } : r,
      );
      const plain = short.length === 1 && Object.keys(short[0]!).every((k) => /^(runner|static)$/.test(k));
      recordVerify(
        l,
        {
          gen,
          cmd: redact(command).slice(0, MAX_CMD),
          runner,
          ...(runners.length > 1 ? { runners } : {}),
          ...(plain ? {} : { runs: short }),
          ...(cls.static ? { static: true as const } : {}),
          outcome: mode,
          exit,
          agentType: agentType(input),
          folder: toPosix(place),
        },
        ctx.now,
      );
      const named = [...checkRules(ctx.config.config).whole, ...areaCommands(ctx.config.config)];
      for (const t of trees)
        if (t.runs.length)
          recordTested(
            l,
            t.look,
            { runs: t.runs, passed: mode === "pass", gen, rewrote: t.rewrote },
            ctx.now,
            named,
          );
    }
    // Recorded after the verification, so files the verifying command itself changed count as
    // unverified edits (never used to prove that nothing changed; ADR-006).
    for (const rel of changed) recordEdit(l, rel, agentType(input), ctx.now);
    signIn(l, ctx);
  });
  ctx.log.log("verify", { runner: cls.runner, outcome: mode, exit, staleFiles: changed.length });
  return undefined;
}
