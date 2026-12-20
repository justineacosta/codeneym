// Capability index check (Stage 3.1, ROUTING_AND_DISCOVERY §2): the index builds from frontmatter,
// no playbook names a missing skill/agent/module, no trigger is shared, and the index fits its budget.
// Run: node scripts/check-capabilities.ts

import { buildIndex, INDEX_TOKEN_BUDGET, indexTokens } from "../src/lib/capabilities.ts";

const ix = buildIndex("plugins/codeneym");
const tokens = indexTokens(ix);
const errors = [...ix.problems];
if (tokens > INDEX_TOKEN_BUDGET) errors.push(`index ~${tokens} tokens > ${INDEX_TOKEN_BUDGET}`);
if (errors.length) {
  console.error(`check-capabilities: ${errors.length} error(s)\n  ${errors.join("\n  ")}`);
  process.exitCode = 1;
} else
  console.log(
    `check-capabilities: OK (${ix.skills.length} skills, ${ix.agents.length} agents, ${ix.playbooks.length} playbooks, ${ix.modules.length} modules; ~${tokens}/${INDEX_TOKEN_BUDGET} tokens)`,
  );
