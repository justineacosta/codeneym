import { runHook } from "../../lib/hook-io.ts";
import { makeContext } from "../common.ts";
import { handleEvidence } from "../evidence-recorder.ts";

const mode = process.argv[2] === "fail" ? "fail" : "pass";
await runHook((input) => handleEvidence(mode, input, makeContext(input, "evidence-recorder")));
