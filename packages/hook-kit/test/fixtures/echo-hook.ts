import { sessionStartInput } from "@codeneym/shared";
import { runHook } from "../../src/run-hook.ts";

await runHook({
  event: "SessionStart",
  schema: sessionStartInput,
  failMode: "open",
  timeoutMs: 2000,
  handler: async () => ({
    hookSpecificOutput: { hookEventName: "SessionStart", additionalContext: "hello" },
  }),
});
