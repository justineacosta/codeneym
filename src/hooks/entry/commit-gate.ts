import { runHook } from "../../lib/hook-io.ts";
import { handleCommit } from "../commit-gate.ts";
import { makeContext } from "../common.ts";

await runHook((input) => handleCommit(input, makeContext(input, "commit-gate")));
