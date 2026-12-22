// Re-export: the parser moved to src/lib so the CLI can read task contracts and playbooks.
export * from "../../src/lib/frontmatter.ts";

/**
 * Unquoted values that strict YAML refuses or cuts off, though our own lenient parser accepts them:
 * `: ` inside the text, ` #` (a comment), or a reserved first character.
 */
export function yamlProblems(text: string): string[] {
  const src = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const block = /^---\n([\s\S]*?)\n---/.exec(src)?.[1];
  if (block === undefined) return [];
  const out: string[] = [];
  let folded = -1;
  block.split("\n").forEach((line, i) => {
    const indent = line.length - line.trimStart().length;
    if (folded >= 0 && (indent > folded || !line.trim())) return;
    folded = -1;
    const m = /^\s*(?:- )?([A-Za-z_][\w-]*):\s+(.*?)\s*$/.exec(line);
    if (!m) return;
    const [, key, value] = m as unknown as [string, string, string];
    if (/^[|>]/.test(value)) folded = indent;
    if (!value || /^["'[{|>]/.test(value)) return;
    const why = /:(?:\s|$)/.test(value)
      ? 'has ": " in unquoted text'
      : /\s#/.test(value)
        ? 'has " #" in unquoted text'
        : /^[@`%&*!,?]/.test(value)
          ? "starts with a reserved character"
          : null;
    if (why) out.push(`line ${i + 2}: ${key} ${why}, which isn't valid YAML; use ";" or quote the value`);
  });
  return out;
}
