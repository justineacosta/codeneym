import { readGuardOptions } from "../../lib/config.ts";
import { runHook } from "../../lib/hook-io.ts";
import { evaluateBrowser } from "../browser-rules.ts";
import { failClosedOutput, toOutput } from "../common.ts";

await runHook(
  (input) =>
    input
      ? toOutput(
          evaluateBrowser(input.tool_name ?? "", input.tool_input ?? {}, readGuardOptions().browserHosts),
        )
      : undefined,
  () => failClosedOutput(),
);
