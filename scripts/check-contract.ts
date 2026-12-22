// Plugin contract checker (PROJECT_STRUCTURE §3, HOOKS design §2.1): marketplace, manifests,
// hooks.json, forbidden files, workflow API usage. Complements `claude plugin validate`.

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const errors: string[] = [];
const err = (m: string) => errors.push(m);
const readJson = (p: string): Record<string, unknown> | null => {
  try {
    return JSON.parse(readFileSync(p, "utf8"));
  } catch (e) {
    err(`${p}: invalid JSON (${(e as Error).message})`);
    return null;
  }
};

const KEBAB = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const SEMVER = /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/;
const HOOK_EVENTS = new Set([
  "SessionStart",
  "PreToolUse",
  "PostToolUse",
  "PostToolUseFailure",
  "Stop",
  "SubagentStop",
  "UserPromptSubmit",
]);
const PLUGIN_KEYS = new Set([
  "$schema",
  "name",
  "displayName",
  "version",
  "description",
  "author",
  "homepage",
  "repository",
  "license",
  "keywords",
  "metadata",
  "engines",
  "userConfig",
  "dependencies",
  "defaultEnabled",
]);
const OPTION_KEYS = new Set([
  "type",
  "title",
  "description",
  "required",
  "default",
  "options",
  "multiple",
  "sensitive",
  "min",
  "max",
]);
const FORBIDDEN_IN_PLUGIN = [
  "package.json",
  "package-lock.json",
  "pnpm-lock.yaml",
  "yarn.lock",
  "bun.lockb",
  "CLAUDE.md",
  ".mcp.json",
  "node_modules",
];

