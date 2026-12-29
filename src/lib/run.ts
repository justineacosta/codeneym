// Orchestration run state: .codeneym/run/<work-id>/run.json (schema codeneym.run/1).
// Holds the level, playbook chain, task index (statuses mirrored from contracts), the
// throughput checkpoint, checkpoints, autonomy contract and patch-id-bound verdicts.
// ORCHESTRATION_SYSTEM_ARCHITECTURE §5, ORCHESTRATION_TASK_CONTRACTS §2, AUTONOMY §2.

import { join } from "node:path";
import { TRACKS, type Track } from "./config.ts";
import { CnError } from "./errors.ts";
import type { Files } from "./fingerprint.ts";
import { readStored, withLock, writeJsonAtomic } from "./fsx.ts";
import { workDir } from "./paths.ts";
import { type Category, MAX_ATTEMPTS, normalisePath, type TaskStatus } from "./task.ts";
import type { TreeState } from "./tree.ts";
import { unreadable, workItems } from "./workspace.ts";

export const RUN_SCHEMA = "codeneym.run/1";
export const LEVELS = [0, 1, 2, 3, 4] as const;
export const VERDICT_KINDS = ["review", "interrogate", "arena", "audit"] as const;
export const VERDICT_RESULTS = ["approve", "changes", "reject"] as const;
export const MAX_CHECKPOINTS = 50;
/** What kind of work was asked for. It helps to choose a playbook and says nothing about the risk. */
export const TASK_TYPES = [
  "investigation",
  "feature",
  "bug-fix",
  "refactor",
  "performance",
  "security",
  "maintenance",
  "research",
  "prototype",
  "decision",
  "release",
  "skill-dev",
] as const;
/** The risk escalators of references/tracks.md. A run with one of them needs an audit. */
export const RISKS = [
  "auth",
  "payments",
  "personal-data",
  "data-deletion",
  "crypto",
  "public-api",
  "concurrency",
  "major-upgrade",
  "deployment",
  "security-tooling",
] as const;
export { CATEGORIES, type Category } from "./task.ts";

/** What VERIFIED rested on, and for which files. */
export interface Verified {
  gen: number | null;
  session: string | null;
  /** `accepted`: a task without code, whose result somebody looked at. */
  state: "verified" | "waived" | "accepted";
  at: string;
  /** The task's files then. Null when there are none or too many. */
  files?: Files | null;
  /** Of the files the task owns, when they are too many to list (`ownedDigest`). */
  digest?: string;
  checks?: string[];
  head?: string | null;
  /** Could the files be compared with those the checks ran on? */
  compared?: boolean;
  reason?: string;
}

/** One time a task was handed out. */
export interface Attempt {
  n: number;
  at: string;
  /** When the work on it stopped. What is found out later changes the outcome, not this. */
  ended: string | null;
  session: string | null;
  owner: string;
  outcome: TaskStatus | null;
  category: Category | null;
  /** What the worker's result said, if the lead recorded another category. */
  claimed?: Category;
  reason: string | null;
  /** Who had agreed to the task when it was handed out. Absent when nobody had, or when that isn't known. */
  approved?: "user" | "autopilot";
  /** The hash of its contract then, if it was the autopilot's scope that covered it. */
  contract?: string;
}

/** The user's yes to tasks as they were then: task id → hash of its contract. */
export interface Approval {
  at: string;
  note: string;
  tasks: Record<string, string>;
}

export interface Closed {
  at: string;
  result: "complete" | "open";
  open: string[];
  reason: string | null;
  /** Conditions that weren't open but didn't pass either, such as a waived check. */
  special?: string[];
  /** The files that had changed since the base, as they were; null when they couldn't be recorded. */
  files: Files | null;
}

