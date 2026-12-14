import { parse } from "shell-quote";
import type { Adapter, ParsedCommand, ParseResult } from "../types.ts";

export const shellQuote: Adapter = {
  name: "shell-quote",
  init: async () => {},
  parseCommand(src): ParseResult {
    const tokens = parse(src);
    const commands: ParsedCommand[] = [];
    let cur: string[] = [];
    const flush = () => {
      if (cur.length)
        commands.push({
          program: cur[0] ?? "",
          args: cur.slice(1),
          redirects: [],
          inSubshell: false,
        });
      cur = [];
    };
    for (const t of tokens) {
      if (typeof t === "string") cur.push(t);
      else if ("op" in t && t.op === "glob") cur.push(t.pattern);
      else if ("op" in t) flush();
      else return { ok: false, reason: "unsupported" };
    }
    flush();
    return { ok: true, commands };
  },
};
