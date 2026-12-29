// commit-gate (PreToolUse, Bash|PowerShell; hooks.json starts it for `git` and `gh` only). The stop note can
// come too late: by then unchecked code is committed. off: nothing. advise: one note to the user per change.
// enforce: Claude Code asks the user. An armed autopilot run can't push, and commits only if its contract says so.

import { areaCommands, checkRules, effectiveEnforcement } from "../lib/config.ts";
import { openText } from "../lib/evidence-text.ts";
import type { HookInput } from "../lib/hook-io.ts";
import { evidence, lookAtTree, observeTree, readLedger, updateLedger } from "../lib/ledger.ts";
import { bare, programName, type Segment, tokenize } from "../lib/shell-tokenize.ts";
import { classifyCommand } from "../lib/verify-classifier.ts";
import { armedRun } from "./autopilot.ts";
import { type HookContext, signIn } from "./common.ts";

type Step = "commit" | "pull request" | "push";

function step(seg: Segment): Step | null {
  const w = bare(seg.words);
  const prog = programName(w[0] ?? "");
  if (w.some((x) => x === "--help" || x === "-h" || x === "--dry-run")) return null;
  if (prog === "gh") return w[1] === "pr" && w[2] === "create" ? "pull request" : null;
  if (prog !== "git") return null;
  let i = 1;
  while (w[i]?.startsWith("-")) i += w[i] === "-C" || w[i] === "-c" ? 2 : 1;
  return w[i] === "commit" ? "commit" : w[i] === "push" ? "push" : null;
}

/** Is there a check before this part that must pass for it to run: `pnpm test && git commit`? */
function testedFirst(segments: Segment[], at: number, ctx: HookContext, powershell: boolean): boolean {
  const { config } = ctx.config;
  for (let i = at; segments[i]?.op === "&&"; i--) {
    const before = segments[i - 1];
    if (!before) break;
    const c = classifyCommand(before.raw, config.verify.commands, areaCommands(config), { powershell });
    if (c.isVerification && !c.static && before.op !== "||") return true;
  }
  return false;
}

const decide = (permissionDecision: "ask" | "deny", permissionDecisionReason: string) => ({
  hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision, permissionDecisionReason },
});

export function handleCommit(input: HookInput | null, ctx: HookContext): Record<string, unknown> | undefined {
  const command = input?.tool_input?.command;
  if (typeof command !== "string") return undefined;
  const powershell = input?.tool_name === "PowerShell";
  let segments: Segment[];
  try {
    segments = tokenize(command, { powershell });
  } catch {
    return undefined;
  }
  const steps = segments.map(step);
  if (!steps.some(Boolean)) return undefined;

  const contract = armedRun(ctx)?.contract;
  if (contract && (steps.includes("push") || steps.includes("pull request")))
    return decide(
      "deny",
      "codeneym: an autopilot run never pushes. Leave it to the user: finish the work, then report.",
    );
  if (contract?.ceiling.commits === "none" && steps.includes("commit"))
    return decide(
      "deny",
      "codeneym: this autopilot run may not commit (its contract says commits: none). Leave the changes uncommitted and report them.",
    );

  const at = steps.findIndex((s) => s === "commit" || s === "pull request");
  if (at < 0 || !ctx.dataDir || !ctx.sessionId || testedFirst(segments, at, ctx, powershell))
    return undefined;
  const level = effectiveEnforcement(ctx.options, ctx.config.config);
  const existing = level === "off" ? undefined : readLedger(ctx.dataDir, ctx.sessionId);
  if (!existing) return undefined;
  const look = existing.shell ? lookAtTree(ctx.project) : null;
  return updateLedger(ctx.dataDir, ctx.sessionId, ctx.project, (l) => {
    signIn(l, ctx);
    if (look) observeTree(l, look, ctx.now);
    const open = openText(evidence(l, checkRules(ctx.config.config)));
    if (!open) return undefined;
    const what = steps[at] === "commit" ? "committing code" : "opening a pull request with code";
    if (level === "enforce")
      return decide(
        "ask",
        `codeneym: Claude is ${what} that isn't verified: ${open}. Say no to have it checked first (${ctx.config.config.verify.commands.slice(0, 3).join(", ") || "the project's test command"}).`,
      );
    if (l.commitNoteGen === l.gen) return undefined;
    l.commitNoteGen = l.gen;
    // One note per change is enough: the one at the end would say the same.
    l.stopGate = { ...l.stopGate, advisedGen: l.gen };
    return { systemMessage: `codeneym: Claude is ${what} that isn't verified: ${open}.` };
  });
}
