import { runHook } from "../../lib/hook-io.ts";
import { evaluateCommand, withSlashes } from "../bash-rules.ts";
import { failClosedOutput, guardEnvs, toOutput } from "../common.ts";

await runHook(
  (input) => {
    if (!input || (input.tool_name !== "Bash" && input.tool_name !== "PowerShell")) return undefined;
    const command = typeof input.tool_input?.command === "string" ? input.tool_input.command : "";
    if (!command) return undefined;
    return toOutput(
      evaluateCommand(
        input.tool_name === "PowerShell" ? withSlashes(command) : command,
        guardEnvs(input).bash,
      ),
    );
  },
  () => failClosedOutput(),
);
