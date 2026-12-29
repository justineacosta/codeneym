// Task contracts and result reports (ORCHESTRATION_TASK_CONTRACTS §3–§5).
// A contract is `task-<id>.md` in the work dir: a small YAML header plus Markdown sections.
// The CLI is the only writer of `status`; workers write `task-<id>-result.md`.

import { type FmValue, parseFrontmatter } from "./frontmatter.ts";
import { globToRegExp } from "./glob.ts";

export const TASK_SCHEMA = "codeneym.task/1";
export const RESULT_SCHEMA = "codeneym.result/1";

export const STATUSES = [
  "NOT_STARTED",
  "IN_PROGRESS",
  "BLOCKED",
  "FAILED",
  "IMPLEMENTED_NOT_VERIFIED",
  "VERIFIED",
  "DEFERRED",
] as const;
export type TaskStatus = (typeof STATUSES)[number];

/** Allowed status transitions (§5). VERIFIED is terminal. */
export const TRANSITIONS: Record<TaskStatus, readonly TaskStatus[]> = {
  NOT_STARTED: ["IN_PROGRESS", "DEFERRED"],
  IN_PROGRESS: ["BLOCKED", "FAILED", "IMPLEMENTED_NOT_VERIFIED"],
  BLOCKED: ["IN_PROGRESS", "DEFERRED"],
  FAILED: ["IN_PROGRESS", "BLOCKED", "DEFERRED"],
  IMPLEMENTED_NOT_VERIFIED: ["VERIFIED", "FAILED", "IN_PROGRESS"],
  // Only when its check fails later: nothing may be built on it until it is verified again.
  VERIFIED: ["FAILED"],
  DEFERRED: ["NOT_STARTED"],
};

/** Statuses a worker may claim in its result report. */
export const WORKER_CLAIMS: readonly TaskStatus[] = ["IMPLEMENTED_NOT_VERIFIED", "BLOCKED", "FAILED"];

/** Why a task failed or is blocked. */
export const CATEGORIES = [
  "requirement",
  "implementation",
  "verification",
  "review",
  "integration",
  "dependency",
  "capability",
  "permission",
  "approval",
  "security",
  "infrastructure",
  "interrupted",
  "unknown",
] as const;
export type Category = (typeof CATEGORIES)[number];

export const MAX_ATTEMPTS = 3;
export const TASK_ID_RE = /^T\d{1,3}(?:\.\d{1,3})?$/;
export const ARENA_RE = /^[a-z0-9][a-z0-9-]{0,47}$/;
export const ISOLATION = ["none", "worktree"] as const;
export type Isolation = (typeof ISOLATION)[number];

export interface Permissions {
  commits: boolean;
  installs: boolean;
  network: boolean;
}

export interface TaskContract {
  id: string;
  title: string;
  status: TaskStatus;
  level: number;
  owner: string;
  depends_on: string[];
  files_owned: string[];
  files_read: string[];
  isolation: Isolation;
  /** Arena this task is a candidate of, if any. */
  arena?: string;
  skills: string[];
  permissions: Permissions;
  approval_required: string[];
  timeout_turns: number;
  attempt: number;
}

export const REQUIRED_SECTIONS = ["Objective", "Acceptance criteria", "Verification"] as const;

function list(v: FmValue | undefined): string[] {
  if (v === undefined || v === "") return [];
  if (Array.isArray(v)) return v.map(String).filter(Boolean);
  if (typeof v === "string") return [v];
  return [];
}

