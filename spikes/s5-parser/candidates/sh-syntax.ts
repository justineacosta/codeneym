import { parse } from "sh-syntax";
import type { Adapter, ParsedCommand, ParseResult } from "../types.ts";

type Node = { type?: string; [k: string]: unknown };

function wordText(w: Node, out: ParsedCommand[], sub: boolean): string {
  return ((w.parts as Node[]) ?? [])
    .map((p) => {
      if (p.type === "Lit" || p.type === "SglQuoted") return String(p.value ?? "");
      if (p.type === "DblQuoted") return wordText(p, out, sub);
      if (p.type === "CmdSubst" || p.type === "ProcSubst") {
        walk(p, out, true);
        return "$(…)";
      }
      if (p.type === "ParamExp") return "$VAR";
      return "";
    })
    .join("");
}

function walk(n: unknown, out: ParsedCommand[], sub: boolean): void {
  if (!n || typeof n !== "object") return;
  if (Array.isArray(n)) {
    for (const c of n) walk(c, out, sub);
    return;
  }
  const node = n as Node;
  if (node.type === "CallExpr" && Array.isArray(node.args) && node.args.length) {
    const words = (node.args as Node[]).map((w) => wordText(w, out, sub));
    out.push({ program: words[0] ?? "", args: words.slice(1), redirects: [], inSubshell: sub });
    return;
  }
  const isSub = node.type === "Subshell" || node.type === "CmdSubst" || node.type === "ProcSubst";
  for (const [k, v] of Object.entries(node)) if (k !== "type") walk(v, out, sub || isSub);
}

export const shSyntax: Adapter = {
  name: "sh-syntax",
  init: async () => {},
  async parseCommand(src): Promise<ParseResult> {
    try {
      const ast = await parse(src);
      const commands: ParsedCommand[] = [];
      walk(ast, commands, false);
      return { ok: true, commands };
    } catch {
      return { ok: false, reason: "syntax" };
    }
  },
};
