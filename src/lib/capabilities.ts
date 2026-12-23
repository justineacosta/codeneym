// Capability index (ORCHESTRATION_ROUTING_AND_DISCOVERY §2): built at runtime from the plugin's
// own frontmatter so routing never works from memory. Sources: skills/*/SKILL.md, agents/*.md,
// playbooks/*.md, orchestration/*.md, integrations/*.md. No network, no cache on disk.

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { estimateTokens, type FmValue, parseFrontmatter } from "./frontmatter.ts";
import { INTEGRATION_CLASSES, type Integration, readRegistry } from "./integrations.ts";

export const CAPABILITIES_SCHEMA = "codeneym.capabilities/1";
/** Budget for the compact index text `orchestrate` reads at Route (tokens, estimated). */
export const INDEX_TOKEN_BUDGET = 2000;
export const PARALLEL_MODES = ["none", "optional", "typical"] as const;
/** Claude Code built-in agent types a playbook may name. */
export const BUILTIN_AGENTS = ["Explore", "Plan", "general-purpose"];

export interface SkillCap {
  name: string;
  description: string;
  whenToUse: string;
  modelInvocable: boolean;
  phase: string;
}
export interface AgentCap {
  name: string;
  description: string;
  tools: string;
  model: string;
}
export interface PlaybookCap {
  name: string;
  summary: string;
  triggers: string[];
  antiTriggers: string[];
  minLevel: number;
  defaultTrack: string;
  skills: string[];
  agents: string[];
  modules: string[];
  parallel: string;
  next: string[];
}
export interface ModuleCap {
  name: string;
  purpose: string;
  readAt: string;
}

export interface CapabilityIndex {
  schema: typeof CAPABILITIES_SCHEMA;
  skills: SkillCap[];
  agents: AgentCap[];
  playbooks: PlaybookCap[];
  modules: ModuleCap[];
  integrations: Integration[];
  problems: string[];
}

function s(v: FmValue | undefined): string {
  return typeof v === "string" ? v : typeof v === "number" || typeof v === "boolean" ? String(v) : "";
}
function l(v: FmValue | undefined): string[] {
  if (Array.isArray(v)) return v.map(String).filter(Boolean);
  if (typeof v === "string" && v) return [v];
  return [];
}

function mdFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith(".md") && f !== "README.md")
    .sort();
}

export function buildIndex(pluginRoot: string): CapabilityIndex {
  const problems: string[] = [];
  const skills: SkillCap[] = [];
  const skillsDir = join(pluginRoot, "skills");
  if (existsSync(skillsDir))
    for (const d of readdirSync(skillsDir).sort()) {
      const f = join(skillsDir, d, "SKILL.md");
      if (!statSync(join(skillsDir, d)).isDirectory() || !existsSync(f)) continue;
      const fm = parseFrontmatter(readFileSync(f, "utf8"));
      for (const e of fm.errors) problems.push(`skills/${d}: ${e}`);
      const meta = (
        typeof fm.data.metadata === "object" && !Array.isArray(fm.data.metadata) ? fm.data.metadata : {}
      ) as Record<string, unknown>;
      skills.push({
        name: s(fm.data.name) || d,
        description: s(fm.data.description),
        whenToUse: s(fm.data.when_to_use),
        modelInvocable: fm.data["disable-model-invocation"] !== true,
        phase: typeof meta.phase === "string" ? meta.phase : "",
      });
    }
  const agents: AgentCap[] = [];
  for (const f of mdFiles(join(pluginRoot, "agents"))) {
    const fm = parseFrontmatter(readFileSync(join(pluginRoot, "agents", f), "utf8"));
    for (const e of fm.errors) problems.push(`agents/${f}: ${e}`);
    agents.push({
      name: s(fm.data.name) || f.replace(/\.md$/, ""),
      description: s(fm.data.description),
      tools: s(fm.data.tools),
      model: s(fm.data.model) || "inherit",
    });
  }
  const playbooks: PlaybookCap[] = [];
  for (const f of mdFiles(join(pluginRoot, "playbooks"))) {
    const fm = parseFrontmatter(readFileSync(join(pluginRoot, "playbooks", f), "utf8"));
    for (const e of fm.errors) problems.push(`playbooks/${f}: ${e}`);
    const d = fm.data;
    playbooks.push({
      name: s(d.name) || f.replace(/\.md$/, ""),
      summary: s(d.summary),
      triggers: l(d.triggers),
      antiTriggers: l(d.anti_triggers),
      minLevel: Number(d.min_level ?? 0),
      defaultTrack: s(d.default_track),
      skills: l(d.skills),
      agents: l(d.agents),
      modules: l(d.modules),
      parallel: s(d.parallel) || "none",
      next: l(d.next),
    });
  }
  const modules: ModuleCap[] = [];
  for (const f of mdFiles(join(pluginRoot, "orchestration"))) {
    const fm = parseFrontmatter(readFileSync(join(pluginRoot, "orchestration", f), "utf8"));
    for (const e of fm.errors) problems.push(`orchestration/${f}: ${e}`);
    modules.push({
      name: s(fm.data.name) || f.replace(/\.md$/, ""),
      purpose: s(fm.data.purpose),
      readAt: s(fm.data.read_at),
    });
  }
  const index: CapabilityIndex = {
    schema: CAPABILITIES_SCHEMA,
    skills,
    agents,
    playbooks,
    modules,
    integrations: readRegistry(pluginRoot),
    problems,
  };
  problems.push(...crossCheck(index));
  return index;
}

function norm(t: string): string {
  return t.toLowerCase().replace(/\s+/g, " ").trim();
}

