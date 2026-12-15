// Context budgets (SKILL_ARCHITECTURE §7, ARCHITECTURE §8): listing ≤ 2,400 chars for model-invocable
// descriptions, agent descriptions, digest ≤ 600 tokens (worst case built from a maximal config).

import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { makeContext } from "../src/hooks/common.ts";
import { buildDigest } from "../src/hooks/session-digest.ts";
import { AGENTS, METHODOLOGY } from "./lib/catalog.ts";
import { estimateTokens, parseFrontmatter } from "./lib/frontmatter.ts";

const errors: string[] = [];
let listing = 0;
for (const s of METHODOLOGY) {
  try {
    const fm = parseFrontmatter(readFileSync(`plugins/codeneym/skills/${s}/SKILL.md`, "utf8"));
    listing += String(fm.data.description ?? "").length + String(fm.data.when_to_use ?? "").length;
  } catch {
    errors.push(`cannot read skill ${s}`);
  }
}
let agentChars = 0;
for (const a of AGENTS) {
  try {
    agentChars += String(
      parseFrontmatter(readFileSync(`plugins/codeneym/agents/${a}.md`, "utf8")).data.description ?? "",
    ).length;
  } catch {
    errors.push(`cannot read agent ${a}`);
  }
}
if (listing > 2400) errors.push(`model-invocable skill listing ${listing} chars > 2,400`);

// Worst-case digest: maximal valid config + an active work item with long strings.
const project = mkdtempSync(join(tmpdir(), "cn-ctx-"));
mkdirSync(join(project, ".git"));
mkdirSync(join(project, ".codeneym", "run", "w"), { recursive: true });
writeFileSync(
  join(project, ".codeneym", "config.json"),
  JSON.stringify({
    version: 1,
    enforcement: { floor: "enforce" },
    verify: { commands: Array(50).fill("x".repeat(200)) },
  }),
);
writeFileSync(
  join(project, ".codeneym", "run", "w", "state.json"),
  JSON.stringify({
    schema: "codeneym.work/1",
    id: "w",
    title: "t".repeat(200),
    track: "full",
    phase: "build",
    status: "active",
    artifacts: {},
    tasks: { total: 9, done: [1] },
    createdAt: "",
    updatedAt: "z",
  }),
);
const digest = buildDigest(
  makeContext({ cwd: project, session_id: "x" }, "check", { CLAUDE_PROJECT_DIR: project }),
  "3 code edit(s) since the last passing check",
);
const digestTokens = Math.ceil(digest.length / 4);
if (digestTokens > 600) errors.push(`digest ~${digestTokens} tokens > 600`);

const summary = `listing ${listing}/2400 chars · agent descriptions ${agentChars} chars · worst-case digest ${digest.length} chars (~${digestTokens} tokens, ~${estimateTokens(digest)} conservative)`;
if (errors.length) {
  console.error(`check-context: ${errors.length} error(s)\n  ${errors.join("\n  ")}\n  ${summary}`);
  process.exitCode = 1;
} else console.log(`check-context: OK (${summary})`);
