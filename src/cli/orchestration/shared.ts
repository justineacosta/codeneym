// What the run, task and verdict commands have in common.

import { existsSync, readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { buildIndex } from "../../lib/capabilities.ts";
import { loadProjectConfig, trackGap } from "../../lib/config.ts";
import { newestRecords, someFiles } from "../../lib/current.ts";
import { CnError, type ErrorCode } from "../../lib/errors.ts";
import { type Files, filesAt, sameOwned } from "../../lib/fingerprint.ts";
import { writeFileAtomic } from "../../lib/fsx.ts";
import { currentLedger } from "../../lib/ledger.ts";
import { foldersIn, relativeInside, toPosix, workDir } from "../../lib/paths.ts";
import { loadRun, type RunState, type RunTask } from "../../lib/run.ts";
import {
  contractGaps,
  globsOverlap,
  parseResult,
  parseTask,
  renderTask,
  scopeViolations,
  TASK_ID_RE,
  type TaskContract,
  type TaskStatus,
} from "../../lib/task.ts";
import { committed } from "../../lib/tree.ts";
import { actor, sameActor } from "../../lib/verdicts.ts";
import { loadWork } from "../../lib/workspace.ts";
import { ignoredFiles, liveWorktree } from "../../lib/worktree.ts";
import { type Parsed, req } from "../args.ts";
import { optionalDataDir, pluginRoot, sessionId } from "../common.ts";

export function requireRun(root: string, id: string): RunState {
  const r = loadRun(root, id);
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

/** A worker's result, with everything that makes it unusable for this task in `errors`. */
export function readResult(path: string, id: string) {
  const text = readFileSync(path, "utf8");
  const res = parseResult(text);
  if (res.result.task && res.result.task !== id)
    res.errors.push(`result is for ${res.result.task}, not ${id}`);
  return { text, ...res };
}

/** Was this file written before the task was handed out? */
export function beforeDispatch(t: RunTask, file: string): boolean {
  // A second of tolerance: file systems keep coarser times than the clock.
  return !!t.dispatch && statSync(file).mtimeMs < Date.parse(t.dispatch.at) - 1000;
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
    ...(prev?.began !== undefined && !t.files_owned.length ? { began: prev.began } : {}),
    verified: prev?.verified ?? null,
    scopeViolations: prev?.scopeViolations ?? [],
    ...(prev?.accepted ? { accepted: prev.accepted } : {}),
    ...(prev?.history ? { history: prev.history } : {}),
    ...(prev?.past ? { past: prev.past } : {}),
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

/**
 * A task is looked at before the lock is taken, because git is slow. Under the lock it has to be the same still:
 * another command may have moved it on meanwhile.
 */
export function requireSame(id: string, before: RunTask, now: RunTask): void {
  const key = (t: RunTask) =>
    JSON.stringify([
      t.status,
      t.dispatch?.at,
      t.worktree,
      t.collected,
      t.files_owned,
      t.scopeViolations,
      t.byHand,
    ]);
  if (key(before) !== key(now))
    throw new CnError(
      "CN_TASK_TRANSITION",
      `${id} was changed by another command just now (${before.status} → ${now.status}); look at \`run show\` and try again`,
      8,
    );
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

/** One line without control or invisible characters, cut when it is long. */
function plain(text: string, max: number): string {
  const one = text
    .replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  return one.length > max ? `${one.slice(0, max - 1)}…` : one;
}

/** Text from a contract or the project's config, as it goes into a message: clearly somebody else's words. */
export const quoted = (text: string) => `"${plain(text, 80).replace(/"/g, "'")}"`;

/** Problems that make a contract unfit to hand out, apart from its dependencies. */
export function contractProblems(id: string, c: ReturnType<typeof loadContract>): string[] {
  const errs = [...c.errors];
  if (c.task.id !== id) errs.push(`header id ${quoted(c.task.id)} does not match file name ${id}`);
  if (c.task.owner !== "main" && c.task.files_owned.length === 0 && /implementer/.test(c.task.owner))
    errs.push("files_owned is empty: an implementer needs files it may change");
  const gaps = contractGaps(c.body);
  if (gaps.length)
    errs.push(
      `placeholders not filled in: ${gaps.join(", ")} (template text; an optional section may be deleted)`,
    );
  return errs.map((e) => plain(e, 300));
}

/** Refuses in runs that have the newer rules; in older ones the finding is a warning, which this returns. */
export function refuseOrWarn(r: RunState, code: ErrorCode, what: string): string {
  if (r.gates) throw new CnError(code, what, 8);
  return `WARNING: ${what}`;
}

/** How many single letters differ between two names. */
function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++)
      next.push(Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1)));
    row = next;
  }
  return row[b.length]!;
}

