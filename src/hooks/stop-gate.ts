// HK-5 stop-gate (Stop). off: nothing. advise: one user-visible systemMessage per change
// generation. enforce: `decision: "block"` + reason, at most stopGate.maxBlocks per generation,
// then falls back to advice. Waivers are always shown once. Never parses the transcript.

import { effectiveEnforcement, requiredChecks } from "../lib/config.ts";
import type { HookInput } from "../lib/hook-io.ts";
import { evidence, lookAtTree, observeTree, readLedger, updateLedger } from "../lib/ledger.ts";
import { type HookContext, signIn } from "./common.ts";

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

function suggestedCommands(ctx: HookContext, lastRunner?: string): string {
  const configured = ctx.config.config.verify.commands;
  if (configured.length > 0) return configured.slice(0, 3).join(", ");
  return lastRunner || "the project's test command";
}

function waiveCommand(ctx: HookContext): string {
  const root = ctx.root ?? "<plugin root>";
  const data = ctx.dataDir ?? "<plugin data>";
  return `node "${root}/dist/cli.mjs" ledger waive --data-dir "${data}" --session ${ctx.sessionId} --reason "<why verification is not possible>"`;
}

function hasRunningShellTask(input: HookInput): boolean {
  const tasks = input.background_tasks;
  return (
    Array.isArray(tasks) &&
    tasks.some((t) => typeof t === "object" && t !== null && (t as { type?: unknown }).type === "shell")
  );
}

export function handleStop(input: HookInput | null, ctx: HookContext): Record<string, unknown> | undefined {
  if (!input || !ctx.dataDir || !ctx.sessionId) return undefined;
  const level = effectiveEnforcement(ctx.options, ctx.config.config);
  if (level === "off") return undefined;
  const existing = readLedger(ctx.dataDir, ctx.sessionId);
  if (!existing) return undefined;
  const look = existing.shell ? lookAtTree(ctx.project) : null;

  return updateLedger(ctx.dataDir, ctx.sessionId, ctx.project, (l) => {
    signIn(l, ctx);
    if (look) observeTree(l, look, ctx.now);
    const ev = evidence(l, requiredChecks(ctx.config.config));
    if (l.stopGate.gen !== l.gen) l.stopGate = { gen: l.gen, blocks: 0, advisedGen: l.stopGate.advisedGen };

    if (ev.state === "no-changes" || ev.state === "verified") return undefined;

    if (ev.state === "waived") {
      const w = ev.waiver!;
      if (w.shown) return undefined;
      w.shown = true;
      return {
        systemMessage: `codeneym: verification was waived for the current changes. Reason: ${w.reason}`,
      };
    }

    const runner = ev.lastFail?.runner || ev.lastPass?.runner;
    const what =
      ev.state === "failed"
        ? `${ev.lastFail!.runner || "verification"} failed (exit ${ev.lastFail!.exit}) and hasn't passed since`
        : ev.missing
          ? `not run yet on this code: ${ev.missing.join(", ")}`
          : ev.untested
            ? `${ev.untested} passed, but no test has run on this code`
            : `${plural(ev.editsSinceLastPass || 1, "code edit")} since the last passing check`;
    const cmds = ev.missing ? ev.missing.slice(0, 3).join(", ") : suggestedCommands(ctx, runner);

    const advise = (): Record<string, unknown> | undefined => {
      if (l.stopGate.advisedGen === l.gen) return undefined;
      l.stopGate.advisedGen = l.gen;
      return {
        systemMessage: `codeneym: ${what}. Not verified: run ${cmds}, or ask Claude to verify (/codeneym:verify).`,
      };
    };

    if (level === "advise") return advise();

    // enforce
    const { maxBlocks, waivers } = ctx.config.config.stopGate;
    const asks = waivers === "ask";
    if (l.stopGate.blocks >= maxBlocks || hasRunningShellTask(input)) return advise();
    l.stopGate.blocks += 1;
    return {
      decision: "block",
      reason:
        `codeneym (enforce): ${what}. Before finishing, run the project's checks (${cmds}) and report the result. ` +
        `If verification is genuinely impossible, record a waiver with a specific reason${asks ? " (the user has to approve it)" : ""}: ${waiveCommand(ctx)}. ` +
        `Block ${l.stopGate.blocks} of ${maxBlocks} for this change.`,
    };
  });
}
