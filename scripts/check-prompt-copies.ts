import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Violation } from "./lib/contract-rules.ts";

export type PromptManifest = {
  copies: Array<{ source: string; target: string; section?: string }>;
};

const norm = (s: string) => s.replace(/\r\n/g, "\n").trim();

export function checkPromptCopies(root: string, manifest: PromptManifest): Violation[] {
  const v: Violation[] = [];
  for (const c of manifest.copies) {
    const source = norm(readFileSync(join(root, c.source), "utf8"));
    const target = readFileSync(join(root, c.target), "utf8").replace(/\r\n/g, "\n");
    let embedded = target;
    if (c.section) {
      const m = new RegExp(
        `<!-- prompt:${c.section} -->\\n([\\s\\S]*?)<!-- /prompt:${c.section} -->`,
      ).exec(target);
      embedded = m?.[1] ?? "";
    }
    if (norm(embedded) !== source)
      v.push({ rule: "prompt-copy-drift", file: c.target, message: `differs from ${c.source}` });
  }
  return v;
}

if (import.meta.main) {
  const manifest = JSON.parse(
    readFileSync("packages/prompts/manifest.json", "utf8"),
  ) as PromptManifest;
  const violations = checkPromptCopies(process.cwd(), manifest);
  for (const v of violations) console.log(`${v.rule} ${v.file}: ${v.message}`);
  process.exit(violations.length ? 1 : 0);
}
