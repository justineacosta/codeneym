import { preToolUseInput } from "@codeneym/shared";
import { runHook } from "../../src/run-hook.ts";

await runHook({
  event: "PreToolUse",
  schema: preToolUseInput,
  failMode: "closed",
  timeoutMs: 2000,
  handler: async () => undefined,
});