export interface RunTask {
  status: TaskStatus;
  owner: string;
  depends_on: string[];
  files_owned: string[];
  isolation: "none" | "worktree";
  /** Arena this task is a candidate of; candidates of one arena may own the same files. */
  arena?: string;
  attempt: number;
  dispatch: {
    gen: number | null;
    session: string | null;
    at: string;
    /** The run's level then: lowering it later doesn't take the review away. */
    level?: number;
    /** The files at that moment (hashes only), to see what the worker changed. Null when unknown. */
    tree?: TreeState | null;
  } | null;
  /**
   * The files at the task's first dispatch, kept over all attempts: what changed since is this task's work. Only for
   * a task without `files_owned`. Null when unknown.
   */
  began?: TreeState | null;
  verified: Verified | null;
  scopeViolations: string[];
  /** Fingerprint of the task's own files when the worker's result was collected (`ownedDigest`). */
  collected?: string | null;
  /** The worktree the result was collected from, if any. */
  worktree?: string | null;
  /** When nothing was left in the worktree for the first time: integrated, merged by hand, or found here by VERIFIED. */
  integrated?: string | null;
  /** How its files were merged by hand, if they were. */
  byHand?: string | null;
  /** The files that were still as before the worker started then: the lead left them so on purpose. */
  untouched?: string[];
  /**
   * Versions of its files without the worker's change, besides `work.before`: what the main tree had committed when
   * the change was merged over it. Going back to one of them undoes the merge.
   */
  without?: Record<string, string[]>;
  /** What `task collect` saw changed; null when that isn't known. */
  changed?: string[] | null;
  /**
   * What the worker did in its worktree, by file: before, and when the result was collected. Files that the lead
   * dropped with `task scope` aren't in it any more. Absent when that isn't known.
   */
  work?: { before: Files; after: Files };
  /** Single files the task got with `task scope` since its last approval; they need no new one. */
  accepted?: string[];
  history?: Attempt[];
  /** Earlier VERIFIED records, without their files. */
  past?: Verified[];
  updatedAt: string;
}

export interface Throughput {
  blocking: string;
  streams: number;
  shared: string;
  worth: boolean;
  allowed: boolean;
  at: string;
}

export interface Checkpoint {
  at: string;
  note: string;
  next: string | null;
  statuses: Record<string, TaskStatus>;
}

export interface Predicate {
  type: "command" | "tasks-verified";
  run?: string;
  expect?: string;
}

export interface Autonomy {
  goal: string;
  predicate: Predicate;
  scope: string[];
  limits: { max_iterations: number; max_consecutive_failures: number; deadline: string | null };
  ceiling: { commits: "none" | "work-branch-only-with-yes"; push: false; install: boolean; network: boolean };
  stop_conditions: string[];
}

export interface AutonomyState {
  contract: Autonomy;
  armed: boolean;
  armedAt: string | null;
  iterations: number;
  consecutiveFailures: number;
  stopped: string | null;
  /** Set by `tick --outcome done`, until it is armed again; `files`: what the run had changed then (`changeDigest`). `stopped` can say anything: `disarm` takes free text. */
  reached?: { at: string; selfReported: boolean; files: string | null };
  /** The files when it was armed (hashes only), to see what changed outside the scope. */
  tree?: TreeState | null;
}

export interface Verdict {
  kind: (typeof VERDICT_KINDS)[number];
  result: (typeof VERDICT_RESULTS)[number];
  patchId: string;
  /** The changed files exactly as reviewed (`changeDigest`): `patchId` ignores whitespace. Null when unknown. */
  files?: string | null;
  /** The same of the task's own files; set when `task` is. */
  taskFiles?: string | null;
  /** patch-id of the task's own files in the reviewed diff (null: none changed); set when `task` is. */
  taskPatchId?: string | null;
  base: string;
  head: string | null;
  task: string | null;
  by: string;
  at: string;
  /** Did the hooks see this agent finish? Absent when that isn't known. */
  seen?: boolean;
}

