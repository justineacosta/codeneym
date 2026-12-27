import { runHook } from "../../lib/hook-io.ts";
import { makeContext } from "../common.ts";
import { handleWaiver } from "../waiver-gate.ts";

await runHook((input) => handleWaiver(input, makeContext(input, "waiver-gate")));
