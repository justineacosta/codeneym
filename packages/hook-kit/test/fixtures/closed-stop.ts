import { stopInput } from "@codeneym/shared";
import { runHook } from "../../src/run-hook.ts";

await runHook({
  event: "Stop",
  schema: stopInput,
  failMode: "closed",
  timeoutMs: 2000,
  handler: async () => {
    throw new Error("handler exploded");
  },
});
