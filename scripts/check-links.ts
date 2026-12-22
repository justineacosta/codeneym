// Relative Markdown link checker for repo docs, plugin READMEs, references and templates.
// External URLs are not fetched (no network in checks).

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const ROOTS = [
  "README.md",
  "CHANGELOG.md",
  "CONTRIBUTING.md",
  "docs",
  "reports",
  "plugins",
  "evals/README.md",
  "evals/REFERENCE.md",
  "evals/scenarios/README.md",
  "evals/calibration",
];
const errors: string[] = [];
let checked = 0;

function mdFiles(p: string, out: string[] = []): string[] {
  if (!existsSync(p)) return out;
  if (statSync(p).isFile()) {
    if (p.endsWith(".md")) out.push(p);
    return out;
  }
  for (const n of readdirSync(p)) {
    if (n === "node_modules" || n === "dist") continue;
    mdFiles(join(p, n), out);
  }
  return out;
}

/** GitHub's anchor for each heading, numbered when a heading repeats. */
function anchors(file: string): Set<string> {
  const seen = new Map<string, number>();
  const out = new Set<string>();
  for (const m of readFileSync(file, "utf8")
    .replace(/```[\s\S]*?```/g, "")
    .matchAll(/^#{1,6} +(.+?)\s*$/gm)) {
    const slug = m[1]!
      .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s_-]/gu, "")
      .replace(/\s/g, "-");
    const n = seen.get(slug) ?? 0;
    seen.set(slug, n + 1);
    out.add(n ? `${slug}-${n}` : slug);
  }
  return out;
}

for (const file of ROOTS.flatMap((r) => mdFiles(r))) {
  const text = readFileSync(file, "utf8").replace(/```[\s\S]*?```/g, "");
  for (const m of text.matchAll(/\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)) {
    const target = m[1]!;
    if (/^(https?:|mailto:)/.test(target) || target.includes("${")) continue;
    const path = decodeURIComponent(target.split("#")[0]!.split(":")[0]!);
    const to = path ? resolve(dirname(file), path) : file;
    checked++;
    if (!existsSync(to)) errors.push(`${file}: broken link ${target}`);
    else {
      const anchor = target.split("#")[1];
      if (anchor && to.endsWith(".md") && !anchors(to).has(decodeURIComponent(anchor)))
        errors.push(`${file}: no heading for ${target}`);
    }
  }
}

if (errors.length) {
  console.error(`check-links: ${errors.length} broken link(s)\n  ${errors.join("\n  ")}`);
  process.exitCode = 1;
} else console.log(`check-links: OK (${checked} relative links)`);
