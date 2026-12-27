// agent-recorder (SubagentStop, codeneym's agents). Records that an agent finished, so that a verdict "by
// codeneym:reviewer" can be compared with what really ran. Nothing the agent said is kept. Silent.

import type { HookInput } from "../lib/hook-io.ts";
import { updateLedger } from "../lib/ledger.ts";
import { type HookContext, signIn } from "./common.ts";

const MAX_AGENTS = 50;

export function handleAgentStop(input: HookInput | null, ctx: HookContext): undefined {
  const type = input?.agent_type;
  if (typeof type !== "string" || !/^codeneym:[a-z-]{1,60}$/.test(type)) return undefined;
  if (!ctx.dataDir || !ctx.sessionId) return undefined;
  updateLedger(ctx.dataDir, ctx.sessionId, ctx.project, (l) => {
    l.agents = [...(l.agents ?? []), { type, gen: l.gen, at: ctx.now.toISOString() }].slice(-MAX_AGENTS);
    signIn(l, ctx);
  });
  return undefined;
}
