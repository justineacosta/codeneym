// Summarise a `claude plugin eval --json` result: per case, the share of runs passing each grader in
// each arm, errored runs (counted separately: an errored run is NOT a pass even if graders "passed"),
// and cost. Usage: node scripts/summarize-evals.ts <result.json> [--md]

import { readFileSync } from "node:fs";

interface GraderResult {
  name: string;
  passed: boolean;
}
interface Run {
  score: number;
  error: string | null;
  costUsd: number;
  judgeCostUsd: number;
  graders: GraderResult[];
}
interface Case {
  name: string;
  dir: string;
  arms: Record<string, Run[]>;
}

const file = process.argv[2];
if (!file) {
  console.error("usage: node scripts/summarize-evals.ts <result.json> [--md]");
  process.exit(2);
}
const j = JSON.parse(readFileSync(file, "utf8")) as { claudeVersion: string; costUsd: number; cases: Case[] };
const rows: string[] = [];
let cost = 0;
for (const c of j.cases) {
  const skill = c.dir.replace(/\\/g, "/").split("/").slice(-2, -1)[0];
  const arms = Object.entries(c.arms);
  const cells = arms.map(([arm, runs]) => {
    const ok = runs.filter((r) => !r.error);
    for (const r of runs) cost += r.costUsd + r.judgeCostUsd;
    const names = [...new Set(runs.flatMap((r) => r.graders.map((g) => g.name)))];
    const per = names
      .map((n) => `${n} ${ok.filter((r) => r.graders.find((g) => g.name === n)?.passed).length}/${ok.length}`)
      .join(", ");
    const errs = runs.length - ok.length;
    return `${arm}: ${per}${errs ? ` (${errs} errored)` : ""}`;
  });
  rows.push(`| ${skill} | ${c.name} | ${cells.join(" · ")} |`);
}
console.log(`Claude Code ${j.claudeVersion} · ${j.cases.length} cases · cost $${cost.toFixed(2)}\n`);
console.log("| Skill | Case | Grader passes per arm (passing runs / runs without error) |\n|---|---|---|");
console.log(rows.join("\n"));