function sectionNames(body: string): Set<string> {
  const out = new Set<string>();
  let inFence = false;
  for (const line of body.split("\n")) {
    if (/^\s*(```|~~~)/.test(line)) inFence = !inFence;
    const m = inFence ? null : /^##\s+(.+?)\s*$/.exec(line);
    if (m) out.add(m[1]!.toLowerCase());
  }
  return out;
}

/** Text of one `## <name>` section (without the heading), or "" when absent. */
export function sectionText(body: string, name: string): string {
  const lines = body.split("\n");
  const start = lines.findIndex((l) => new RegExp(`^##\\s+${name}\\s*$`, "i").test(l));
  if (start < 0) return "";
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((l) => /^##\s+/.test(l));
  return (end < 0 ? rest : rest.slice(0, end)).join("\n").trim();
}

export interface ParsedTask {
  task: TaskContract;
  body: string;
  errors: string[];
}

/** Parse and validate a contract. `errors` lists every problem; a contract with errors is unusable. */
export function parseTask(md: string): ParsedTask {
  const fm = parseFrontmatter(md);
  const errors = [...fm.errors];
  const d = fm.data;
  if (!fm.hasFrontmatter) errors.push("no YAML header");
  if (d.schema !== TASK_SCHEMA) errors.push(`schema must be ${TASK_SCHEMA}`);
  const id = String(d.id ?? "");
  if (!TASK_ID_RE.test(id)) errors.push(`id ${JSON.stringify(id)} must look like T3 or T3.1`);
  const title = String(d.title ?? "").trim();
  if (!title) errors.push("title is required");
  const status = String(d.status ?? "") as TaskStatus;
  if (!STATUSES.includes(status)) errors.push(`status must be one of ${STATUSES.join(", ")}`);
  const owner = String(d.owner ?? "").trim();
  if (!owner) errors.push('owner is required (an agent type, or "main")');
  for (const k of ["depends_on", "files_owned", "permissions"])
    if (!(k in d)) errors.push(`${k} is required`);
  const depends_on = list(d.depends_on);
  for (const dep of depends_on)
    if (!TASK_ID_RE.test(dep)) errors.push(`depends_on entry ${JSON.stringify(dep)} is not a task id`);
  if (depends_on.includes(id)) errors.push("a task cannot depend on itself");
  const files_owned = list(d.files_owned);
  for (const f of files_owned)
    if (f.startsWith("/") || /^[A-Za-z]:/.test(f) || f.split("/").includes(".."))
      errors.push(`files_owned entry ${JSON.stringify(f)} must be a repository-relative glob`);
  const isolation = String(d.isolation ?? "none") as Isolation;
  if (!ISOLATION.includes(isolation)) errors.push("isolation must be none or worktree");
  const arena = d.arena === undefined ? undefined : String(d.arena);
  if (arena !== undefined && !ARENA_RE.test(arena))
    errors.push("arena must be lowercase letters, digits and hyphens");
  const perm = (
    typeof d.permissions === "object" && !Array.isArray(d.permissions) ? d.permissions : {}
  ) as Record<string, unknown>;
  for (const k of Object.keys(perm))
    if (!["commits", "installs", "network"].includes(k)) errors.push(`unknown permission ${k}`);
  for (const k of ["commits", "installs", "network"])
    if (k in perm && typeof perm[k] !== "boolean") errors.push(`permissions.${k} must be true or false`);
  const level = d.level === undefined ? 0 : Number(d.level);
  if (!Number.isInteger(level) || level < 0 || level > 4) errors.push("level must be 0–4");
  const attempt = d.attempt === undefined ? 1 : Number(d.attempt);
  if (!Number.isInteger(attempt) || attempt < 1 || attempt > MAX_ATTEMPTS)
    errors.push(`attempt must be 1–${MAX_ATTEMPTS}`);
  const timeout = d.timeout_turns === undefined ? 60 : Number(d.timeout_turns);
  if (!Number.isInteger(timeout) || timeout < 1 || timeout > 500) errors.push("timeout_turns must be 1–500");
  const sections = sectionNames(fm.body);
  for (const s of REQUIRED_SECTIONS)
    if (!sections.has(s.toLowerCase())) errors.push(`missing section ## ${s}`);
  return {
    task: {
      id,
      title,
      status,
      level,
      owner,
      depends_on,
      files_owned,
      files_read: list(d.files_read),
      isolation,
      ...(arena === undefined ? {} : { arena }),
      skills: list(d.skills),
      permissions: {
        commits: perm.commits === true,
        installs: perm.installs === true,
        network: perm.network === true,
      },
      approval_required: list(d.approval_required),
      timeout_turns: timeout,
      attempt,
    },
    body: fm.body,
    errors,
  };
}

function yamlScalar(s: string): string {
  return /^[A-Za-z0-9_./:@*-][A-Za-z0-9_ ./:@*()-]*$/.test(s) && !/^(true|false|\d+)$/.test(s)
    ? s
    : JSON.stringify(s);
}

function yamlList(xs: readonly string[]): string {
  return `[${xs.map(yamlScalar).join(", ")}]`;
}

/** Render a contract header (field order fixed so diffs stay small). */
export function renderHeader(t: TaskContract): string {
  return [
    "---",
    `schema: ${TASK_SCHEMA}`,
    `id: ${t.id}`,
    `title: ${yamlScalar(t.title)}`,
    `status: ${t.status}`,
    `level: ${t.level}`,
    `owner: ${yamlScalar(t.owner)}`,
    `depends_on: ${yamlList(t.depends_on)}`,
    `files_owned: ${yamlList(t.files_owned)}`,
    `files_read: ${yamlList(t.files_read)}`,
    `isolation: ${t.isolation}`,
    ...(t.arena ? [`arena: ${t.arena}`] : []),
    `skills: ${yamlList(t.skills)}`,
    "permissions:",
    `  commits: ${t.permissions.commits}`,
    `  installs: ${t.permissions.installs}`,
    `  network: ${t.permissions.network}`,
    `approval_required: ${yamlList(t.approval_required)}`,
    `timeout_turns: ${t.timeout_turns}`,
    `attempt: ${t.attempt}`,
    "---",
  ].join("\n");
}

export function renderTask(t: TaskContract, body: string): string {
  return `${renderHeader(t)}\n\n${body.replace(/^\n+/, "").trimEnd()}\n`;
}

/** Default body for a new contract; the orchestrator fills in the placeholders. */
export function defaultBody(t: TaskContract, workId: string, objective = "", verify = ""): string {
  return [
    "## Objective",
    objective || "<one or two sentences>",
    "",
    "## Background",
    "<summary plus pointers: spec path, plan section, research note. Never pasted conversation history.>",
    "",
    "## Requirements",
    "1. <requirement>",
    "",
    "## Out of scope",
    "- <what this task must not change>",
    "",
    "## Acceptance criteria",
    "1. Given <context>, when <action>, then <result>",
    "",
    "## Verification",
    verify ? `- \`${verify}\` → expected: passes` : "- `<command>` → expected: <result>",
    "",
    "## Expected artifacts",
    `- code changes in files_owned only`,
    `- result report: .codeneym/run/${workId}/task-${t.id}-result.md, relative to your working directory (in a worktree, inside it) (template: templates/task-result.md)`,
    "",
  ].join("\n");
}

const CONTRACT_TEMPLATE =
  /<one or two sentences[^>]*>|<summary plus pointers[^>]*>|<requirement>|<what this task must not change>|<context>|<command>|expected: <result>/gi;

/** Template text that nobody replaced: whoever gets the contract would have to guess. */
export function contractGaps(body: string): string[] {
  return [...new Set(body.match(CONTRACT_TEMPLATE) ?? [])].map((x) =>
    x.length > 40 ? `${x.slice(0, 30)}…>` : x,
  );
}

/** The commands a contract's Verification section names: the first `code` of each line. */
export function contractChecks(body: string): string[] {
  return sectionText(body, "Verification")
    .split("\n")
    .map((line) => /`([^`]+)`/.exec(line)?.[1]?.trim() ?? "")
    .filter(Boolean);
}

// ---- result reports --------------------------------------------------------------------------

export interface TaskResult {
  task: string;
  status: TaskStatus;
  agent: string;
  /** Null when the header doesn't say. */
  attempt: number | null;
  files_changed: string[];
  /** Does the header have a list of changed files, even an empty one? */
  listed: boolean;
  /** Why it is BLOCKED or FAILED, if the header says so. */
  category: Category | null;
}

export const isCategory = (x: string): x is Category => (CATEGORIES as readonly string[]).includes(x);

const RESULT_TEMPLATE = /<command>|<(?:passing|failing) output|<What changed/;

export function parseResult(md: string): { result: TaskResult; body: string; errors: string[] } {
  const fm = parseFrontmatter(md);
  const errors = [...fm.errors];
  const d = fm.data;
  if (!fm.hasFrontmatter) errors.push("no YAML header");
  if (d.schema !== RESULT_SCHEMA) errors.push(`schema must be ${RESULT_SCHEMA}`);
  const status = String(d.status ?? "") as TaskStatus;
  if (!WORKER_CLAIMS.includes(status))
    errors.push(
      `status must be one of ${WORKER_CLAIMS.join(", ")} (workers cannot claim ${status || "nothing"})`,
    );
  const sections = sectionNames(fm.body);
  for (const s of ["summary", "evidence"])
    if (!sections.has(s)) errors.push(`missing section ## ${s[0]!.toUpperCase()}${s.slice(1)}`);
  if (!String(d.task ?? "")) errors.push("task is required");
  // A key without a value is read as an empty map.
  const blank = typeof d.category === "object" && !Array.isArray(d.category);
  const category = blank ? "" : String(d.category ?? "").trim();
  if (category && !isCategory(category)) errors.push(`category must be one of ${CATEGORIES.join(", ")}`);
  if (status === "IMPLEMENTED_NOT_VERIFIED")
    for (const s of ["Summary", "Evidence"]) {
      const text = sectionText(fm.body, s);
      if (sections.has(s.toLowerCase()) && (!text || RESULT_TEMPLATE.test(text)))
        errors.push(`section ## ${s} is ${text ? "still the template's text" : "empty"}`);
    }
  if ((status === "BLOCKED" || status === "FAILED") && !sections.has("blockers"))
    errors.push("missing section ## Blockers (required when BLOCKED or FAILED)");
  return {
    result: {
      task: String(d.task ?? ""),
      status,
      agent: String(d.agent ?? ""),
      attempt: Number.isInteger(d.attempt) ? Number(d.attempt) : null,
      files_changed: list(d.files_changed),
      listed: Array.isArray(d.files_changed),
      category: isCategory(category) ? category : null,
    },
    body: fm.body,
    errors,
  };
}

// ---- file ownership --------------------------------------------------------------------------

/** Literal part of a glob before its first wildcard. */
function staticPrefix(glob: string): string {
  const i = glob.search(/[*?[]/);
  return i < 0 ? glob : glob.slice(0, i);
}

function hasWildcard(glob: string): boolean {
  return /[*?[]/.test(glob);
}

/** One spelling per path: forward slashes, no `./` or `//`, no trailing `/`; the project itself is "". */
export function normalisePath(p: string): string {
  const s = p
    .replace(/\\/g, "/")
    .replace(/\/(?:\.?\/)+/g, "/")
    .replace(/^(?:\.\/+)+/, "")
    .replace(/\/+$/, "");
  return s === "." ? "" : s;
}

/** Is `path` the literal path `owner`, or inside it when that is a folder? */
function covers(owner: string, path: string): boolean {
  return owner === "" || path === owner || path.startsWith(`${owner}/`);
}

/**
 * Could a glob match something inside `path`, if that is a folder? A name with an extension is taken for a file,
 * unless it's known to be a folder.
 */
function reachesInto(glob: string, path: string, folder: boolean): boolean {
  const inside = path.split("/");
  if (!folder && /.\.[^.]+$/.test(inside.at(-1)!)) return false;
  const g = glob.split("/");
  for (const [i, name] of inside.entries()) {
    if (g[i] === undefined) return false;
    if (g[i]!.includes("**")) return true;
    if (!globToRegExp(g[i]!).test(name)) return false;
  }
  return g.length > inside.length;
}

/**
 * Could two globs match a common path? Conservative: says yes when unsure (a false "overlap"
 * only serialises work; a false "no overlap" could let two workers edit one file). `isFolder` tells which
 * paths are known to be folders, whatever their name looks like.
 */
export function globsOverlap(
  a: string,
  b: string,
  isFolder: (path: string) => boolean = () => false,
): boolean {
  const ci = process.platform === "win32";
  const [A, B] = [a, b].map((x) => normalisePath(ci ? x.toLowerCase() : x)) as [string, string];
  if (A === B) return true;
  if (A === "" || B === "") return true;
  if (!hasWildcard(A) && !hasWildcard(B)) return covers(A, B) || covers(B, A);
  if (!hasWildcard(A)) return globToRegExp(B).test(A) || reachesInto(B, A, isFolder(A));
  if (!hasWildcard(B)) return globToRegExp(A).test(B) || reachesInto(A, B, isFolder(B));
  const pa = staticPrefix(A);
  const pb = staticPrefix(B);
  return pa.startsWith(pb) || pb.startsWith(pa);
}

export function ownershipOverlaps(
  a: readonly string[],
  b: readonly string[],
  isFolder?: (path: string) => boolean,
): Array<[string, string]> {
  const out: Array<[string, string]> = [];
  for (const x of a) for (const y of b) if (globsOverlap(x, y, isFolder)) out.push([x, y]);
  return out;
}

/** Files a result reports that no `files_owned` entry covers; a plain path also covers the folder's contents. */
export function scopeViolations(changed: readonly string[], owned: readonly string[]): string[] {
  const ci = process.platform === "win32";
  const norm = (p: string) => normalisePath(ci ? p.toLowerCase() : p);
  const globs = owned.map(norm);
  return changed.filter((f) => {
    const path = norm(f);
    return !globs.some((g) => (hasWildcard(g) ? globToRegExp(g).test(path) : covers(g, path)));
  });
}
