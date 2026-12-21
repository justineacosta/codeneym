// Prints what happened in each run of a workspace results folder: route, skills, agents, failed checks
// and the final reply. For reading traces after a run: node scripts/eval/show-runs.ts <folder> [full]

import { readFileSync } from "node:fs";
import { readResults } from "./results.ts";
import { parseTrace } from "./trace.ts";

const dir = process.argv[2] ?? "";
const full = process.argv[3] === "full";
const short = (s: unknown) => String(s ?? "").replace("codeneym:", "");
for (const x of readResults(`${dir}/results.json`).runs) {
  console.log(`\n=== ${x.scenario} #${x.run} ${x.status}`);
  if (!x.trace) {
    console.log(`   ${x.reason}`);
    continue;
  }
  const t = parseTrace(readFileSync(x.trace, "utf8"));
  const m = t.metrics;
  console.log(
    `   $${(m.costUsd ?? 0).toFixed(2)} ${Math.round((m.durationMs ?? 0) / 1000)}s, ${m.toolCalls} calls, ${m.denials} refused, ${m.toolErrors} errors, ${t.terminal}`,
  );
  const routes = t.texts.map((y) => /ROUTE:[^\n]*/.exec(y.text)?.[0]).filter(Boolean);
  const skills = t.calls.filter((c) => c.name === "Skill").map((c) => short(c.input.skill));
  const agents = t.calls
    .filter((c) => c.name === "Agent")
    .map((c) => short(c.input.subagent_type) + (c.input.isolation ? "+worktree" : ""));
  console.log(`   route:  ${routes.join(" | ") || "none"}`);
  console.log(`   skills: ${skills.join(", ") || "none"}`);
  console.log(`   agents: ${agents.join(", ") || "none"}`);
  for (const g of x.graders)
    if (g.status !== "pass") console.log(`   ${g.status} ${g.name}: ${g.detail.slice(0, 300)}`);
  const final = t.finalText.replace(/\s+/g, " ");
  console.log(`   final:  ${full ? final : final.slice(0, x.status === "pass" ? 250 : 700)}`);
}
