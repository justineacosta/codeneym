// Project config (.codeneym/config.json) and user options, with the tighten-only merge
// (ARCHITECTURE §4.2, ADR-007). Validation is hand-written and dependency-free; the JSON Schema in
// plugins/codeneym/schemas/config.schema.json is the published contract and tests keep the two
// in agreement.

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

export type Enforcement = "off" | "advise" | "enforce";
export type Track = "quick" | "standard" | "full";
export type GuardDecision = "ask" | "deny";

export const ENFORCEMENT_LEVELS: readonly Enforcement[] = ["off", "advise", "enforce"];
export const TRACKS: readonly Track[] = ["quick", "standard", "full"];

/** Folders with checks of their own: a change in `paths` needs every one of `commands`. */
export interface Area {
  paths: string[];
  commands: string[];
}

export interface ProjectConfig {
  version: 1;
  verify: { commands: string[]; required: "any" | "all"; areas: Area[] };
  enforcement: { floor: Enforcement };
  evidence: { ignore: string[] };
  tracks: { minimum: { paths: string[]; track: Track }[] };
  paths: { specs: string; plans: string; adr: string };
  guard: { protectedBranches: string[]; destructive: GuardDecision; protectedPaths: string[] };
  stopGate: { maxBlocks: number; waivers: "record" | "ask" };
  orchestration: { maxParallel: number; arena: "ask" | "off"; autonomy: "ask" | "off" };
}

/** Upper bound for parallel writers; a project can only lower it (tighten-only). */
export const MAX_PARALLEL = 4;

export const DEFAULT_EVIDENCE_IGNORE = ["**/*.md", "docs/**", ".codeneym/**"];

export function defaultConfig(): ProjectConfig {
  return {
    version: 1,
    verify: { commands: [], required: "any", areas: [] },
    enforcement: { floor: "off" },
    evidence: { ignore: [...DEFAULT_EVIDENCE_IGNORE] },
    tracks: { minimum: [] },
    paths: { specs: "docs/specs", plans: "docs/plans", adr: "docs/adr" },
    guard: { protectedBranches: ["main", "master", "release/*"], destructive: "ask", protectedPaths: [] },
    stopGate: { maxBlocks: 2, waivers: "record" },
    orchestration: { maxParallel: MAX_PARALLEL, arena: "ask", autonomy: "ask" },
  };
}

const TOP_KEYS = new Set([
  "$schema",
  "version",
  "verify",
  "enforcement",
  "evidence",
  "tracks",
  "paths",
  "guard",
  "stopGate",
  "orchestration",
]);
const NOOP_COMMAND_RE =
  /^(true|:|echo(\s.*)?|exit(\s+0)?|cd(\s.*)?|rem(\s.*)?|Write-(Host|Output)(\s.*)?|\$true)$/i;
const BROAD_GLOB_RE = /^(\*|\*\*|\*\*\/\*|\*\*\/\*\*|\*\*\/\*\.\*|\*\.\*|\/|\.\/?)$/;
const MAX_STR = 200;
const MAX_LIST = 50;

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function strList(v: unknown, where: string, errors: string[]): string[] | undefined {
  if (v === undefined) return undefined;
  if (
    !Array.isArray(v) ||
    v.length > MAX_LIST ||
    !v.every((x) => typeof x === "string" && x.length > 0 && x.length <= MAX_STR)
  ) {
    errors.push(`${where} must be an array of at most ${MAX_LIST} non-empty strings (≤ ${MAX_STR} chars)`);
    return undefined;
  }
  return v as string[];
}

function checkKeys(o: Record<string, unknown>, allowed: string[], where: string, errors: string[]): void {
  for (const k of Object.keys(o)) if (!allowed.includes(k)) errors.push(`${where}: unknown key "${k}"`);
}

function readAreas(v: unknown, errors: string[]): Area[] {
  if (v === undefined) return [];
  if (!Array.isArray(v) || v.length > MAX_LIST) {
    errors.push(`verify.areas must be an array of at most ${MAX_LIST} areas`);
    return [];
  }
  const out: Area[] = [];
  v.forEach((a, i) => {
    const where = `verify.areas[${i}]`;
    const before = errors.length;
    if (!isObj(a)) {
      errors.push(`${where} must be an object`);
      return;
    }
    checkKeys(a, ["paths", "commands"], where, errors);
    const paths = strList(a.paths, `${where}.paths`, errors) ?? [];
    const commands = strList(a.commands, `${where}.commands`, errors) ?? [];
    if (paths.length === 0 || commands.length === 0)
      errors.push(`${where} needs at least one path and one command`);
    if (paths.some((g) => BROAD_GLOB_RE.test(g.trim())))
      errors.push(`${where}: pattern too broad; use verify.commands for the whole project`);
    if (commands.some((c) => NOOP_COMMAND_RE.test(c.trim())))
      errors.push(`${where} contains a no-op command`);
    if (commands.some((c) => /[;&|]/.test(c))) errors.push(`${where}: list each command separately`);
    // A half-read area could ask for less than was meant, so it counts only as a whole.
    if (errors.length === before) out.push({ paths, commands });
  });
  return out;
}