/** All valid names, or the closest ones to a wrong one when there are many. */
function suggestions(name: string, names: readonly string[]): string {
  if (names.length <= 10) return `use one of ${names.join(", ")}`;
  const far = new Map(names.map((x) => [x, distance(name, x)]));
  const near = [...names].sort((a, b) => far.get(a)! - far.get(b)!).slice(0, 5);
  return `closest: ${near.join(", ")}; \`capabilities --unrouted\` lists all`;
}

const OWN = "codeneym:";

/** Does the project or the user have a skill or agent of this name, outside of plugins? */
export function hasOwn(root: string, kind: "skills" | "agents", name: string): boolean {
  if (!/^[A-Za-z0-9_-]+$/.test(name)) return false;
  const file = kind === "skills" ? join(name, "SKILL.md") : `${name}.md`;
  const user = process.env.CLAUDE_CONFIG_DIR || join(homedir(), ".claude");
  return [join(root, ".claude"), user].some((dir) => existsSync(join(dir, kind, file)));
}

/**
 * What is wrong with the names in a contract: an agent of codeneym that the index doesn't have, or a skill that neither
 * the index nor the project or the user has. Those of other plugins and Claude Code's own agents aren't in the index,
 * so they are taken as they are.
 */
export function unknownNames(
  p: Parsed,
  root: string,
): (t: Pick<TaskContract, "owner" | "skills">) => string[] {
  const ix = buildIndex(pluginRoot(p));
  const agents = ix.agents.map((a) => OWN + a.name);
  const skills = ix.skills.map((k) => k.name);
  return (t) => {
    const out: string[] = [];
    const owner = t.owner.trim();
    if (agents.length && owner.startsWith(OWN) && !agents.includes(owner))
      out.push(`no agent ${quoted(owner)} (${suggestions(owner, agents)}, or main)`);
    for (const k of t.skills) {
      const given = k.trim();
      const name = given.startsWith(OWN) ? given.slice(OWN.length) : given;
      const known =
        skills.includes(name) || (name === given && (given.includes(":") || hasOwn(root, "skills", name)));
      if (skills.length && !known) out.push(`no skill ${quoted(given)} (${suggestions(name, skills)})`);
    }
    return out;
  };
}

