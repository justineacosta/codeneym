// Where a run's tasks stand: which still hold, which wait and why, which can start. `run show` and the `task` commands
// say the same, because both ask here.

import { existsSync } from "node:fs";
import {
  currentFiles,
  type Freshness,
  freshness,
  ownEdits,
  someFiles,
  staleBelow,
  waiting,
} from "../../lib/current.ts";
import { safeSessionId, toPosix } from "../../lib/paths.ts";
import { compareIds, type RunState, type RunTask, readyTasks } from "../../lib/run.ts";
import { MAX_ATTEMPTS } from "../../lib/task.ts";
import { readRecordedSession } from "../../lib/workspace.ts";
import { worktrees } from "../../lib/worktree.ts";
import { type Parsed, str } from "../args.ts";
import { unapproved } from "./approve.ts";
import {
  beforeDispatch,
  belowTrack,
  contractPath,
  contractProblems,
  loadContract,
  rel,
  resultPath,
  STILL_PLANNED,
  unknownNames,
} from "./shared.ts";

/** Which VERIFIED tasks still hold, why open ones wait, and which can be handed out. */
export interface Standing {
  freshness: Record<string, Freshness>;
  waiting: Record<string, string[]>;
  ready: string[];
  /** Tasks that another session started and that are IN_PROGRESS, and how to go on. */
  sessionNotes: Record<string, string>;
}

/** The session that asks; null when only the recorded one is known, which is the one that started last. */
function askingSession(p: Parsed): string | null {
  const given = str(p, "session");
  return given && !given.includes("${") ? safeSessionId(given) : null;
}

/**
 * About tasks that another session started, or may have. A hint only: that session may still be at work. Nothing when
 * the task's session is unknown.
 */
function sessionNotes(p: Parsed, root: string, r: RunState): Standing["sessionNotes"] {
  const asking = askingSession(p);
  const session = asking ?? readRecordedSession(root);
  const out: Standing["sessionNotes"] = {};
  if (!session) return out;
  let places: string[] | null | undefined;
  for (const id of Object.keys(r.tasks).sort(compareIds)) {
    const t = r.tasks[id]!;
    const from = t.dispatch?.session;
    if (t.status !== "IN_PROGRESS" || !from || from === session) continue;
    if (asking && t.isolation === "worktree" && places === undefined) places = otherPlaces(root);
    out[id] = asking
      ? `possibly interrupted, started in another session. ${howToGoOn(root, r.work, id, t, places)}`
      : `was started in session ${from.slice(0, 8)}; if that isn't this session, \`run show --session <id>\` says how to go on`;
  }
  return out;
}

/** The other worktrees; null when git can't say. */
function otherPlaces(root: string): string[] | null {
  try {
    return worktrees(root);
  } catch {
    return null;
  }
}

/** What to do about a task whose session may be gone. `places`: the worktrees, where a worktree task's result can be. */
function howToGoOn(
  root: string,
  work: string,
  id: string,
  t: RunTask,
  places: readonly string[] | null | undefined,
): string {
  const collect = `task collect --id ${id}`;
  const giveUp = `\`task set-status --id ${id} --status FAILED --category interrupted --reason "<what happened>"\`${
    t.attempt >= MAX_ATTEMPTS
      ? ` (this was the last of ${MAX_ATTEMPTS} attempts: after FAILED it can't be started again)`
      : ""
  }`;
  const away = t.isolation === "worktree";
  const file = resultPath(root, work, id);
  const found: Array<[command: string, file: string]> = ((away && places) || []).flatMap((wt) => {
    const there = resultPath(wt, work, id);
    return existsSync(there) && !beforeDispatch(t, there)
      ? [[`\`${collect} --from "${toPosix(wt)}"\``, toPosix(there)]]
      : [];
  });
  // A dispatch moves the result that was there away, so this one was written since. An earlier attempt's worker can
  // still have written it late; `task collect` warns when its header says so.
  if (!found.length && existsSync(file)) found.push([`\`${collect}\``, rel(root, file)]);
  if (found.length)
    return `Its result is waiting: ${found.map(([command]) => command).join(" or ")}. If that is refused as invalid, correct ${found.map(([, f]) => f).join(" or ")}, or give the attempt up: ${giveUp}`;
  const none = !away
    ? "There is no result yet"
    : places
      ? "There is no result yet, in none of the worktrees of this repository"
      : "git couldn't list the worktrees, so a result may be in one of them";
  return [
    `${none}. If nobody works on it any more, look for the work first: \`git status\`${away ? " in the worker's worktree (`git worktree list`)" : ""}`,
    `If it is there, write the result for the worker (template templates/task-result.md, and say in it that it is "reconstructed") to ${rel(root, file)}${away ? " in that worktree" : ""} and collect it: \`${collect}${away ? ' --from "<its worktree path>"' : ""}\``,
    `Only if it isn't: ${giveUp}`,
  ].join(". ");
}

