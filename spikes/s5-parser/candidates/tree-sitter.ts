import { createRequire } from "node:module";
import { Language, type Node, Parser } from "web-tree-sitter";
import type { Adapter, ParsedCommand, ParseResult } from "../types.ts";

const require = createRequire(import.meta.url);
let parser: Parser;

const unquote = (t: string) => t.replace(/^(['"])([\s\S]*)\1$/, "$2");

function walk(n: Node, out: ParsedCommand[], sub: boolean): void {
  if (n.type === "command") {
    const name = n.childForFieldName("name");
    const args = n.namedChildren
      .filter((c) => c && c !== name && c.type !== "variable_assignment")
      .map((c) => unquote(c!.text));
    out.push({ program: unquote(name?.text ?? ""), args, redirects: [], inSubshell: sub });
  }
  const isSub =
    n.type === "command_substitution" || n.type === "subshell" || n.type === "process_substitution";
  for (const c of n.namedChildren) if (c) walk(c, out, sub || isSub);
}

export const treeSitter: Adapter = {
  name: "tree-sitter-bash",
  async init() {
    // Shipped bundles carry both .wasm files next to themselves; dev runs resolve from node_modules.
    const local = (f: string) => new URL(`./${f}`, import.meta.url);
    const { existsSync } = await import("node:fs");
    const { fileURLToPath } = await import("node:url");
    const pick = (f: string, dev: string) =>
      existsSync(fileURLToPath(local(f))) ? fileURLToPath(local(f)) : require.resolve(dev);
    await Parser.init({
      locateFile: () => pick("web-tree-sitter.wasm", "web-tree-sitter/web-tree-sitter.wasm"),
    });
    parser = new Parser();
    parser.setLanguage(
      await Language.load(pick("tree-sitter-bash.wasm", "tree-sitter-bash/tree-sitter-bash.wasm")),
    );
  },
  parseCommand(src): ParseResult {
    const tree = parser.parse(src);
    if (!tree || tree.rootNode.hasError) return { ok: false, reason: "syntax" };
    const commands: ParsedCommand[] = [];
    walk(tree.rootNode, commands, false);
    return { ok: true, commands };
  },
};