export interface RunState {
  schema: typeof RUN_SCHEMA;
  work: string;
  level: number;
  playbook: string;
  chain: Array<{ playbook: string; reason: string | null; at: string }>;
  goal: string;
  tasks: Record<string, RunTask>;
  throughput: Throughput | null;
  checkpoints: Checkpoint[];
  autonomy: AutonomyState | null;
  verdicts: Verdict[];
  /** Actions the user declined in this run; copied into every later contract (SECURITY §4.2). */
  declined?: string[];
  /** Set by `run init` since 0.4.0-rc.4. Older runs don't have it; there the newer rules only warn. */
  gates?: 1;
  /** The commit the run started from, or the last finished phase. */
  base?: string;
  request?: { text: string; cut: boolean };
  type?: string | null;
  reason?: string | null;
  risks?: string[];
  /** The highest level and track so far: lowering them later takes no condition away. */
  peak?: { level: number; track: Track };
  approvals?: Approval[];
  closed?: Closed | null;
  createdAt: string;
  updatedAt: string;
}

export function runPath(projectDir: string, workId: string): string {
  return join(workDir(projectDir, workId), "run.json");
}

function isRun(v: unknown): v is RunState {
  const r = v as RunState | null;
  return (
    typeof r === "object" &&
    r !== null &&
    r.schema === RUN_SCHEMA &&
    typeof r.tasks === "object" &&
    r.tasks !== null &&
    Array.isArray(r.chain) &&
    Array.isArray(r.checkpoints) &&
    Array.isArray(r.verdicts)
  );
}

/** For hooks, which must not fail: undefined when there is no run or it can't be read. */
export function readRun(projectDir: string, workId: string): RunState | undefined {
  const s = readStored(runPath(projectDir, workId), isRun);
  return s.state === "ok" ? s.value : undefined;
}

/** For everything that acts on the answer: a run that can't be read is an error, never "no run". */
export function loadRun(projectDir: string, workId: string): RunState | undefined {
  const s = readStored(runPath(projectDir, workId), isRun);
  if (s.state === "broken") throw unreadable(workId, "run.json");
  return s.state === "ok" ? s.value : undefined;
}

/** Files of work items and active runs that are there but can't be read, relative to the project. */
export function brokenFiles(projectDir: string): string[] {
  return workItems(projectDir).flatMap(({ id, stored }) => {
    if (stored.state === "broken") return [`.codeneym/run/${id}/state.json`];
    if (stored.state === "missing" || stored.value.status !== "active") return [];
    return readStored(runPath(projectDir, id), isRun).state === "broken"
      ? [`.codeneym/run/${id}/run.json`]
      : [];
  });
}

export function newRun(
  workId: string,
  level: number,
  playbook: string,
  goal: string,
  now = new Date(),
): RunState {
  const at = now.toISOString();
  return {
    schema: RUN_SCHEMA,
    work: workId,
    level,
    playbook,
    chain: [{ playbook, reason: null, at }],
    goal,
    tasks: {},
    throughput: null,
    checkpoints: [],
    autonomy: null,
    verdicts: [],
    declined: [],
    createdAt: at,
    updatedAt: at,
  };
}

/** The files when a task was first handed out; a run from before `began` only has those of its last attempt. */
export function firstTree(t: RunTask): TreeState | null {
  return t.began !== undefined ? t.began : (t.dispatch?.tree ?? null);
}

/**
 * What became of the task's latest attempt. One that was started before attempts were kept has no entry, and gets none:
 * nobody knows when it began. Category and reason are only for BLOCKED and FAILED; without a new category, the one the
 * attempt has already stays.
 */
export function endAttempt(
  t: RunTask,
  outcome: TaskStatus,
  why: { category?: Category | null; claimed?: Category | null; reason?: string | null } = {},
): void {
  const last = t.history?.at(-1);
  if (last?.n !== t.attempt) return;
  const bad = outcome === "BLOCKED" || outcome === "FAILED";
  last.ended ??= new Date().toISOString();
  last.outcome = outcome;
  last.category = bad ? (why.category ?? last.category ?? "unknown") : null;
  last.reason = bad ? (why.reason ?? null) : null;
  if (why.claimed) last.claimed = why.claimed;
  if (!bad) delete last.claimed;
}

