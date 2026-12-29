// Does VERIFIED still hold for the files as they are, and what keeps an open task from starting?
// `freshness` and `waiting` answer from the run and the files they are given. `currentFiles` does the slow part, with
// git, so it is called before a lock is taken.

import { type Ask, type Files, lookUp, ownedDigest } from "./fingerprint.ts";
import { compareIds, findCycle, firstTree, openDecision, type RunState, type RunTask } from "./run.ts";
import { MAX_ATTEMPTS, scopeViolations } from "./task.ts";
import { GONE, type TreeState } from "./tree.ts";
import { changedSince, snapshot } from "./worktree.ts";

/**
 * `unread`: there is something to compare with, but looking at the files failed, so another try can settle it.
 * current: every file is what the newest VERIFIED record for it says. stale: `changed` aren't.
 * unknown: there is nothing to compare with, or the files couldn't be looked at.
 */
export type Freshness = { state: "current" | "stale" | "unknown"; changed: string[]; unread?: true };

const valueIn = (files: Files, f: string) => (Object.hasOwn(files, f) ? files[f]! : GONE);

/** The files as they are, by task: null when they couldn't be read. `unlisted`: those that git ignores. */
export interface NowFiles {
  now: Record<string, Files | null>;
  /** Of the tasks whose files are too many to list: one value for all of them, null when they couldn't be read. */
  digests?: Record<string, string | null>;
  unlisted: ReadonlySet<string>;
}

/**
 * The files of VERIFIED tasks as they are now, with one listing and one hash call for all of them: those a task owns,
 * and those in its record, which git may ignore since. Tasks that can't be compared are left out: those without a
 * fingerprint, and those whose folders had nothing and now have ignored files only.
 */
export function currentFiles(
  cwd: string,
  r: RunState,
  ids: readonly string[] = Object.keys(r.tasks),
): NowFiles {
  const now: NowFiles["now"] = {};
  const asks: Record<string, Ask> = {};
  const had = (id: string) => Object.keys(r.tasks[id]?.verified?.files ?? {});
  const digests: Record<string, string | null> = {};
  for (const id of ids) {
    const t = r.tasks[id];
    if (t?.status === "VERIFIED" && t.verified?.digest) digests[id] = ownedDigest(cwd, t.files_owned);
    if (t?.status !== "VERIFIED" || !t.verified?.files) continue;
    if (t.files_owned.length) asks[id] = { owned: t.files_owned, files: had(id) };
    else if (had(id).length) asks[id] = { files: had(id) };
    else now[id] = {};
  }
  if (!Object.keys(asks).length) return { now, digests, unlisted: new Set() };
  // No limit: only what is stored has one, and a folder that grew past it is still stale.
  const { prints, unlisted } = lookUp(cwd, asks, Number.POSITIVE_INFINITY, true);
  for (const [id, p] of Object.entries(prints)) if (p.files || p.why !== "only ignored") now[id] = p.files;
  return { now, digests, unlisted };
}

/** What the newest VERIFIED record that covers a file says about it; no `value` when it has no fingerprint. */
export interface Said {
  by: string;
  at: string;
  value: string | null;
}

/** Newest record first; of two made at the same moment, the one with the higher id counts. */
const newestFirst = (r: RunState) =>
  Object.entries(r.tasks)
    .filter(([, t]) => t.status === "VERIFIED")
    .sort(([a, x], [b, y]) => {
      const [p, q] = [x.verified?.at ?? "", y.verified?.at ?? ""];
      return p === q ? compareIds(b, a) : p < q ? 1 : -1;
    });

export function newestRecords(
  r: RunState,
  files: readonly string[],
  unlisted: ReadonlySet<string> = new Set(),
): Map<string, Said> {
  const out = new Map<string, Said>();
  let left = files;
  for (const [by, t] of newestFirst(r)) {
    const then = t.verified?.files;
    // A task that owns a folder answers for all of it: a file it has no value for was gone. Only ignored files
    // weren't looked at then.
    const outside = new Set(t.files_owned.length ? scopeViolations(left, t.files_owned) : left);
    const next: string[] = [];
    for (const f of left) {
      const has = !!then && Object.hasOwn(then, f);
      if (has || (!outside.has(f) && !unlisted.has(f)))
        out.set(f, { by, at: t.verified?.at ?? "", value: then ? valueIn(then, f) : null });
      else next.push(f);
    }
    left = next;
  }
  return out;
}

