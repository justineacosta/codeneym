// Relative Markdown link checker for repo docs, plugin READMEs, references and templates.
// External URLs are not fetched (no network in checks).

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const ROOTS = [
  "README.md",
  "CONTRIBUTING.md",
  "SECURITY.md",
  "docs/user",
  "docs/contributing",
  "docs/architecture",
  "docs/orchestration",
  "docs/stage3",
  "docs/evals",
  "plugins",
  "evals/README.md",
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

for (const file of ROOTS.flatMap((r) => mdFiles(r))) {
  const text = readFileSync(file, "utf8").replace(/```[\s\S]*?```/g, "");
  for (const m of text.matchAll(/\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)) {
    const target = m[1]!;
    if (/^(https?:|mailto:|#)/.test(target) || target.includes("${")) continue;
    const path = decodeURIComponent(target.split("#")[0]!.split(":")[0]!);
    if (!path) continue;
    checked++;
    if (!existsSync(resolve(dirname(file), path))) errors.push(`${file}: broken link ${target}`);
  }
}

if (errors.length) {
  console.error(`check-links: ${errors.length} broken link(s)\n  ${errors.join("\n  ")}`);
  process.exitCode = 1;
} else console.log(`check-links: OK (${checked} relative links)`);
