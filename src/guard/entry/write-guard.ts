import { runHook } from "../../lib/hook-io.ts";
import { failClosedOutput, guardEnvs, toOutput } from "../common.ts";
import { evaluateWrite } from "../write-rules.ts";

const TOOLS = new Set(["Edit", "Write", "MultiEdit", "NotebookEdit"]);

await runHook(
  (input) => {
    if (!input || !TOOLS.has(input.tool_name ?? "")) return undefined;
    return toOutput(evaluateWrite(input.tool_name!, input.tool_input ?? {}, guardEnvs(input).write));
  },
  () => failClosedOutput(),
);