/** Says which of a task's files the project wants on a stricter track than the run is on now; null when none. */
export function belowTrack(root: string, work: string): (files: readonly string[]) => string | null {
  const { config } = loadProjectConfig(root);
  const track = loadWork(root, work)?.track ?? "standard";
  const known = foldersIn(root);
  return (files) => {
    const gap = trackGap(config, track, files, (f, rule) => globsOverlap(f, rule, known));
    return (
      gap &&
      `${quoted(gap.path)} may fall under ${quoted(gap.rule)}, where the project wants track ${gap.track}, and this run is on ${track}. Raise it: \`workspace update --work ${work} --track ${gap.track}\``
    );
  };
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

/** Was a task's work done, or meant to be done, somewhere else than in the main tree? */
export const doneElsewhere = (t: RunTask) => t.isolation === "worktree" || !!t.worktree;

/** Which of these files are the task's own. Only the main conversation can have a task that says none and owns all. */
export function ownFiles(t: Pick<RunTask, "owner" | "files_owned">, files: readonly string[]): string[] {
  if (!t.files_owned.length) return actor(t.owner) === "main" ? [...files] : [];
  const others = new Set(scopeViolations(files, t.files_owned));
  return files.filter((f) => !others.has(f));
}

/** What the worker changed of its task's own files; null when nobody knows. */
export function ownChanges(t: RunTask): string[] | null {
  const open = new Set(t.scopeViolations);
  if (t.work) return Object.keys(t.work.after).filter((f) => !open.has(f));
  return t.changed ? ownFiles(t, t.changed) : null;
}

/** The task's files as the main tree has them. */
function filesHere(root: string, files: readonly string[]): Files {
  const now = files.length ? filesAt(root, files) : {};
  if (!now) throw new CnError("CN_GIT_FAILED", "the files in the main tree couldn't be read; try again");
  return now;
}

/**
 * For the moment a merge is recorded: `without` gets what the main tree's last commit has where the merged file is
 * something else, because undoing the merge brings that back. `asCommitted`: files that are what the last commit has,
 * but not what the worker left. Without `byHand`, only files that are as the worker left them count as merged.
 */
export function merged(
  root: string,
  t: RunTask,
  byHand = false,
): { without: NonNullable<RunTask["without"]>; asCommitted: string[] } {
  const known = new Map(Object.entries(t.without ?? {}));
  const asCommitted: string[] = [];
  if (t.work) {
    const { before, after } = t.work;
    const mine = ownChanges(t) ?? [];
    const now = filesHere(root, mine);
    const head = committed(root, "HEAD", mine);
    for (const f of mine) {
      const old = head.get(f)!;
      if (old === after[f] || !(byHand || now[f] === after[f])) continue;
      if (old === now[f]) asCommitted.push(f);
      else if (old !== before[f]) known.set(f, [...new Set([...(known.get(f) ?? []), old])]);
    }
  }
  return { without: Object.fromEntries(known), asCommitted };
}

export interface Away {
  /** The task's files that the main tree doesn't have as the worker left them. */
  files: string[];
  /** The task's files that are what they were without the worker's change. */
  untouched: string[];
}

/**
 * Compares the main tree with what the worker did; null when that isn't on record. Once the task was integrated, a
 * file that is neither the worker's version nor an old one was changed since, so it counts as here. An old one
 * counts only if the lead left it so on purpose, or if a task was VERIFIED with it after this one was: only then can
 * that have built on this one's work.
 */
export function away(root: string, r: RunState, id: string): Away | null {
  const t = r.tasks[id]!;
  if (!t.work) return null;
  const { before, after } = t.work;
  const mine = ownChanges(t) ?? [];
  const now = filesHere(root, mine);
  const since = t.integrated;
  const known = new Map(Object.entries(t.without ?? {}));
  const untouched = mine.filter((f) => now[f] === before[f] || known.get(f)?.includes(now[f]!));
  const said = newestRecords(r, since ? untouched : [], new Set(ignoredFiles(root, null, untouched)));
  /** In older runs a task can be VERIFIED without its files, so there its own record proves nothing. */
  const own = [...(t.past ?? []), t.verified].flatMap((v) => (v && since && v.at >= since ? [v.at] : []));
  const verifiedSo = (f: string) => {
    const x = said.get(f);
    return !!x && x.value === now[f] && own.some((at) => at <= x.at) && (x.by !== id || !!r.gates);
  };
  const files = mine.filter(
    (f) =>
      now[f] !== after[f] && (untouched.includes(f) ? !t.untouched?.includes(f) && !verifiedSo(f) : !since),
  );
  return { files, untouched };
}

/** The command that records a merge by hand. */
export const byHandCommand = (id: string) =>
  `\`task integrate --id ${id} --by-hand --reason "<what you merged>"\``;

/** What to do about files that `task integrate` doesn't copy. Never how to put them into git. */
export const leftBehind = (id: string, ignored: readonly string[], wt: string | null) =>
  `git ignores ${someFiles(ignored)}, so \`task integrate\` leaves ${ignored.length > 1 ? "them" : "it"} behind${wt ? ` in ${toPosix(wt)}` : ""}: copy what is needed yourself, then record that: ${byHandCommand(id)}`;

/**
 * Says which of a finished task's changes aren't in the main tree and how they get there; null when all are. Doesn't
 * need the worktree. Uses git, so never call it inside a lock.
 */
export function notIntegrated(p: Parsed, root: string, r: RunState, id: string): string | null {
  const t = r.tasks[id]!;
  if (t.status !== "IMPLEMENTED_NOT_VERIFIED" && t.status !== "VERIFIED") return null;
  if (!doneElsewhere(t)) return null;
  if (!t.files_owned.length && readOnlyTasks(p)(t)) return null;
  const missing = away(root, r, id);
  const changed = missing ? missing.files : ownChanges(t);
  if (changed && !changed.length) return null;
  if (!missing) {
    // Older records: only when it was integrated, and what all of the task's files were.
    if (t.integrated) return null;
    if (!t.worktree)
      return `${id} was meant for a worktree but was collected without --from, so nobody knows what changed, or where. Ways on: ${collectAgain(id)}`;
    if (t.collected && sameOwned(root, t.files_owned, t.collected)) return null;
  }
  const wt = liveWorktree(root, t.worktree);
  const what = `${id} changed ${changed ? someFiles(changed) : "files"} in ${t.worktree}`;
  if (!wt)
    return `${what}, which is gone, and the main tree doesn't have that. If you merged it by hand, record that: ${byHandCommand(id)}; otherwise set ${id} to FAILED and dispatch it again`;
  const ignored = changed ? ignoredFiles(root, wt, changed) : [];
  const copied = !changed || ignored.length < changed.length;
  return [
    `${what}, and the main tree doesn't have that`,
    copied
      ? `Bring it over: \`task integrate --id ${id}\`; or, if you merged it by hand, record that: ${byHandCommand(id)}`
      : "",
    ignored.length ? leftBehind(id, ignored, null) : "",
  ]
    .filter(Boolean)
    .join(". ");
}

/** What is left to do after a result was collected without the worktree it came from. */
export const collectAgain = (id: string) =>
  `collect it from its worktree: \`task collect --id ${id} --from <its worktree path>\`; or bring its files into the main tree yourself and record that: ${byHandCommand(id)}`;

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
 * Did the lead change a task's files after its worker handed them in, or merge them by hand? Then the lead is an
 * author too, and its approval isn't independent (F-15). Compares content, so copying the worker's files
 * unchanged is fine.
 */
export function editedByLead(root: string, t: RunTask, by: string): boolean {
  if (actor(by) !== "main") return false;
  if (t.byHand) return true;
  return !!t.collected && !sameOwned(root, t.files_owned, t.collected);
}

/** What made the lead an author, after "its files". */
export const leadsPart = (t: RunTask) =>
  t.byHand ? "were merged by hand" : "changed after the worker's result was collected";

/**
 * Did the hooks see the agent finish that a verdict names? Undefined when that can't be known: no record, a
 * name that isn't one of codeneym's agents, or a task that began in another session. For a verdict on the `whole` change
 * also when the agent finished before the last edit: then it can't have seen all of it.
 */
export function agentSeen(
  p: Parsed,
  root: string,
  by: string,
  t: RunTask | null,
  whole = false,
): boolean | undefined {
  const dir = optionalDataDir(p);
  if (!dir) return undefined;
  const agent = buildIndex(pluginRoot(p)).agents.find((a) => sameActor(a.name, by));
  if (!agent) return undefined;
  const sid = sessionId(p, root);
  const l = currentLedger(dir, sid);
  if (!l?.agents || (t?.dispatch?.session && t.dispatch.session !== sid)) return undefined;
  const last = l.agents.findLast((x) => sameActor(x.type, by) && x.at >= (t?.dispatch?.at ?? ""));
  if (!last) return false;
  return whole && l.lastEdit && last.at < l.lastEdit.at ? undefined : true;
}

/** The shipped playbooks; refuses a name that is neither one of them nor `custom`. */
export function knownPlaybook(p: Parsed, name: string) {
  const { playbooks } = buildIndex(pluginRoot(p));
  if (playbooks.length && name !== "custom" && !playbooks.some((x) => x.name === name))
    throw new CnError(
      "CN_ARG_INVALID",
      `no playbook "${name}"; use one of ${playbooks.map((x) => x.name).join(", ")}, or custom`,
      2,
    );
  return playbooks;
}