/** After a failure of these kinds, trying again isn't for Claude to decide. */
export const needsDecision = (c: Category | null | undefined): boolean =>
  c === "permission" || c === "approval" || c === "security";

/**
 * What somebody has to decide before the task is started again; null when nothing. The last attempt says it, not the
 * status, or deferring the task would settle it. What the worker's result said counts beside the lead's category.
 * Without a record of that attempt, only BLOCKED says something.
 */
export function openDecision(
  t: RunTask,
): (Pick<Attempt, "outcome"> & Partial<Pick<Attempt, "n" | "category" | "claimed" | "reason">>) | null {
  if (t.status !== "NOT_STARTED" && t.status !== "FAILED" && t.status !== "BLOCKED") return null;
  const last = t.history?.at(-1);
  if (last?.n !== t.attempt) return t.status === "BLOCKED" ? { outcome: "BLOCKED" } : null;
  const open =
    last.outcome === "BLOCKED" ||
    (last.outcome === "FAILED" && (needsDecision(last.category) || needsDecision(last.claimed)));
  return open ? last : null;
}

/** Remember the highest level and track of a run that has the newer rules. */
export function raisePeak(r: RunState, track: Track): void {
  if (!r.gates) return;
  const old = r.peak ?? { level: r.level, track };
  r.peak = {
    level: Math.max(old.level, r.level),
    track: TRACKS.indexOf(track) > TRACKS.indexOf(old.track) ? track : old.track,
  };
}

/** What Claude may do without asking, derived from what the user approved. */
export function autonomyName(r: RunState): "supervised" | "bounded" | "autonomous" {
  return r.autonomy?.armed ? "autonomous" : r.approvals?.length ? "bounded" : "supervised";
}

/** Read-modify-write run.json under a lock (parallel workers' results may be collected together). */
export function updateRun<T>(projectDir: string, workId: string, fn: (r: RunState) => T): T {
  const path = runPath(projectDir, workId);
  return withLock(path, () => {
    const r = loadRun(projectDir, workId);
    if (!r) throw new CnError("CN_RUN_NOT_FOUND", workId, 1);
    const out = fn(r);
    r.updatedAt = new Date().toISOString();
    if (r.checkpoints.length > MAX_CHECKPOINTS) r.checkpoints = r.checkpoints.slice(-MAX_CHECKPOINTS);
    writeJsonAtomic(path, r);
    return out;
  });
}

export function writeRun(projectDir: string, r: RunState): void {
  writeJsonAtomic(runPath(projectDir, r.work), r);
}

// ---- task graph ------------------------------------------------------------------------------

/** A dependency cycle as a list of ids (first = last), or null. Missing dependencies are ignored here. */
export function findCycle(tasks: Record<string, Pick<RunTask, "depends_on">>): string[] | null {
  const state = new Map<string, 1 | 2>(); // 1 visiting, 2 done
  const stack: string[] = [];
  const visit = (id: string): string[] | null => {
    const s = state.get(id);
    if (s === 2) return null;
    if (s === 1) return [...stack.slice(stack.indexOf(id)), id];
    state.set(id, 1);
    stack.push(id);
    for (const dep of tasks[id]?.depends_on ?? []) {
      if (!(dep in tasks)) continue;
      const c = visit(dep);
      if (c) return c;
    }
    stack.pop();
    state.set(id, 2);
    return null;
  };
  for (const id of Object.keys(tasks).sort()) {
    const c = visit(id);
    if (c) return c;
  }
  return null;
}