/** Dangling names, duplicate triggers and bad enums. */
export function crossCheck(ix: Omit<CapabilityIndex, "problems" | "schema">): string[] {
  const out: string[] = [];
  const skillNames = new Set(ix.skills.map((x) => x.name));
  const agentNames = new Set([...ix.agents.map((x) => x.name), ...BUILTIN_AGENTS]);
  const playbookNames = new Set(ix.playbooks.map((x) => x.name));
  const moduleNames = new Set(ix.modules.map((x) => x.name));
  const triggerOwner = new Map<string, string>();
  for (const p of ix.playbooks) {
    const where = `playbooks/${p.name}`;
    if (!p.summary) out.push(`${where}: summary is required`);
    if (p.triggers.length === 0) out.push(`${where}: at least one trigger is required`);
    if (!Number.isInteger(p.minLevel) || p.minLevel < 0 || p.minLevel > 4)
      out.push(`${where}: min_level must be 0–4`);
    if (!(PARALLEL_MODES as readonly string[]).includes(p.parallel))
      out.push(`${where}: parallel must be ${PARALLEL_MODES.join(" | ")}`);
    for (const k of p.skills) if (!skillNames.has(k)) out.push(`${where}: names unknown skill ${k}`);
    for (const a of p.agents) if (!agentNames.has(a)) out.push(`${where}: names unknown agent ${a}`);
    for (const m of p.modules) if (!moduleNames.has(m)) out.push(`${where}: names unknown module ${m}`);
    for (const n of p.next) {
      if (!playbookNames.has(n)) out.push(`${where}: next names unknown playbook ${n}`);
      if (n === p.name) out.push(`${where}: next cannot name itself`);
    }
    for (const t of p.triggers) {
      const k = norm(t);
      const prev = triggerOwner.get(k);
      if (prev && prev !== p.name) out.push(`trigger "${t}" is used by both ${prev} and ${p.name}`);
      else triggerOwner.set(k, p.name);
    }
    for (const t of p.antiTriggers)
      if (p.triggers.some((x) => norm(x) === norm(t)))
        out.push(`${where}: "${t}" is both a trigger and an anti-trigger`);
  }
  for (const x of ix.integrations) {
    const where = `integrations/${x.name}`;
    if (!x.purpose || !x.fallback || !x.servers.length)
      out.push(`${where}: purpose, servers and fallback are required`);
    if (!(INTEGRATION_CLASSES as readonly string[]).includes(x.class))
      out.push(`${where}: class must be ${INTEGRATION_CLASSES.join(" | ")}`);
    for (const u of x.usedBy)
      if (!skillNames.has(u) && !agentNames.has(u)) out.push(`${where}: used_by names unknown ${u}`);
  }
  for (const m of ix.modules) if (!m.purpose) out.push(`orchestration/${m.name}: purpose is required`);
  return out;
}

function trimTo(t: string, n: number): string {
  return t.length <= n ? t : `${t.slice(0, n - 1).trimEnd()}…`;
}

/** What an agent may do, in a few words instead of its tool list. */
function rights(tools: string): string {
  if (!tools) return "all tools";
  const can = [
    /\b(?:Edit|Write)\b/.test(tools) ? "edit" : "",
    /\b(?:Bash|PowerShell)\b/.test(tools) ? "shell" : "",
    /\bWeb(?:Fetch|Search)\b/.test(tools) ? "web" : "",
    /context7/.test(tools) ? "docs" : "",
    /playwright/.test(tools) ? "browser" : "",
  ].filter(Boolean);
  return [...(can.includes("edit") ? [] : ["read"]), ...can].join(", ");
}

/** Compact text form for the coordinator (one line per capability). */
export function renderIndex(ix: CapabilityIndex): string {
  const lines: string[] = [
    "# codeneym capability index (generated; do not route from memory)",
    "",
    "## Playbooks",
  ];
  for (const p of ix.playbooks)
    lines.push(
      `- ${p.name} (L${p.minLevel}+, ${p.defaultTrack || "standard"}, parallel ${p.parallel}): ${p.summary} Triggers: ${p.triggers.join("; ")}.${p.antiTriggers.length ? ` Not for: ${p.antiTriggers.join("; ")}.` : ""}`,
    );
  const model = ix.skills.filter((k) => k.modelInvocable);
  // Ways of working say when to use them; their names are enough here, the playbooks name them step by step.
  const working = ix.skills.filter((k) => !k.modelInvocable && k.whenToUse);
  const command = ix.skills.filter((k) => !k.modelInvocable && !k.whenToUse);
  lines.push(
    "",
    "## Skills",
    `- Model-invocable (Skill tool; see your skill list): ${model.map((k) => k.name).join(", ")}`,
    ...(working.length
      ? [
          `- Ways of working (read skills/<name>/SKILL.md and follow it): ${working.map((k) => k.name).join(", ")}`,
        ]
      : []),
    "- Command-only (the same, or ask the user to run /codeneym:<name>):",
  );
  for (const k of command) lines.push(`  - ${k.name}: ${trimTo(k.description, 52)}`);
  lines.push("", "## Agents (subagent_type codeneym:<name>)");
  for (const a of ix.agents) lines.push(`- ${a.name} [${rights(a.tools)}]: ${trimTo(a.description, 56)}`);
  if (ix.integrations.length) {
    lines.push("", "## Integrations (optional; orchestration/integrations.md)");
    for (const x of ix.integrations) lines.push(`- ${x.name} (${x.class}): ${trimTo(x.purpose, 72)}`);
  }
  lines.push("", "## Modules (read orchestration/<name>.md at the phase given)");
  for (const m of ix.modules)
    lines.push(`- ${m.name} (${m.readAt || "as needed"}): ${trimTo(m.purpose, 48)}`);
  return lines.join("\n");
}

export function indexTokens(ix: CapabilityIndex): number {
  return estimateTokens(renderIndex(ix));
}