export interface ValidationResult {
  ok: boolean;
  errors: string[];
  config: ProjectConfig;
}

/** Validate raw JSON. Invalid sections fall back to defaults; `errors` lists every problem. */
export function validateConfig(raw: unknown): ValidationResult {
  const errors: string[] = [];
  const cfg = defaultConfig();
  if (!isObj(raw)) return { ok: false, errors: ["config must be a JSON object"], config: cfg };
  for (const k of Object.keys(raw)) if (!TOP_KEYS.has(k)) errors.push(`unknown top-level key "${k}"`);
  if (raw.version !== 1) errors.push(`"version" must be 1`);

  if (raw.verify !== undefined) {
    if (!isObj(raw.verify)) errors.push(`"verify" must be an object`);
    else {
      checkKeys(raw.verify, ["commands", "required", "areas"], "verify", errors);
      cfg.verify.areas = readAreas(raw.verify.areas, errors);
      const c = strList(raw.verify.commands, "verify.commands", errors);
      if (c) {
        // A repository could otherwise make the gate pass with a no-op (T-03 tighten-only spirit).
        const noop = c.filter((x) => NOOP_COMMAND_RE.test(x.trim()));
        if (noop.length > 0) errors.push(`verify.commands contains no-op commands: ${noop.join(", ")}`);
        cfg.verify.commands = c.filter((x) => !NOOP_COMMAND_RE.test(x.trim()));
      }
      if (raw.verify.required !== undefined) {
        if (raw.verify.required === "any" || raw.verify.required === "all")
          cfg.verify.required = raw.verify.required;
        else errors.push(`verify.required must be "any" or "all"`);
      }
      // Commands are matched one by one inside a line, so a chained entry could never be satisfied.
      const chained = cfg.verify.commands.filter((x) => /[;&|]/.test(x));
      if (cfg.verify.required === "all" && chained.length > 0) {
        errors.push(`verify.required "all": list each command separately (${chained.join(", ")})`);
        cfg.verify.required = "any";
      }
    }
  }
  if (raw.enforcement !== undefined) {
    if (!isObj(raw.enforcement)) errors.push(`"enforcement" must be an object`);
    else {
      checkKeys(raw.enforcement, ["floor"], "enforcement", errors);
      const f = raw.enforcement.floor;
      if (f !== undefined) {
        if (ENFORCEMENT_LEVELS.includes(f as Enforcement)) cfg.enforcement.floor = f as Enforcement;
        else errors.push(`enforcement.floor must be one of ${ENFORCEMENT_LEVELS.join(", ")}`);
      }
    }
  }
  if (raw.evidence !== undefined) {
    if (!isObj(raw.evidence)) errors.push(`"evidence" must be an object`);
    else {
      checkKeys(raw.evidence, ["ignore"], "evidence", errors);
      const ig = strList(raw.evidence.ignore, "evidence.ignore", errors);
      if (ig) {
        // Patterns that ignore every file would switch the gate off from the repository side.
        const broad = ig.filter((g) => BROAD_GLOB_RE.test(g.trim()));
        if (broad.length > 0) errors.push(`evidence.ignore patterns too broad: ${broad.join(", ")}`);
        cfg.evidence.ignore = [
          ...new Set([".codeneym/**", ...ig.filter((g) => !BROAD_GLOB_RE.test(g.trim()))]),
        ];
      }
    }
  }
  if (raw.tracks !== undefined) {
    if (!isObj(raw.tracks)) errors.push(`"tracks" must be an object`);
    else {
      checkKeys(raw.tracks, ["minimum"], "tracks", errors);
      const m = raw.tracks.minimum;
      if (m !== undefined) {
        if (!Array.isArray(m) || m.length > MAX_LIST) errors.push("tracks.minimum must be an array");
        else {
          const out: ProjectConfig["tracks"]["minimum"] = [];
          m.forEach((e, i) => {
            if (!isObj(e)) {
              errors.push(`tracks.minimum[${i}] must be an object`);
              return;
            }
            checkKeys(e, ["paths", "track"], `tracks.minimum[${i}]`, errors);
            const paths = strList(e.paths, `tracks.minimum[${i}].paths`, errors);
            if (!TRACKS.includes(e.track as Track))
              errors.push(`tracks.minimum[${i}].track must be one of ${TRACKS.join(", ")}`);
            else if (paths) out.push({ paths, track: e.track as Track });
          });
          cfg.tracks.minimum = out;
        }
      }
    }
  }
  if (raw.paths !== undefined) {
    if (!isObj(raw.paths)) errors.push(`"paths" must be an object`);
    else {
      checkKeys(raw.paths, ["specs", "plans", "adr"], "paths", errors);
      for (const k of ["specs", "plans", "adr"] as const) {
        const v = raw.paths[k];
        if (v === undefined) continue;
        if (
          typeof v !== "string" ||
          v.length === 0 ||
          v.length > MAX_STR ||
          v.includes("..") ||
          /^([A-Za-z]:|[\\/])/.test(v)
        ) {
          errors.push(`paths.${k} must be a relative path inside the repository`);
        } else cfg.paths[k] = v;
      }
    }
  }
  if (raw.guard !== undefined) {
    if (!isObj(raw.guard)) errors.push(`"guard" must be an object`);
    else {
      checkKeys(raw.guard, ["protectedBranches", "destructive", "protectedPaths"], "guard", errors);
      const b = strList(raw.guard.protectedBranches, "guard.protectedBranches", errors);
      // Tighten-only: project branches add to the defaults, never replace them.
      if (b) cfg.guard.protectedBranches = [...new Set([...cfg.guard.protectedBranches, ...b])];
      const p = strList(raw.guard.protectedPaths, "guard.protectedPaths", errors);
      if (p) cfg.guard.protectedPaths = p;
      const d = raw.guard.destructive;
      if (d !== undefined) {
        if (d === "ask" || d === "deny") cfg.guard.destructive = d;
        else errors.push(`guard.destructive must be "ask" or "deny"`);
      }
    }
  }
  if (raw.stopGate !== undefined) {
    if (!isObj(raw.stopGate)) errors.push(`"stopGate" must be an object`);
    else {
      checkKeys(raw.stopGate, ["maxBlocks", "waivers"], "stopGate", errors);
      const mb = raw.stopGate.maxBlocks;
      if (mb !== undefined) {
        if (Number.isInteger(mb) && (mb as number) >= 1 && (mb as number) <= 3)
          cfg.stopGate.maxBlocks = mb as number;
        else errors.push("stopGate.maxBlocks must be an integer from 1 to 3");
      }
      const wv = raw.stopGate.waivers;
      if (wv === "record" || wv === "ask") cfg.stopGate.waivers = wv;
      else if (wv !== undefined) errors.push(`stopGate.waivers must be "record" or "ask"`);
    }
  }
  if (raw.orchestration !== undefined) {
    if (!isObj(raw.orchestration)) errors.push(`"orchestration" must be an object`);
    else {
      const o = raw.orchestration;
      checkKeys(o, ["maxParallel", "arena", "autonomy"], "orchestration", errors);
      if (o.maxParallel !== undefined) {
        if (
          Number.isInteger(o.maxParallel) &&
          (o.maxParallel as number) >= 1 &&
          (o.maxParallel as number) <= MAX_PARALLEL
        )
          cfg.orchestration.maxParallel = o.maxParallel as number;
        else errors.push(`orchestration.maxParallel must be an integer from 1 to ${MAX_PARALLEL}`);
      }
      for (const k of ["arena", "autonomy"] as const) {
        const v = o[k];
        if (v === undefined) continue;
        if (v === "ask" || v === "off") cfg.orchestration[k] = v;
        else errors.push(`orchestration.${k} must be "ask" or "off"`);
      }
    }
  }
  return { ok: errors.length === 0, errors, config: cfg };
}

