// Agent linter (AGENT_ARCHITECTURE_AND_CATALOG §9, §13). Run: node scripts/check-agents.ts

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { AGENTS } from "./lib/catalog.ts";
import { estimateTokens, parseFrontmatter } from "./lib/frontmatter.ts";

const DIR = "plugins/codeneym/agents";
const errors: string[] = [];
const err = (m: string) => errors.push(m);

/** Both names a server's tools can have: from a plugin, or added by the user. */
const both = (server: string, tools: string[]) =>
  [`mcp__plugin_${server}_${server}__`, `mcp__${server}__`].flatMap((p) => tools.map((t) => p + t));
/** Browser tools that run code in the page, read local files, or show logins and request details. */
const REFUSED: Record<string, string[]> = {
  "browser-tester": both(
    "playwright",
    [
      "evaluate",
      "run_code",
      "run_code_unsafe",
      "file_upload",
      "drop",
      "network_request",
      "storage_state",
      "set_storage_state",
    ].map((t) => `browser_${t}`),
  ),
};

/** Approved least-privilege allowlists (§9). */
const TOOLS: Record<string, string[]> = {
  implementer: ["Read", "Grep", "Glob", "Edit", "Write", "NotebookEdit", "Bash", "PowerShell"],
  reviewer: ["Read", "Grep", "Glob"],
  "security-auditor": ["Read", "Grep", "Glob"],
  "plan-critic": ["Read", "Grep", "Glob"],
  verifier: ["Bash", "PowerShell", "Read", "Grep", "Glob"],
  researcher: [
    ...["Read", "Grep", "Glob", "WebFetch", "WebSearch", "ToolSearch"],
    ...both("context7", ["resolve-library-id", "query-docs"]),
  ],
  "browser-tester": ["Read", "Grep", "Glob", "ToolSearch", ...both("playwright", ["*"])],
  interrogator: ["Read", "Grep", "Glob", "Bash", "PowerShell"],
};
const MAX_TURNS: Record<string, number> = {
  implementer: 60,
  reviewer: 30,
  "security-auditor": 40,
  "plan-critic": 15,
  verifier: 20,
  researcher: 25,
  interrogator: 30,
  "browser-tester": 40,
};
const MODEL: Record<string, string> = { verifier: "haiku" };
const ALLOWED = new Set(["name", "description", "tools", "disallowedTools", "model", "maxTurns", "color"]);
const IGNORED_FOR_PLUGINS = ["hooks", "mcpServers", "permissionMode", "initialPrompt"];
const STATUS_RE = /DONE_WITH_CONCERNS|VERDICT:/;

const files = existsSync(DIR) ? readdirSync(DIR).filter((f) => f.endsWith(".md")) : [];
for (const a of AGENTS) if (!files.includes(`${a}.md`)) err(`missing agent ${a}`);
for (const f of files)
  if (!AGENTS.includes(f.replace(/\.md$/, ""))) err(`agent ${f} is not in the approved catalog`);

for (const f of files) {
  const name = f.replace(/\.md$/, "");
  const where = `agents/${f}`;
  const fm = parseFrontmatter(readFileSync(join(DIR, f), "utf8"));
  for (const e of fm.errors) err(`${where}: ${e}`);
  for (const k of Object.keys(fm.data)) {
    if (IGNORED_FOR_PLUGINS.includes(k)) err(`${where}: ${k} is ignored for plugin agents (F-14); remove it`);
    else if (!ALLOWED.has(k)) err(`${where}: unexpected frontmatter key ${k}`);
  }
  if (fm.data.name !== name) err(`${where}: name must be ${name}`);
  const desc = String(fm.data.description ?? "");
  if (!desc || desc.length > 200) err(`${where}: description required, ≤ 200 chars (has ${desc.length})`);
  const tools = String(fm.data.tools ?? "")
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);
  const want = TOOLS[name] ?? [];
  if (tools.join(",") !== want.join(","))
    err(`${where}: tools must be exactly ${want.join(", ")} (has ${tools.join(", ")})`);
  const refused = String(fm.data.disallowedTools ?? "")
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);
  if (refused.join(",") !== (REFUSED[name] ?? []).join(","))
    err(`${where}: disallowedTools must be exactly ${(REFUSED[name] ?? []).join(", ") || "absent"}`);
  if (tools.includes("Agent") || tools.includes("Task"))
    err(`${where}: agents must not have the Agent tool (depth 1)`);
  if (fm.data.maxTurns !== MAX_TURNS[name]) err(`${where}: maxTurns must be ${MAX_TURNS[name]}`);
  if ((fm.data.model ?? "inherit") !== (MODEL[name] ?? "inherit"))
    err(`${where}: model must be ${MODEL[name] ?? "inherit"}`);
  const t = estimateTokens(fm.body);
  if (t > 1200) err(`${where}: prompt ~${t} tokens > 1,200`);
  if (!STATUS_RE.test(fm.body) && !/\bDONE\b/.test(fm.body))
    err(`${where}: must define its status token output`);
  if (!/## Output/.test(fm.body)) err(`${where}: needs an "## Output" section (fixed report contract)`);
  if (
    ["reviewer", "security-auditor", "researcher", "plan-critic", "interrogator", "browser-tester"].includes(
      name,
    ) &&
    !/untrusted|as data/i.test(fm.body)
  )
    err(`${where}: must treat input as untrusted data`);
}

if (errors.length) {
  console.error(`check-agents: ${errors.length} error(s)\n  ${errors.join("\n  ")}`);
  process.exitCode = 1;
} else console.log(`check-agents: OK (${files.length} agents)`);