/** Of each VERIFIED task: are its files what they were? `now` has the files as they are, by task (`currentFiles`). */
export function freshness(
  r: RunState,
  now: Record<string, Files | null>,
  unlisted: ReadonlySet<string> = new Set(),
  digests: Record<string, string | null> = {},
): Record<string, Freshness> {
  const done = newestFirst(r);
  const files: Record<string, string[]> = {};
  for (const [id, t] of done) {
    const then = t.verified?.files;
    const here = now[id];
    if (then && here)
      files[id] = [...new Set([...Object.keys(then), ...(t.files_owned.length ? Object.keys(here) : [])])];
  }
  const said = newestRecords(r, [...new Set(Object.values(files).flat())], unlisted);
  const out: Record<string, Freshness> = {};
  for (const [id, t] of done.sort(([a], [b]) => compareIds(a, b))) {
    const mine = files[id];
    const whole = t.verified?.digest;
    if (whole && Object.hasOwn(digests, id)) {
      const here = digests[id];
      out[id] = !here
        ? { state: "unknown", changed: [], unread: true }
        : here === whole
          ? { state: "current", changed: [] }
          : { state: "stale", changed: [...t.files_owned] };
      continue;
    }
    if (!mine) {
      out[id] = { state: t.verified?.state === "accepted" ? "current" : "unknown", changed: [] };
      if (t.verified?.files && now[id] === null) out[id].unread = true;
      continue;
    }
    const then = t.verified!.files!;
    const here = now[id]!;
    // Without a newer fingerprint, a file that is still as this task left it is fine; another one can't be judged.
    const differs = mine.filter((f) => valueIn(here, f) !== (said.get(f)?.value ?? valueIn(then, f)));
    const changed = differs.filter((f) => said.get(f)?.value !== null).sort();
    out[id] = { state: changed.length ? "stale" : differs.length ? "unknown" : "current", changed };
  }
  return out;
}

/** Every task this one builds on, directly or not, in the order of their ids. */
export function dependencies(tasks: RunState["tasks"], id: string): string[] {
  const seen = new Set<string>();
  const stack = [...(tasks[id]?.depends_on ?? [])];
  while (stack.length) {
    const d = stack.pop()!;
    if (d === id || seen.has(d) || !tasks[d]) continue;
    seen.add(d);
    stack.push(...tasks[d].depends_on);
  }
  return [...seen].sort(compareIds);
}

/**
 * The tasks that have to be VERIFIED before this one can start: on each way down its dependencies, the first that
 * isn't. `under`: the VERIFIED task that builds on it, or null for a dependency of the task itself.
 */
export function unmet(r: RunState, id: string): Array<{ id: string; status: string; under: string | null }> {
  const out: ReturnType<typeof unmet> = [];
  const seen = new Set([id]);
  const queue: Array<[string, string | null]> = (r.tasks[id]?.depends_on ?? []).map((d) => [d, null]);
  for (const [d, under] of queue) {
    if (seen.has(d)) continue;
    seen.add(d);
    const t = r.tasks[d];
    if (t?.status === "VERIFIED") queue.push(...t.depends_on.map((x): [string, string] => [x, d]));
    else out.push({ id: d, status: t?.status ?? "missing", under });
  }
  return out.sort((a, b) => compareIds(a.id, b.id));
}

/** Tasks that were handed out and may have changed their files without being VERIFIED since. */
const underWay = (t: RunTask) => t.dispatch !== null && t.status !== "VERIFIED" && t.status !== "DEFERRED";

/** By task, what those without `files_owned` changed (`ownEdits`). */
type Edits = Record<string, readonly string[]>;

/** Which of these files are this task's: those it owns or, without `files_owned`, those it changed. */
function filesOf(r: RunState, id: string, files: readonly string[], own: Edits): string[] {
  const { files_owned } = r.tasks[id]!;
  const mine = new Set(own[id]);
  const others = new Set(files_owned.length ? scopeViolations(files, files_owned) : []);
  return files.filter((f) => (files_owned.length ? !others.has(f) : mine.has(f)));
}

/**
 * What unfinished tasks without `files_owned` changed since they were first handed out, by task. Uses git, but only
 * when there is such a task; `now` is a snapshot of the files, if there is one already.
 */
export function ownEdits(cwd: string, r: RunState, now: TreeState | null = null): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  let look = now;
  for (const [id, t] of Object.entries(r.tasks)) {
    const first = underWay(t) && !t.files_owned.length ? firstTree(t) : null;
    if (!first) continue;
    look ??= snapshot(cwd);
    if (look) out[id] = changedSince(cwd, first, look) ?? [];
  }
  return out;
}

/** The tasks this one builds on whose files couldn't be read just now. */
export function unreadBelow(r: RunState, id: string, fresh: Record<string, Freshness>): string[] {
  return dependencies(r.tasks, id).filter((d) => fresh[d]?.unread);
}

