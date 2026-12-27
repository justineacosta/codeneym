// What the run, task and verdict commands have in common.

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { buildIndex } from "../../lib/capabilities.ts";
import { CnError } from "../../lib/errors.ts";
import { writeFileAtomic } from "../../lib/fsx.ts";
import { currentLedger } from "../../lib/ledger.ts";
import { ownedContent } from "../../lib/patch-id.ts";
import { relativeInside, toPosix, workDir } from "../../lib/paths.ts";
import { type RunState, type RunTask, readRun } from "../../lib/run.ts";
import {
  contractGaps,
  parseTask,
  renderTask,
  TASK_ID_RE,
  type TaskContract,
  type TaskStatus,
} from "../../lib/task.ts";
import { actor, sameActor } from "../../lib/verdicts.ts";
import { type Parsed, req } from "../args.ts";
import { optionalDataDir, pluginRoot, sessionId } from "../common.ts";

export function requireRun(root: string, id: string): RunState {
  const r = readRun(root, id);
  if (!r) throw new CnError("CN_RUN_NOT_FOUND", id, 1);
  return r;
}

export function taskId(p: Parsed): string {
  const id = req(p, "id");
  if (!TASK_ID_RE.test(id))
    throw new CnError("CN_ARG_INVALID", `--id must look like T3 or T3.1, got ${JSON.stringify(id)}`, 2);
  return id;
}

export function contractPath(root: string, work: string, id: string): string {
  return join(workDir(root, work), `task-${id}.md`);
}

export function resultPath(root: string, work: string, id: string): string {
  return join(workDir(root, work), `task-${id}-result.md`);
}

export function rel(root: string, abs: string): string {
  return relativeInside(root, abs) ?? toPosix(abs);
}

export function loadContract(root: string, work: string, id: string) {
  const path = contractPath(root, work, id);
  if (!existsSync(path)) throw new CnError("CN_TASK_NOT_FOUND", `${id} (no ${rel(root, path)})`, 1);
  return { path, ...parseTask(readFileSync(path, "utf8")) };
}

export function runTaskFrom(t: TaskContract, prev?: RunTask): RunTask {
  return {
    status: prev?.status ?? t.status,
    owner: t.owner,
    depends_on: t.depends_on,
    files_owned: t.files_owned,
    isolation: t.isolation,
    ...(t.arena ? { arena: t.arena } : {}),
    attempt: prev?.attempt ?? t.attempt,
    dispatch: prev?.dispatch ?? null,
    verified: prev?.verified ?? null,
    scopeViolations: prev?.scopeViolations ?? [],
    updatedAt: new Date().toISOString(),
  };
}

/** Write the CLI-owned fields (status, attempt) back into the contract header. */
export function syncContract(
  root: string,
  work: string,
  id: string,
  status: TaskStatus,
  attempt: number,
  more: Partial<TaskContract> = {},
): void {
  const c = loadContract(root, work, id);
  writeFileAtomic(c.path, renderTask({ ...c.task, status, attempt, ...more }, c.body));
}

export const STILL_PLANNED: readonly TaskStatus[] = ["NOT_STARTED", "FAILED", "BLOCKED", "DEFERRED"];

/**
 * The run with what its contracts say now: contracts are edited by hand until they are dispatched, so a
 * graph from run.json alone would miss files and dependencies. From the dispatch on, the recorded values count.
 */
export function withContracts(root: string, r: RunState): RunState {
  const tasks: RunState["tasks"] = {};
  for (const [id, t] of Object.entries(r.tasks)) {
    tasks[id] = t;
    const path = contractPath(root, r.work, id);
    if (!STILL_PLANNED.includes(t.status) || !existsSync(path)) continue;
    const c = parseTask(readFileSync(path, "utf8"));
    if (c.errors.length || c.task.id !== id) continue;
    const { owner, depends_on, files_owned, isolation, arena } = c.task;
    tasks[id] = { ...t, owner, depends_on, files_owned, isolation };
    if (arena) tasks[id].arena = arena;
    else delete tasks[id].arena;
  }
  return { ...r, tasks };
}

/** Problems that make a contract unfit to hand out, apart from its dependencies. */
export function contractProblems(id: string, c: ReturnType<typeof loadContract>): string[] {
  const errs = [...c.errors];
  if (c.task.id !== id) errs.push(`header id ${c.task.id} does not match file name ${id}`);
  if (c.task.owner !== "main" && c.task.files_owned.length === 0 && /implementer/.test(c.task.owner))
    errs.push("files_owned is empty: an implementer needs files it may change");
  const gaps = contractGaps(c.body);
  if (gaps.length)
    errs.push(
      `placeholders not filled in: ${gaps.join(", ")} (template text; an optional section may be deleted)`,
    );
  return errs;
}

/** Is this a task that can't change files: no files of its own, and an agent without edit tools? */
export function readOnlyTasks(p: Parsed): (t: Pick<RunTask, "owner" | "files_owned">) => boolean {
  const names = new Set(
    buildIndex(pluginRoot(p))
      .agents.filter((a) => a.tools && !/\b(?:Edit|Write|NotebookEdit)\b/.test(a.tools))
      .map((a) => `codeneym:${a.name}`),
  );
  return (t) => t.files_owned.length === 0 && names.has(t.owner);
}

export function ledgerGen(p: Parsed, root: string): { gen: number | null; session: string | null } {
  const dir = optionalDataDir(p);
  if (!dir) return { gen: null, session: null };
  try {
    const sid = sessionId(p, root);
    const l = currentLedger(dir, sid);
    return { gen: l ? l.gen : null, session: sid };
  } catch {
    return { gen: null, session: null };
  }
}

/** Walk dependencies: is `to` reachable from `from`? */
export function reaches(
  tasks: Record<string, Pick<RunTask, "depends_on">>,
  from: string,
  to: string,
): boolean {
  const seen = new Set<string>();
  const stack = [from];
  while (stack.length) {
    const cur = stack.pop()!;
    if (cur === to) return true;
    if (seen.has(cur)) continue;
    seen.add(cur);
    stack.push(...(tasks[cur]?.depends_on ?? []));
  }
  return false;
}

/**
 * Did the lead change a task's files after its worker handed them in? Then the lead is an author too,
 * and its approval isn't independent (F-15). Compares content, so merging or copying the worker's
 * files unchanged is fine.
 */
export function editedByLead(root: string, t: RunTask, by: string): boolean {
  if (actor(by) !== "main" || !t.collected) return false;
  return ownedContent(root, t.files_owned) !== t.collected;
}

/**
 * Did the hooks see the agent finish that a verdict names? Undefined when that can't be known: no record, a
 * name that isn't one of codeneym's agents, or a task that began in another session.
 */
export function agentSeen(p: Parsed, root: string, by: string, t: RunTask | null): boolean | undefined {
  const dir = optionalDataDir(p);
  if (!dir) return undefined;
  const agent = buildIndex(pluginRoot(p)).agents.find((a) => sameActor(a.name, by));
  if (!agent) return undefined;
  const sid = sessionId(p, root);
  const seen = currentLedger(dir, sid)?.agents;
  if (!seen || (t?.dispatch?.session && t.dispatch.session !== sid)) return undefined;
  return seen.some((x) => sameActor(x.type, by) && x.at >= (t?.dispatch?.at ?? ""));
}
