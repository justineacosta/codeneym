import { runHook } from "../../lib/hook-io.ts";
import { makeContext } from "../common.ts";
import { handleStop } from "../stop-gate.ts";

await runHook((input) => handleStop(input, makeContext(input, "stop-gate")));
