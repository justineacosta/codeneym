import { preToolUseInput } from "@codeneym/shared";
import { runHook } from "../../src/run-hook.ts";

await runHook({
  event: "PreToolUse",
  schema: preToolUseInput,
  failMode: "closed",
  timeoutMs: 200,
  handler: () => new Promise((resolve) => setTimeout(resolve, 5000)),
});
