import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Ajv2020 } from "ajv/dist/2020.js";

export type Violation = { rule: string; file: string; message: string };
export type McpToolInfo = { server: string; name: string; inputSchema: object };

export const ENGINES_FLOOR = ">=2.1.346";
const LOCKFILES = [
  "package-lock.json",
  "npm-shrinkwrap.json",
  "pnpm-lock.yaml",
  "yarn.lock",
  "bun.lock",
  "bun.lockb",
];
const PATH_KEYS = [
  "skills",
  "commands",
  "agents",
  "hooks",
  "mcpServers",
  "lspServers",
  "outputStyles",
  "workflows",
];

function readJson(file: string): unknown {
  return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : undefined;
}

function pathValues(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap(pathValues);
  return [];
}

export function fileRules(dir: string): Violation[] {
  const v: Violation[] = [];
  const has = (p: string) => existsSync(join(dir, p));
  if (has("bin"))
    v.push({
      rule: "no-bin",
      file: "bin",
      message: "top-level bin/ blocks claude.ai/Cowork installs",
    });
  if (has("node_modules"))
    v.push({
      rule: "no-node-modules",
      file: "node_modules",
      message: "ship bundles, not node_modules",
    });
  if (has("package.json"))
    v.push({
      rule: "no-package-json",
      file: "package.json",
      message: "built plugins carry no package.json",
    });
  for (const l of LOCKFILES)
    if (has(l))
      v.push({ rule: "no-lockfile", file: l, message: "built plugins carry no lockfile" });
  if (has("CLAUDE.md"))
    v.push({
      rule: "no-claude-md",
      file: "CLAUDE.md",
      message: "plugin-root CLAUDE.md is never loaded",
    });
  return v;
}

export function manifestRules(dir: string): Violation[] {
  const file = ".claude-plugin/plugin.json";
  const m = readJson(join(dir, file)) as Record<string, unknown> | undefined;
  if (!m) return [];
  const v: Violation[] = [];
  if (typeof m.version !== "string")
    v.push({ rule: "version-set", file, message: "set version explicitly" });
  const engines = m.engines as Record<string, unknown> | undefined;
  if (engines?.["claude-code"] !== ENGINES_FLOOR)
    v.push({
      rule: "engines-floor",
      file,
      message: `engines.claude-code must be "${ENGINES_FLOOR}"`,
    });
  for (const key of PATH_KEYS) {
    for (const p of pathValues(m[key])) {
      if (p.split(/[\\/]/).includes(".."))
        v.push({ rule: "no-dotdot", file, message: `${key}: ${p}` });
      else if (!p.startsWith("./"))
        v.push({ rule: "paths-dot-slash", file, message: `${key}: ${p}` });
    }
  }
  return v;
}

type HookEntry = { type?: string; command?: string; args?: unknown[] };

export function hookRules(dir: string): Violation[] {
  const file = "hooks/hooks.json";
  const cfg = readJson(join(dir, file)) as
    | { hooks?: Record<string, Array<{ hooks?: HookEntry[] }>> }
    | undefined;
  const v: Violation[] = [];
  for (const groups of Object.values(cfg?.hooks ?? {})) {
    for (const group of groups) {
      for (const h of group.hooks ?? []) {
        if (h.type !== "command") continue;
        if (!Array.isArray(h.args)) {
          v.push({ rule: "exec-form-hooks", file, message: `shell-form hook: ${h.command}` });
          if (h.command?.includes("${user_config."))
            v.push({ rule: "no-user-config-in-shell", file, message: h.command });
        }
      }
    }
  }
  return v;
}

export function shellConfigRules(dir: string): Violation[] {
  const v: Violation[] = [];
  const monitorsFile = "monitors/monitors.json";
  const monitors = readJson(join(dir, monitorsFile));
  for (const m of Array.isArray(monitors) ? (monitors as Array<{ command?: string }>) : []) {
    if (m.command?.includes("${user_config."))
      v.push({ rule: "no-user-config-in-shell", file: monitorsFile, message: m.command });
  }
  const mcp = readJson(join(dir, ".mcp.json")) as
    | { mcpServers?: Record<string, { headersHelper?: string }> }
    | undefined;
  for (const [name, s] of Object.entries(mcp?.mcpServers ?? {})) {
    if (s.headersHelper?.includes("${user_config."))
      v.push({
        rule: "no-user-config-in-shell",
        file: ".mcp.json",
        message: `${name}.headersHelper`,
      });
  }
  return v;
}

export function mcpToolRules(pluginName: string, tools: McpToolInfo[]): Violation[] {
  const v: Violation[] = [];
  const ajv = new Ajv2020({ strict: false });
  for (const t of tools) {
    const full = `mcp__plugin_${pluginName}_${t.server}__${t.name}`;
    if (full.length > 128)
      v.push({
        rule: "mcp-name-length",
        file: ".mcp.json",
        message: `${full.length} chars: ${full}`,
      });
    try {
      ajv.compile(t.inputSchema);
    } catch (e) {
      v.push({
        rule: "mcp-schema-2020-12",
        file: ".mcp.json",
        message: `${t.name}: ${(e as Error).message}`,
      });
    }
  }
  return v;
}

export function listDir(dir: string): string[] {
  return existsSync(dir) ? readdirSync(dir) : [];
}
