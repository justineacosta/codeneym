import { runHook } from "@codeneym/hook-kit";
import { preToolUseInput } from "@codeneym/shared";

await runHook({
  event: "PreToolUse",
  schema: preToolUseInput,
  failMode: "closed",
  timeoutMs: 2000,
  handler: async () => undefined,
});