/** Looks at the files with git, so never call it inside a lock. `r` is the run `withContracts`. */
export function standing(p: Parsed, root: string, r: RunState): Standing {
  const files = currentFiles(root, r);
  const fresh = freshness(r, files.now, files.unlisted, files.digests);
  const stuck = Object.keys(r.tasks).some((id) => staleBelow(r, id, fresh).stale.length > 0);
  const reasons = waiting(r, fresh, stuck ? ownEdits(root, r) : {});
  const waits: Standing["waiting"] = {};
  // Older runs were started without these rules: there `task dispatch` only warns.
  let rules: { names: ReturnType<typeof unknownNames>; track: ReturnType<typeof belowTrack> } | undefined;
  for (const id of Object.keys(r.tasks).sort(compareIds)) {
    const { status } = r.tasks[id]!;
    const why = reasons[id] ?? [];
    if (status !== "DEFERRED" && STILL_PLANNED.includes(status)) {
      const c = existsSync(contractPath(root, r.work, id)) ? loadContract(root, r.work, id) : null;
      if (!c) why.push("its contract is missing");
      else if (contractProblems(id, c).length)
        why.push(`its contract isn't complete (\`task validate --id ${id}\`)`);
      else if (r.gates) {
        rules ??= { names: unknownNames(p, root), track: belowTrack(root, r.work) };
        why.push(...rules.names(c.task).map((x) => `its contract names ${x}`));
        const below = rules.track(c.task.files_owned);
        if (below) why.push(below);
        const missing = unapproved(root, r, id, c);
        if (missing) why.push(`${missing} (\`run approve\`, only after the user's yes)`);
      }
    }
    if (why.length) waits[id] = why;
  }
  return {
    freshness: fresh,
    waiting: waits,
    ready: readyTasks(r, waits),
    sessionNotes: sessionNotes(p, root, r),
  };
}

/** The parts of an overview about tasks that wait and those of other sessions; nothing when there are none. */
export function waitingLines(s: Standing): string[] {
  const part = (title: string, list: string[]) => (list.length ? [title, ...list] : []);
  return [
    ...part(
      "Waiting:",
      Object.entries(s.waiting).map(([id, why]) => `  ${id}: ${why.join(", ")}`),
    ),
    ...part(
      "Sessions of running tasks:",
      Object.entries(s.sessionNotes).map(([id, text]) => `  ${id}: ${text}`),
    ),
  ];
}

export function taskLine(id: string, t: RunTask, fresh?: Freshness): string {
  const deps = t.depends_on.length ? ` ← ${t.depends_on.join(", ")}` : "";
  const att = t.attempt > 1 ? ` (attempt ${t.attempt})` : "";
  const how =
    t.verified?.state === "accepted"
      ? " · accepted, no code"
      : t.verified?.state === "waived"
        ? " · checks waived"
        : "";
  const status = fresh?.state === "stale" ? `${t.status} (stale: ${someFiles(fresh.changed, 5)})` : t.status;
  const unknown = fresh?.state === "unknown" ? " · unknown whether its files changed since" : "";
  return `  ${id}  [${status}] ${t.owner}${att}${deps}${how}${unknown}`;
}
