import { runHook } from "../../lib/hook-io.ts";
import { makeContext } from "../common.ts";
import { handleOutside } from "../outside-recorder.ts";

const mode = process.argv[2] === "fail" ? "fail" : "pass";
await runHook((input) => handleOutside(mode, input, makeContext(input, "outside-recorder")));
