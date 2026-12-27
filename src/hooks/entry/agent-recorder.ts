import { runHook } from "../../lib/hook-io.ts";
import { handleAgentStop } from "../agent-recorder.ts";
import { makeContext } from "../common.ts";

await runHook((input) => handleAgentStop(input, makeContext(input, "agent-recorder")));