/** Dependencies that name no task in the run. */
export function missingDependencies(
  tasks: Record<string, Pick<RunTask, "depends_on">>,
): Array<[string, string]> {
  const out: Array<[string, string]> = [];
  for (const [id, t] of Object.entries(tasks))
    for (const d of t.depends_on) if (!(d in tasks)) out.push([id, d]);
  return out;
}

function idKey(id: string): number[] {
  return id
    .slice(1)
    .split(".")
    .map((n) => Number(n));
}

export function compareIds(a: string, b: string): number {
  const x = idKey(a);
  const y = idKey(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] ?? -1) - (y[i] ?? -1);
    if (d !== 0) return d;
  }
  return 0;
}

/** Topological order (dependencies first, ties by id). Throws on a cycle. */
export function topoOrder(tasks: Record<string, Pick<RunTask, "depends_on">>): string[] {
  const cycle = findCycle(tasks);
  if (cycle) throw new Error(`cycle: ${cycle.join(" → ")}`);
  const done = new Set<string>();
  const order: string[] = [];
  const ids = Object.keys(tasks).sort(compareIds);
  while (order.length < ids.length) {
    const next = ids.find(
      (id) => !done.has(id) && (tasks[id]!.depends_on ?? []).every((d) => done.has(d) || !(d in tasks)),
    );
    if (!next) break; // unreachable without a cycle
    done.add(next);
    order.push(next);
  }
  return order;
}

/**
 * Tasks that can be dispatched now: NOT_STARTED or FAILED, attempts left, every dependency VERIFIED, and no other
 * reason to wait (`waiting` in current.ts). Without `waits` it only knows the statuses and the attempts. What else is
 * running, which can keep a ready task back too, isn't looked at.
 */
export function readyTasks(
  r: Pick<RunState, "tasks" | "gates">,
  waits: Readonly<Record<string, readonly string[]>> = {},
): string[] {
  return Object.entries(r.tasks)
    .filter(
      ([id, t]) =>
        !waits[id]?.length &&
        (t.status === "NOT_STARTED" || t.status === "FAILED") &&
        !(t.dispatch && t.attempt >= MAX_ATTEMPTS) &&
        !(r.gates && openDecision(t)) &&
        t.depends_on.every((d) => r.tasks[d]?.status === "VERIFIED"),
    )
    .map(([id]) => id)
    .sort(compareIds);
}

export function statusCounts(r: Pick<RunState, "tasks">): Partial<Record<TaskStatus, number>> {
  const out: Partial<Record<TaskStatus, number>> = {};
  for (const t of Object.values(r.tasks)) out[t.status] = (out[t.status] ?? 0) + 1;
  return out;
}

/** Tasks that are neither VERIFIED nor DEFERRED, with their status. */
export function unfinished(r: Pick<RunState, "tasks">): string[] {
  return Object.entries(r.tasks)
    .filter(([, t]) => t.status !== "VERIFIED" && t.status !== "DEFERRED")
    .sort(([a], [b]) => compareIds(a, b))
    .map(([id, t]) => `${id} ${t.status}`);
}

// ---- autonomy contract -----------------------------------------------------------------------

/** The whole project, however it's written (`.`, `*`, `./**`), or a place outside it. */
function tooWide(scope: string): boolean {
  const s = normalisePath(scope);
  return /^(?:\*+(?:\/\*+)*)?$/.test(s) || /^(?:\/|[A-Za-z]:)/.test(s) || s.includes("..");
}

