import { runHook } from "../../lib/hook-io.ts";
import { evaluateCommand, withSlashes } from "../bash-rules.ts";
import { failClosedOutput, guardEnvs, toOutput } from "../common.ts";

await runHook(
  (input) => {
    if (!input || (input.tool_name !== "Bash" && input.tool_name !== "PowerShell")) return undefined;
    const command = typeof input.tool_input?.command === "string" ? input.tool_input.command : "";
    if (!command) return undefined;
    const powershell = input.tool_name === "PowerShell";
    return toOutput(
      // `#` is skipped only by Bash's rules: by them, PowerShell's `` a` #b `` would lose the rest of the line.
      evaluateCommand(powershell ? withSlashes(command) : command, guardEnvs(input).bash, 0, !powershell),
    );
  },
  () => failClosedOutput(),
);