function walk(dir: string, out: string[] = []): string[] {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

// ---- marketplace ------------------------------------------------------------------------------
const mkt = readJson(".claude-plugin/marketplace.json");
const pluginDirs: string[] = [];
if (mkt) {
  if (mkt.name !== "codeneym") err("marketplace name must be codeneym");
  if (typeof (mkt.owner as { name?: unknown })?.name !== "string") err("marketplace owner.name required");
  const plugins = Array.isArray(mkt.plugins) ? (mkt.plugins as Record<string, unknown>[]) : [];
  if (plugins.length === 0) err("marketplace has no plugins");
  for (const p of plugins) {
    const src = p.source;
    if (typeof src !== "string" || !src.startsWith("./") || src.includes("..") || src.includes("\\")) {
      err(`marketplace plugin ${String(p.name)}: source must be a ./relative path with forward slashes`);
      continue;
    }
    if (!existsSync(src)) err(`marketplace plugin ${String(p.name)}: ${src} does not exist`);
    else pluginDirs.push(src);
    if ("version" in p) err(`marketplace plugin ${String(p.name)}: keep version in plugin.json only`);
  }
}

// ---- plugins ----------------------------------------------------------------------------------
for (const dir of pluginDirs) {
  const manifestPath = join(dir, ".claude-plugin", "plugin.json");
  const m = readJson(manifestPath);
  if (!m) continue;
  const entry = ((mkt?.plugins ?? []) as Record<string, unknown>[]).find((p) => p.source === dir);
  if (entry && entry.name !== m.name)
    err(`${manifestPath}: name ${String(m.name)} differs from marketplace entry ${String(entry.name)}`);
  for (const k of Object.keys(m)) if (!PLUGIN_KEYS.has(k)) err(`${manifestPath}: unexpected key ${k}`);
  if (typeof m.name !== "string" || !KEBAB.test(m.name)) err(`${manifestPath}: name must be kebab-case`);
  if (typeof m.version !== "string" || !SEMVER.test(m.version))
    err(`${manifestPath}: version must be semver`);
  if ((m.engines as Record<string, unknown>)?.["claude-code"] !== ">=2.1.346")
    err(`${manifestPath}: engines.claude-code must be ">=2.1.346" (DELTAS.md)`);
  if (m.license !== "MIT") err(`${manifestPath}: license must be MIT`);
  if (JSON.stringify(m).includes("@")) err(`${manifestPath}: contains "@" (no email addresses in manifests)`);
  const uc = (m.userConfig ?? {}) as Record<string, Record<string, unknown>>;
  for (const [key, opt] of Object.entries(uc)) {
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) err(`${manifestPath}: userConfig key ${key} invalid`);
    for (const k of Object.keys(opt))
      if (!OPTION_KEYS.has(k))
        err(`${manifestPath}: userConfig.${key} unknown field ${k} (plugin would fail to load)`);
    for (const req of ["type", "title", "description"])
      if (!(req in opt)) err(`${manifestPath}: userConfig.${key} missing ${req}`);
    if (Array.isArray(opt.options)) {
      if (opt.type !== "string") err(`${manifestPath}: userConfig.${key} options need type string`);
      if (!(opt.options as unknown[]).includes(opt.default))
        err(`${manifestPath}: userConfig.${key} default must be one of options`);
    }
    if (opt.sensitive) err(`${manifestPath}: userConfig.${key}: codeneym stores no secrets`);
  }
  for (const f of walk(dir)) {
    const rel = f.slice(dir.length + 1).replace(/\\/g, "/");
    const base = rel.split("/").pop()!;
    if (FORBIDDEN_IN_PLUGIN.includes(base) || rel.startsWith("node_modules/"))
      err(`${dir}/${rel}: forbidden inside a plugin (PROJECT_STRUCTURE §3)`);
  }
  for (const req of ["README.md", "LICENSE"]) if (!existsSync(join(dir, req))) err(`${dir}: missing ${req}`);

  // hooks.json
  const hooksPath = join(dir, "hooks", "hooks.json");
  if (existsSync(hooksPath)) {
    const h = readJson(hooksPath);
    const events = (h?.hooks ?? {}) as Record<string, unknown[]>;
    for (const [event, groups] of Object.entries(events)) {
      if (!HOOK_EVENTS.has(event)) err(`${hooksPath}: unexpected event ${event}`);
      for (const g of groups as Record<string, unknown>[]) {
        if ("matcher" in g && typeof g.matcher !== "string")
          err(`${hooksPath}: ${event} matcher must be a string (array matchers invalidate the file)`);
        for (const hk of (g.hooks ?? []) as Record<string, unknown>[]) {
          if (hk.type !== "command") err(`${hooksPath}: ${event} hook type must be command`);
          if (hk.command !== "node") err(`${hooksPath}: ${event} must use exec form with command "node"`);
          if (!Array.isArray(hk.args) || hk.args.length === 0)
            err(`${hooksPath}: ${event} needs args (exec form)`);
          if ("onFailure" in hk)
            err(`${hooksPath}: ${event} must not set onFailure (fail-open by design, R-09)`);
          if (typeof hk.timeout !== "number" || hk.timeout > 30)
            err(`${hooksPath}: ${event} timeout must be a number ≤ 30`);
          const script = Array.isArray(hk.args) ? String(hk.args[0]) : "";
          const prefix = "${CLAUDE_PLUGIN_ROOT}/";
          if (!script.startsWith(prefix)) err(`${hooksPath}: ${event} script must start with ${prefix}`);
          else if (!existsSync(join(dir, script.slice(prefix.length))))
            err(`${hooksPath}: ${event} script ${script} not built`);
        }
      }
    }
  }

  // workflows
  const wfDir = join(dir, "workflows");
  if (existsSync(wfDir)) {
    for (const f of readdirSync(wfDir)) {
      const src = readFileSync(join(wfDir, f), "utf8");
      if (!src.startsWith("export const meta")) err(`${wfDir}/${f}: must start with export const meta`);
      for (const bad of [
        /\bimport\s/,
        /\brequire\(/,
        /Date\.now\(/,
        /Math\.random\(/,
        /\bprocess\./,
        /\bfetch\(/,
      ])
        if (bad.test(src)) err(`${wfDir}/${f}: uses a non-workflow API (${bad})`);
    }
  }
}

for (const req of ["README.md", "LICENSE", "docs/SECURITY.md", "CONTRIBUTING.md"])
  if (!existsSync(req)) err(`repo: missing ${req}`);

if (errors.length) {
  console.error(`check-contract: ${errors.length} error(s)\n  ${errors.join("\n  ")}`);
  process.exitCode = 1;
} else console.log(`check-contract: OK (${pluginDirs.length} plugins)`);
