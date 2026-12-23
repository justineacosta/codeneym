// Generates the skill, command and agent tables in docs/USER_GUIDE.md from skill and agent frontmatter, so the reference can't drift.
// Usage: node scripts/gen-command-reference.ts [--check]   (--check exits 1 if the file is stale)

import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { AGENTS, AUTO_START, COMMAND_ONLY, METHODOLOGY } from "./lib/catalog.ts";
import { parseFrontmatter } from "./lib/frontmatter.ts";

const SK = "plugins/codeneym/skills";
const fm = (p: string) => parseFrontmatter(readFileSync(p, "utf8")).data;
const esc = (s: unknown) => String(s ?? "").replace(/\|/g, "\\|");

const rows = (names: string[]) =>
  names
    .map((n) => {
      const d = fm(join(SK, n, "SKILL.md"));
      const hint = d["argument-hint"] ? ` \`${esc(d["argument-hint"])}\`` : "";
      const meta = (d.metadata ?? {}) as Record<string, unknown>;
      return `| \`/codeneym:${n}\`${hint} | ${esc(meta.phase)} | ${esc(d.description)} |`;
    })
    .join("\n");

/** An agent's tools for people: a server's name instead of every spelling of its tools. */
function shortTools(tools: string, refused: unknown): string {
  const names = tools.split(/,\s*/).map((t) => {
    const server = /^mcp__(?:plugin_[^_]+_)?([^_]+)__/.exec(t)?.[1];
    return server
      ? `${server[0]!.toUpperCase()}${server.slice(1)}${refused ? " (without some tools)" : ""}`
      : t;
  });
  return [...new Set(names)].join(", ");
}

const agentRows = AGENTS.map((a) => {
  const d = fm(join("plugins/codeneym/agents", `${a}.md`));
  return `| \`codeneym:${a}\` | ${esc(shortTools(String(d.tools ?? ""), d.disallowedTools))} | ${esc(d.model ?? "inherit")} | ${esc(d.description)} |`;
}).join("\n");

const workflows = readdirSync("plugins/codeneym/workflows")
  .map((f) => `- \`/codeneym:${f.replace(/\.js$/, "")}\``)
  .join("\n");

const START = "<!-- generated:commands -->";
const END = "<!-- /generated:commands -->";
const target = "docs/USER_GUIDE.md";
const guide = readFileSync(target, "utf8").replaceAll("\r\n", "\n");
const [head, rest] = guide.split(START);
const tail = rest?.split(END)[1];
if (tail === undefined) throw new Error(`${target} lost its generated markers`);

const out = `${head}${START}
<!-- From skill and agent frontmatter: change it there, then run pnpm gen:commands. -->

### Skills Claude starts by itself

You can also type them.

| Skill | Phase | When it's used |
|---|---|---|
${rows(AUTO_START)}

### Ways of working: when you type them

| Command | Phase | When to use it |
|---|---|---|
${rows(METHODOLOGY.filter((s) => !AUTO_START.includes(s)))}

### Other commands

| Command | Phase | What it does |
|---|---|---|
${rows(COMMAND_ONLY)}

### Agents

| Agent | Tools it may use | Model | Role |
|---|---|---|---|
${agentRows}

### Claude Code workflow

${workflows}: four review lenses side by side, started by \`/codeneym:review\` in the full track.

${END}${tail}`;

if (process.argv.includes("--check")) {
  if (guide !== out) {
    console.error(`${target} is stale: run pnpm gen:commands`);
    process.exitCode = 1;
  } else console.log(`${target} is current`);
} else {
  writeFileSync(target, out);
  console.log(`wrote ${target}`);
}