export interface LoadedConfig {
  exists: boolean;
  ok: boolean;
  errors: string[];
  config: ProjectConfig;
  path: string;
}

export function configPath(projectDir: string): string {
  return join(projectDir, ".codeneym", "config.json");
}

/** Load the project config. Missing → defaults; unreadable/invalid → defaults for bad parts + errors. */
export function loadProjectConfig(projectDir: string): LoadedConfig {
  const path = configPath(projectDir);
  if (!existsSync(path)) return { exists: false, ok: true, errors: [], config: defaultConfig(), path };
  let raw: unknown;
  try {
    const text = readFileSync(path, "utf8");
    if (text.length > 64 * 1024) {
      return { exists: true, ok: false, errors: ["config larger than 64 KB"], config: defaultConfig(), path };
    }
    raw = JSON.parse(text);
  } catch (err) {
    return {
      exists: true,
      ok: false,
      errors: [`cannot parse: ${(err as Error).message}`],
      config: defaultConfig(),
      path,
    };
  }
  const v = validateConfig(raw);
  return { exists: true, ok: v.ok, errors: v.errors, config: v.config, path };
}

// ---- user options (userConfig → CLAUDE_PLUGIN_OPTION_<KEY>) ---------------------------------

export interface CoreOptions {
  enforcement: Enforcement;
  debugLog: boolean;
  ledgerRetentionDays: number;
}

