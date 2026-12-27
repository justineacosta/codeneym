import { writeSync } from "node:fs";
import { CnError } from "../lib/errors.ts";
import { bool, parseArgs } from "./args.ts";
import { COMMANDS, helpText } from "./commands.ts";

function out(fd: 1 | 2, s: string): void {
  writeSync(fd, s.endsWith("\n") ? s : `${s}\n`);
}

export async function run(argv: readonly string[]): Promise<number> {
  let json = argv.includes("--json");
  try {
    const parsed = parseArgs(argv);
    json = bool(parsed, "json");
    const name = parsed.positionals[0];
    if (!name || name === "help" || bool(parsed, "help")) {
      out(1, helpText());
      return 0;
    }
    const cmd = COMMANDS[name];
    if (!cmd) throw new CnError("CN_ARG_UNKNOWN_COMMAND", name, 2);
    const r = await cmd(parsed);
    out(1, json ? JSON.stringify(r.json, null, 2) : r.text);
    return r.exit;
  } catch (err) {
    const e =
      err instanceof CnError ? err : new CnError("CN_INTERNAL", (err as Error)?.message ?? String(err), 2);
    if (json)
      out(
        1,
        JSON.stringify({ schema: "codeneym.error/1", ok: false, code: e.code, message: e.message }, null, 2),
      );
    out(2, e.line());
    return e.exitCode;
  }
}

process.exitCode = await run(process.argv.slice(2));
