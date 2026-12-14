import { runHook } from "@codeneym/hook-kit";
import { preToolUseInput } from "@codeneym/shared";

// 200 rules, each a regex over the command: a stand-in for the P1 policy engine's hot path.
const RULES = Array.from(
  { length: 200 },
  (_, i) => new RegExp(`\\b(rm|git|curl|dd|chmod)\\s+.*pattern${i}\\b`),
);

await runHook({
  event: "PreToolUse",
  schema: preToolUseInput,
  failMode: "closed",
  timeoutMs: 2000,
  handler: async (input) => {
    const cmd = String(input.tool_input.command ?? "");
    const hit = RULES.find((r) => r.test(cmd));
    return hit
      ? {
          hookSpecificOutput: {
            hookEventName: "PreToolUse",
            permissionDecision: "ask",
            permissionDecisionReason: "matched",
          },
        }
      : undefined;
  },
});
