// Tools from outside codeneym: the registry (plugins/codeneym/integrations/*.md) and what Claude Code's own
// files say is installed here. Read-only and local. Names only: addresses, arguments and values are never kept.

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { type FmValue, parseFrontmatter } from "./frontmatter.ts";
import { readJson } from "./fsx.ts";
import { samePlace } from "./paths.ts";

export const INTEGRATION_CLASSES = ["core", "conditional", "optional"] as const;

export interface Integration {
  name: string;
  class: string;
  purpose: string;
  /** Names its server goes by. */
  servers: string[];
  /** Skills and agents that may use it. */
  usedBy: string[];
  fallback: string;
}

const str = (v: FmValue | undefined) => (typeof v === "string" ? v : "");
const list = (v: FmValue | undefined) =>
  Array.isArray(v) ? v.map(String).filter(Boolean) : typeof v === "string" && v ? [v] : [];

export function readRegistry(pluginRoot: string): Integration[] {
  const dir = join(pluginRoot, "integrations");
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith(".md"))
    .sort()
    .map((f) => {
      const d = parseFrontmatter(readFileSync(join(dir, f), "utf8")).data;
      return {
        name: str(d.name) || f.replace(/\.md$/, ""),
        class: str(d.class),
        purpose: str(d.purpose),
        servers: list(d.servers),
        usedBy: list(d.used_by),
        fallback: str(d.fallback),
      };
    });
}

export interface Server {
  name: string;
  /** Where it comes from, for people. */
  from: string;
  /** How its tools are called in a session. */
  tools: string;
  on: boolean;
}

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Obj) : {});
const strings = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
const load = (path: string): Obj => obj(readJson(path));
/** A name from another plugin or a settings file: one short line. */
const clean = (s: string) =>
  s
    .replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, " ")
    .trim()
    .slice(0, 60);
const toolName = (s: string) => clean(s).replace(/[^\w-]/g, "_");

const configDir = (env: NodeJS.ProcessEnv) => env.CLAUDE_CONFIG_DIR || join(homedir(), ".claude");

interface Installed {
  /** `name@marketplace` */
  id: string;
  name: string;
  path: string;
  on: boolean;
}

function installedPlugins(project: string, env: NodeJS.ProcessEnv): Installed[] {
  const dir = configDir(env);
  // Later files win, as in Claude Code. Managed settings aren't read.
  const enabled = Object.assign(
    {},
    ...[
      join(dir, "settings.json"),
      join(project, ".claude", "settings.json"),
      join(project, ".claude", "settings.local.json"),
    ].map((f) => obj(load(f).enabledPlugins)),
  ) as Obj;
  const out: Installed[] = [];
  for (const [id, v] of Object.entries(obj(load(join(dir, "plugins", "installed_plugins.json")).plugins))) {
    const entry = (Array.isArray(v) ? v : [v])
      .map(obj)
      .find(
        (e) =>
          typeof e.installPath === "string" &&
          (typeof e.projectPath !== "string" || samePlace(e.projectPath, project)),
      );
    if (entry)
      out.push({ id, name: id.split("@")[0]!, path: entry.installPath as string, on: enabled[id] === true });
  }
  return out;
}

/** Server names a plugin brings: `.mcp.json` with or without the outer key, or its manifest. */
function pluginServers(path: string): string[] {
  const file = load(join(path, ".mcp.json"));
  const own = obj(load(join(path, ".claude-plugin", "plugin.json")).mcpServers);
  const inFile = "mcpServers" in file ? obj(file.mcpServers) : file;
  return [...new Set([...Object.keys(inFile), ...Object.keys(own)])];
}

/** Every MCP server Claude Code's files name for this project. Whether one answers can't be seen here. */
export function findServers(project: string, env: NodeJS.ProcessEnv = process.env): Server[] {
  const out: Server[] = [];
  const global = load(
    env.CLAUDE_CONFIG_DIR ? join(env.CLAUDE_CONFIG_DIR, ".claude.json") : join(homedir(), ".claude.json"),
  );
  const here = obj(
    Object.entries(obj(global.projects)).find(([dir]) => {
      try {
        return samePlace(dir, project);
      } catch {
        return false;
      }
    })?.[1],
  );
  const off = new Set([...strings(here.disabledMcpServers), ...strings(here.disabledMcpjsonServers)]);
  for (const p of installedPlugins(project, env))
    for (const s of pluginServers(p.path))
      out.push({
        name: s,
        from: `plugin ${clean(p.id)}`,
        tools: `mcp__plugin_${toolName(p.name)}_${toolName(s)}__*`,
        on: p.on && !off.has(`plugin:${p.name}:${s}`),
      });
  const direct = (servers: unknown, from: string) => {
    for (const s of Object.keys(obj(servers)))
      out.push({ name: s, from, tools: `mcp__${toolName(s)}__*`, on: !off.has(s) });
  };
  direct(global.mcpServers, "your own servers");
  direct(here.mcpServers, "your own servers for this folder");
  direct(load(join(project, ".mcp.json")).mcpServers, "the project's .mcp.json");
  return out;
}

