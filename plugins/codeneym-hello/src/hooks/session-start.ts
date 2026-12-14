import { runHook } from "@codeneym/hook-kit";
import { sessionStartInput } from "@codeneym/shared";

await runHook({
  event: "SessionStart",
  schema: sessionStartInput,
  failMode: "open",
  timeoutMs: 5000,
  handler: async () => ({
    hookSpecificOutput: {
      hookEventName: "SessionStart",
      additionalContext: "codeneym-hello loaded",
    },
  }),
});
