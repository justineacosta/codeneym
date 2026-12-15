import { runHook } from "../../lib/hook-io.ts";
import { makeContext } from "../common.ts";
import { handleSessionStart } from "../session-digest.ts";

await runHook((input) => handleSessionStart(input, makeContext(input, "session-digest")));