export interface Below {
  /** The stale tasks this one builds on, with the files that changed. */
  stale: Array<[string, string[]]>;
  /** Changed files that don't keep it from starting: another task on the same stale one is changing them. */
  shared: Array<{ task: string; files: string[]; of: string }>;
}

/**
 * What changed under a task. From its second attempt on, two things don't keep it from starting: its own changes
 * (`own` has those of tasks without `files_owned`), and those of other unfinished tasks that build on the same one.
 */
export function staleBelow(
  r: RunState,
  id: string,
  fresh: Record<string, Freshness>,
  own: Edits = {},
): Below {
  const out: Below = { stale: [], shared: [] };
  const t = r.tasks[id];
  for (const d of dependencies(r.tasks, id)) {
    if (fresh[d]?.state !== "stale") continue;
    let files = fresh[d].changed;
    if (t?.dispatch) {
      const mine = filesOf(r, id, files, own);
      files = files.filter((f) => !mine.includes(f));
      for (const k of Object.keys(r.tasks).sort(compareIds)) {
        if (k === id || !underWay(r.tasks[k]!) || !dependencies(r.tasks, k).includes(d)) continue;
        const theirs = filesOf(r, k, files, own);
        if (theirs.length) out.shared.push({ task: k, files: theirs, of: d });
        files = files.filter((f) => !theirs.includes(f));
      }
    }
    if (files.length) out.stale.push([d, files]);
  }
  return out;
}

/** Unfinished tasks that one of these files belongs to, so that finishing them can settle the change. */
export function changing(r: RunState, id: string, files: readonly string[], own: Edits): string[] {
  return Object.keys(r.tasks)
    .filter((k) => k !== id && underWay(r.tasks[k]!) && filesOf(r, k, files, own).length > 0)
    .sort(compareIds);
}

/** Some of the files, for a line of text. */
export function someFiles(files: readonly string[], most = 10): string {
  return files.length > most
    ? `${files.slice(0, most).join(", ")} and ${files.length - most} more`
    : files.join(", ");
}

/** Which decision a task waits for, with the category and the reason given then; null when it waits for none. */
export function decisionText(t: RunTask): string | null {
  const open = openDecision(t);
  if (!open) return null;
  if (!open.n) return "it is BLOCKED, a decision is open";
  const why = open.reason ? `: "${open.reason.replace(/"/g, "'")}"` : "";
  return `attempt ${open.n} ${open.outcome === "BLOCKED" ? "was BLOCKED" : "FAILED"}, a decision is open (category ${open.category}${open.claimed ? `, the result said ${open.claimed}` : ""}${why})`;
}

/**
 * Why open tasks can't start: task → reasons. Tasks that can start, are running or are finished aren't in it.
 * `own`: see `staleBelow`.
 */
export function waiting(
  r: RunState,
  fresh: Record<string, Freshness>,
  own: Edits = {},
): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  const cycle = findCycle(r.tasks);
  for (const id of Object.keys(r.tasks).sort(compareIds)) {
    const t = r.tasks[id]!;
    const why: string[] = [];
    if (t.status === "IMPLEMENTED_NOT_VERIFIED" && t.scopeViolations.length)
      why.push(`a decision is open about files outside the task: ${someFiles(t.scopeViolations)}`);
    // In an older run `task dispatch` only warns, but a BLOCKED task was never ready there either.
    const decision = r.gates || t.status === "BLOCKED" ? decisionText(t) : null;
    if (decision) why.push(decision);
    if (t.status === "NOT_STARTED" || t.status === "FAILED" || t.status === "BLOCKED") {
      // Older runs were started without the rules on indirect and stale ones: there `task dispatch` only warns.
      for (const d of unmet(r, id)) if (r.gates || !d.under) why.push(`${d.id} is ${d.status}`);
      if (cycle?.includes(id)) why.push(`it is in a dependency cycle: ${cycle.join(" → ")}`);
      const unread = r.gates ? unreadBelow(r, id, fresh) : [];
      if (unread.length) why.push(`the files of ${unread.join(" and ")} couldn't be read, try again`);
      if (r.gates)
        for (const [d, files] of staleBelow(r, id, fresh, own).stale)
          why.push(`${d} is stale (${someFiles(files)})`);
      if (t.dispatch && t.attempt >= MAX_ATTEMPTS)
        why.push(`it used ${t.attempt} of ${MAX_ATTEMPTS} attempts`);
    }
    if (why.length) out[id] = why;
  }
  return out;
}
