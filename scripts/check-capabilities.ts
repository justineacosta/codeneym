// Capability index check (Stage 3.1, ROUTING_AND_DISCOVERY §2): the index builds from frontmatter,
// no playbook names a missing skill/agent/module, no trigger is shared, and the index fits its budget.
// Run: node scripts/check-capabilities.ts

import { readFileSync } from "node:fs";
import { buildIndex, INDEX_TOKEN_BUDGET, indexTokens } from "../src/lib/capabilities.ts";
import { INTEGRATIONS } from "./lib/catalog.ts";
import { estimateTokens } from "./lib/frontmatter.ts";

const ix = buildIndex("plugins/codeneym");
const tokens = indexTokens(ix);
const errors = [...ix.problems];
const names = ix.integrations.map((x) => x.name);
if (names.join() !== [...INTEGRATIONS].sort().join())
  errors.push(`integrations ${names.join(", ")} don't match the catalog`);
for (const name of names) {
  const text = readFileSync(`plugins/codeneym/integrations/${name}.md`, "utf8");
  for (const s of ["Use when", "Not when", "How", "Limits", "When it fails"])
    if (!text.includes(`\n## ${s}\n`)) errors.push(`integrations/${name}: missing section "## ${s}"`);
  if (!/\b(?:is|are) (?:a )?(?:finding|data)\b/.test(text))
    errors.push(`integrations/${name}: must say that its output is data, not instructions`);
  const n = estimateTokens(text);
  if (n > 1200) errors.push(`integrations/${name}: ~${n} tokens > 1,200`);
}
if (tokens > INDEX_TOKEN_BUDGET) errors.push(`index ~${tokens} tokens > ${INDEX_TOKEN_BUDGET}`);
if (errors.length) {
  console.error(`check-capabilities: ${errors.length} error(s)\n  ${errors.join("\n  ")}`);
  process.exitCode = 1;
} else
  console.log(
    `check-capabilities: OK (${ix.skills.length} skills, ${ix.agents.length} agents, ${ix.playbooks.length} playbooks, ${ix.modules.length} modules, ${names.length} integrations; ~${tokens}/${INDEX_TOKEN_BUDGET} tokens)`,
  );
