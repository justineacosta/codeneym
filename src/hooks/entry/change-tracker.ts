import { runHook } from "../../lib/hook-io.ts";
import { handleChange } from "../change-tracker.ts";
import { makeContext } from "../common.ts";

await runHook((input) => handleChange(input, makeContext(input, "change-tracker")));