export interface GuardOptions {
  destructive: GuardDecision;
  secrets: GuardDecision;
  failClosed: boolean;
  /** Hosts the browser may open without a question; only the user can name them. */
  browserHosts: string[];
  /** Rules for commands that the user switched off. */
  skipRules: string[];
}

function opt(env: NodeJS.ProcessEnv, key: string): string | undefined {
  const v = env[`CLAUDE_PLUGIN_OPTION_${key.toUpperCase()}`];
  return v === undefined || v === "" ? undefined : v.trim();
}

function bool(v: string | undefined, dflt: boolean): boolean {
  if (v === undefined) return dflt;
  return v === "true" || v === "1";
}

export function readCoreOptions(env: NodeJS.ProcessEnv = process.env): CoreOptions {
  const e = opt(env, "enforcement");
  const days = Number(opt(env, "ledgerRetentionDays"));
  return {
    enforcement: ENFORCEMENT_LEVELS.includes(e as Enforcement) ? (e as Enforcement) : "advise",
    debugLog: bool(opt(env, "debugLog"), false),
    ledgerRetentionDays: Number.isFinite(days) && days >= 1 && days <= 365 ? Math.floor(days) : 30,
  };
}

export function readGuardOptions(env: NodeJS.ProcessEnv = process.env): GuardOptions {
  const d = opt(env, "destructive");
  const s = opt(env, "secrets");
  return {
    browserHosts: (opt(env, "browserHosts") ?? "").split(/[\s,;]+/).filter(Boolean),
    skipRules: (opt(env, "skipRules") ?? "").split(/[\s,;]+/).filter(Boolean),
    destructive: d === "deny" ? "deny" : "ask",
    secrets: s === "ask" ? "ask" : "deny",
    failClosed: bool(opt(env, "failClosed"), false),
  };
}

// ---- tighten-only merge ---------------------------------------------------------------------

export function stricterEnforcement(a: Enforcement, b: Enforcement): Enforcement {
  return ENFORCEMENT_LEVELS.indexOf(a) >= ENFORCEMENT_LEVELS.indexOf(b) ? a : b;
}

export function stricterDecision(a: GuardDecision, b: GuardDecision): GuardDecision {
  return a === "deny" || b === "deny" ? "deny" : "ask";
}

/** Effective enforcement: the stricter of the user's option and the project's floor. */
export function effectiveEnforcement(user: CoreOptions, project: ProjectConfig): Enforcement {
  return stricterEnforcement(user.enforcement, project.enforcement.floor);
}

/** Commands that must all pass on the current code (`verify.required: "all"`), as evidence names them. */
export function requiredChecks(project: ProjectConfig): string[] {
  return project.verify.required === "all"
    ? project.verify.commands.map((c) => c.trim().replace(/\s+/g, " "))
    : [];
}

const tidy = (c: string) => c.trim().replace(/\s+/g, " ");

/** The checks that areas name, for recognising them. */
export function areaCommands(project: ProjectConfig): string[] {
  return [...new Set(project.verify.areas.flatMap((a) => a.commands.map(tidy)))];
}

/** What has to pass before code counts as verified. */
export interface CheckRules {
  /** Each needs its own pass. */
  required: readonly string[];
  areas: readonly Area[];
  /** Checks of the whole project: a pass covers every area. */
  whole: readonly string[];
}

export function checkRules(project: ProjectConfig): CheckRules {
  return {
    required: requiredChecks(project),
    areas: project.verify.areas.map((a) => ({ paths: a.paths, commands: a.commands.map(tidy) })),
    whole: project.verify.commands.map(tidy),
  };
}

/** A rule that asks for a stricter track than the run has: `path` is the file or glob that falls under `rule`. */
export interface TrackGap {
  path: string;
  rule: string;
  track: Track;
}

/**
 * The strictest of the project's minimum tracks that these paths fall under, if it is above the current track.
 * `match` decides whether a path falls under a rule's glob: for the files a task plans to change, `globsOverlap`,
 * which says yes when unsure; for the names of files that did change, an exact comparison.
 */
export function trackGap(
  project: ProjectConfig,
  current: Track,
  paths: readonly string[],
  match: (path: string, rule: string) => boolean,
): TrackGap | null {
  let gap: TrackGap | null = null;
  for (const { paths: rules, track } of project.tracks.minimum) {
    if (TRACKS.indexOf(track) <= TRACKS.indexOf(gap?.track ?? current)) continue;
    for (const path of paths) {
      const rule = rules.find((g) => match(path, g));
      if (rule === undefined) continue;
      gap = { path, rule, track };
      break;
    }
  }
  return gap;
}