/** Validate an autonomy contract (AUTONOMY §2). Returns problems; empty means valid. */
export function validateAutonomy(v: unknown): string[] {
  const e: string[] = [];
  if (typeof v !== "object" || v === null || Array.isArray(v)) return ["contract must be a JSON object"];
  const a = v as Record<string, unknown>;
  const known = ["goal", "predicate", "scope", "limits", "ceiling", "stop_conditions"];
  for (const k of Object.keys(a)) if (!known.includes(k)) e.push(`unknown key ${k}`);
  if (typeof a.goal !== "string" || a.goal.trim().length < 5) e.push("goal must be a sentence");
  const p = a.predicate as Record<string, unknown> | undefined;
  if (!p || typeof p !== "object") e.push("predicate is required: a checkable completion condition");
  else if (p.type === "command") {
    if (typeof p.run !== "string" || !p.run.trim()) e.push("predicate.run must be the command to run");
    if (p.expect !== undefined && typeof p.expect !== "string") e.push("predicate.expect must be text");
  } else if (p.type !== "tasks-verified") e.push('predicate.type must be "command" or "tasks-verified"');
  if (!Array.isArray(a.scope) || a.scope.length === 0 || !a.scope.every((s) => typeof s === "string" && s))
    e.push("scope must list at least one path glob");
  else if (a.scope.some(tooWide))
    e.push("scope must name project paths, not everything or paths outside the project");
  const l = a.limits as Record<string, unknown> | undefined;
  if (!l || typeof l !== "object") e.push("limits are required");
  else {
    const mi = l.max_iterations;
    if (!Number.isInteger(mi) || (mi as number) < 1 || (mi as number) > 100)
      e.push("limits.max_iterations must be 1–100");
    const mf = l.max_consecutive_failures;
    if (!Number.isInteger(mf) || (mf as number) < 1 || (mf as number) > 5)
      e.push("limits.max_consecutive_failures must be 1–5");
    if (l.deadline !== null && l.deadline !== undefined && Number.isNaN(Date.parse(String(l.deadline))))
      e.push("limits.deadline must be null or an ISO date-time");
  }
  const c = a.ceiling as Record<string, unknown> | undefined;
  if (!c || typeof c !== "object") e.push("ceiling is required");
  else {
    if (c.push !== false) e.push("ceiling.push must be false: pushing always needs the user");
    if (!["none", "work-branch-only-with-yes"].includes(String(c.commits)))
      e.push('ceiling.commits must be "none" or "work-branch-only-with-yes"');
    if (typeof c.install !== "boolean") e.push("ceiling.install must be true or false");
    if (typeof c.network !== "boolean") e.push("ceiling.network must be true or false");
  }
  if (!Array.isArray(a.stop_conditions) || !a.stop_conditions.every((s) => typeof s === "string"))
    e.push("stop_conditions must be a list of text");
  return e;
}

export function defaultStopConditions(): string[] {
  return [
    "always-human action needed",
    "scope exceeded",
    "consecutive failure limit reached",
    "predicate unverifiable",
    "user says stop",
  ];
}

export const GOAL_REACHED = "goal reached (predicate passed)";

/** Apply one iteration outcome; returns the stop reason, or null to continue. */
export function tickAutonomy(
  s: AutonomyState,
  outcome: "pass" | "fail" | "done",
  now = new Date(),
  outside: readonly string[] = [],
): string | null {
  if (!s.armed) return "not armed";
  if (s.stopped) return s.stopped;
  s.iterations += 1;
  if (outside.length > 0)
    s.stopped = `changed outside the scope: ${outside.slice(0, 5).join(", ")}${outside.length > 5 ? ` and ${outside.length - 5} more` : ""}`;
  else if (outcome === "done") s.stopped = GOAL_REACHED;
  else if (outcome === "fail") {
    s.consecutiveFailures += 1;
    if (s.consecutiveFailures >= s.contract.limits.max_consecutive_failures)
      s.stopped = `${s.consecutiveFailures} consecutive failed iterations`;
  } else s.consecutiveFailures = 0;
  if (!s.stopped && s.iterations >= s.contract.limits.max_iterations)
    s.stopped = `iteration limit ${s.contract.limits.max_iterations} reached`;
  if (!s.stopped && s.contract.limits.deadline && now.getTime() > Date.parse(s.contract.limits.deadline))
    s.stopped = "deadline passed";
  if (s.stopped) s.armed = false;
  return s.stopped;
}
