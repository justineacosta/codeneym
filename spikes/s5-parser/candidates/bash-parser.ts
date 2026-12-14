import parse from "bash-parser";
import type { Adapter, ParsedCommand, ParseResult } from "../types.ts";

type Node = { type?: string; text?: string; [k: string]: unknown };

function walk(n: unknown, out: ParsedCommand[], sub: boolean): void {
  if (!n || typeof n !== "object") return;
  if (Array.isArray(n)) {
    for (const c of n) walk(c, out, sub);
    return;
  }
  const node = n as Node;
  if (node.type === "Command" && node.name) {
    const suffix = ((node.suffix as Node[]) ?? [])
      .filter((s) => s.type === "Word")
      .map((s) => String(s.text));
    out.push({
      program: String((node.name as Node).text),
      args: suffix,
      redirects: [],
      inSubshell: sub,
    });
  }
  const isSub = node.type === "Subshell" || node.type === "CommandExpansion";
  for (const [k, v] of Object.entries(node)) if (k !== "type") walk(v, out, sub || isSub);
}

export const bashParser: Adapter = {
  name: "bash-parser",
  init: async () => {},
  parseCommand(src): ParseResult {
    try {
      const commands: ParsedCommand[] = [];
      walk(parse(src), commands, false);
      return { ok: true, commands };
    } catch {
      return { ok: false, reason: "unsupported" };
    }
  },
};