export interface State {
  state: "configured" | "off" | "missing";
  /** The places it comes from: the active ones, or those switched off when none is active. */
  sources: Server[];
}

export function stateOf(entry: Integration, servers: readonly Server[]): State {
  const names = new Set(entry.servers.map((s) => s.toLowerCase()));
  const all = servers.filter((s) => names.has(s.name.toLowerCase()));
  const on = all.filter((s) => s.on);
  return { state: on.length ? "configured" : all.length ? "off" : "missing", sources: on.length ? on : all };
}

export interface OtherPlugin {
  id: string;
  name: string;
  skills: number;
  agents: number;
  hooks: string[];
  /** codeneym skills whose job names in this plugin suggest. */
  similar: string[];
}

const SIMILAR: [string, RegExp][] = [
  ["audit", /secur|audit/],
  ["build", /implement|feature-dev/],
  ["debug", /debug/],
  ["define", /brainstorm|requirement|\bspec/],
  ["orchestrate", /orchestrat|parallel-agents|subagent-driven/],
  ["plan", /\bplans?\b|architect/],
  ["release", /releas|finishing-a/],
  ["research", /research/],
  ["review", /review/],
  ["test-first", /tdd|test-driven/],
  ["verify", /verif/],
];

/** Active plugins other than codeneym's own, with what they bring. */
export function otherPlugins(project: string, env: NodeJS.ProcessEnv = process.env): OtherPlugin[] {
  const names = (dir: string) => {
    try {
      return readdirSync(dir).map((f) => f.replace(/\.md$/, "").toLowerCase());
    } catch {
      return [];
    }
  };
  return installedPlugins(project, env)
    .filter((p) => p.on && !/^codeneym(-guard)?$/.test(p.name))
    .map((p) => {
      const skills = [...names(join(p.path, "skills")), ...names(join(p.path, "commands"))];
      const agents = names(join(p.path, "agents"));
      const events = Object.keys(obj(load(join(p.path, "hooks", "hooks.json")).hooks));
      return {
        id: clean(p.id),
        name: clean(p.name),
        skills: skills.length,
        agents: agents.length,
        hooks: events.filter((e) => /^[A-Z][A-Za-z]{2,30}$/.test(e)),
        similar: SIMILAR.filter(([, re]) => [...skills, ...agents].some((n) => re.test(n))).map(([s]) => s),
      };
    });
}

export function describeIntegrations(
  pluginRoot: string,
  project: string,
  env: NodeJS.ProcessEnv = process.env,
): { text: string; integrations: (Integration & State)[]; plugins: OtherPlugin[] } {
  const servers = findServers(project, env);
  const integrations = readRegistry(pluginRoot).map((x) => ({ ...x, ...stateOf(x, servers) }));
  const plugins = otherPlugins(project, env);
  const count = (n: number, what: string) => (n ? `${n} ${what}${n === 1 ? "" : "s"}` : "");
  const lines = ["Integrations (configured doesn't mean connected: only your list of tools shows that)"];
  for (const x of integrations) {
    const where = x.sources.map((s) => `${s.tools} from ${s.from}`).join("; ");
    const says =
      x.state === "missing"
        ? `not found. Without it: ${x.fallback}`
        : x.state === "off"
          ? `switched off (${x.sources.map((s) => s.from).join("; ")}). Only the user switches it on. Without it: ${x.fallback}`
          : x.sources.length > 1
            ? `there ${x.sources.length} times, use the first: ${where}`
            : `configured: ${where}`;
    lines.push(`  ${x.name} (${x.class}): ${says}`);
  }
  lines.push("Other active plugins");
  for (const p of plugins) {
    const has = [
      count(p.skills, "skill"),
      count(p.agents, "agent"),
      p.hooks.length ? `hooks on ${p.hooks.join(", ")}` : "",
    ];
    lines.push(
      `  ${p.id}: ${has.filter(Boolean).join(", ") || "no skills, agents or hooks"}${p.similar.length ? ` · similar to codeneym's ${p.similar.join(", ")}` : ""}`,
    );
  }
  if (!plugins.length) lines.push("  none");
  lines.push("For one job use one of two similar skills, not both; what the user named goes first.");
  return { text: lines.join("\n"), integrations, plugins };
}
