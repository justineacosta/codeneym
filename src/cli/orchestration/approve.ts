// The user's approval of tasks: recorded with `run approve`, and asked for by `task dispatch` on the full track.

import { createHash } from "node:crypto";
import { existsSync, statSync } from "node:fs";
import { join } from "node:path";
import { loadProjectConfig } from "../../lib/config.ts";
import { someFiles } from "../../lib/current.ts";
import { CnError } from "../../lib/errors.ts";
import { matchesAny } from "../../lib/glob.ts";
import { appendJournal } from "../../lib/journal.ts";
import { foldersIn } from "../../lib/paths.ts";
import { type Attempt, compareIds, type RunState, updateRun } from "../../lib/run.ts";
import { normalisePath, parseTask, renderTask, type TaskContract } from "../../lib/task.ts";
import { loadWork } from "../../lib/workspace.ts";
import { type Parsed, str } from "../args.ts";
import { ok, type Result } from "../common.ts";
import { cutNote, recordText } from "./init.ts";
import { contractPath, contractProblems, loadContract, quoted, unknownNames } from "./shared.ts";

/** What an approval covers, in the order in which `contractHash` has it. */
const COVERED = [
  "title",
  "owner",
  "dependencies",
  "list of files",
  "isolation",
  "permissions",
  "text",
  "approval list",
  "skills",
] as const;

/**
 * What the user approves of a contract, as one hash per part, so that a later refusal can name the part that changed.
 * Leaves out what the CLI writes itself, and files that were `accepted` with `task scope` after the approval.
 */
export function contractHash(
  task: TaskContract,
  body: string,
  declined: readonly string[] = [],
  accepted: readonly string[] = [],
): string {
  // The CLI writes the header anew at every step, which may spell a value in another way: compare what it would write.
  const { task: t, body: text } = parseTask(renderTask(task, body));
  const added = new Set(accepted.map(normalisePath));
  const list = (items: readonly string[]) => [...new Set(items)].sort();
  const parts: Record<(typeof COVERED)[number], unknown> = {
    title: t.title,
    owner: t.owner,
    dependencies: list(t.depends_on),
    "list of files": list(t.files_owned.map(normalisePath).filter((f) => !added.has(f))),
    isolation: t.isolation,
    permissions: t.permissions,
    text: text.replace(/\r\n?/g, "\n").trim(),
    // The CLI adds what the user declined; that takes nothing away from what was approved.
    "approval list": list(t.approval_required.filter((x) => !declined.includes(x))),
    skills: list(t.skills),
  };
  return COVERED.map((k) =>
    createHash("sha256").update(JSON.stringify(parts[k])).digest("hex").slice(0, 16),
  ).join("-");
}

const isGlob = (path: string) => /[*?]/.test(path);

/** Is this path a file? One that doesn't exist yet counts as a file if its name has an extension, but not `api.v2`. */
function isFile(root: string, path: string): boolean {
  try {
    const s = statSync(join(root, path), { throwIfNoEntry: false });
    if (s) return s.isFile();
  } catch {
    return false;
  }
  return /[^/]\.[^./]+$/.test(path) && !/\.v?\d+$/i.test(path);
}

/**
 * Does everything that a `files_owned` entry covers lie inside the scope? No when unsure. The scope is taken as
 * `run autonomy tick` takes it, which compares each changed file with `matchesAny`: `src` is only the path `src`.
 */
function insideScope(root: string, owned: string, scope: readonly string[]): boolean {
  const path = normalisePath(owned);
  const names = path.split("/");
  if (names.includes("..")) return false;
  const file = !isGlob(path) && isFile(root, path);
  if (file) return matchesAny(path, scope);
  if (isGlob(path) && scope.includes(path)) return true;
  // A folder or glob is inside when it lies below the `src` of a `src/**`.
  const folders = scope.flatMap((s) => /^(.+?)(?:\/\*\*)+(?:\/\*)?$/.exec(s)?.[1] ?? []);
  const above = names.map((_, i) => names.slice(0, i + 1).join("/")).filter((f) => !isGlob(f));
  return above.some((f) => matchesAny(f, folders));
}

/** Did the user agree to this task already, with the contract of an autopilot that is running? */
function insideAutopilot(root: string, r: RunState, t: TaskContract): boolean {
  const a = r.autonomy;
  if (!a?.armed || a.stopped || !t.files_owned.length) return false;
  const { scope, limits, ceiling } = a.contract;
  const may =
    (!t.permissions.commits || ceiling.commits !== "none") &&
    (!t.permissions.installs || ceiling.install) &&
    (!t.permissions.network || ceiling.network);
  return (
    may &&
    (!limits.deadline || Date.now() <= Date.parse(limits.deadline)) &&
    loadProjectConfig(root).config.orchestration.autonomy !== "off" &&
    t.files_owned.every((f) => insideScope(root, f, scope))
  );
}

/** Is the full track the highest this run was on? An older run doesn't keep that, so there the current one counts. */
export const onFullTrack = (root: string, r: RunState): boolean =>
  r.peak?.track === "full" || loadWork(root, r.work)?.track === "full";

/**
 * Which of the files accepted with `task scope` need no new approval: single files, which a worker changed or which are
 * there. A folder or a glob would let in more than anybody looked at.
 */
export function singleFiles(place: string, files: readonly string[], changed: readonly string[]): string[] {
  const folder = foldersIn(place);
  return files.filter((f) => !isGlob(f) && !folder(f) && (changed.includes(f) || existsSync(join(place, f))));
}

type Contract = { task: TaskContract; body: string };

/** Says why a task lacks the approval that the full track asks for; null when it has it or needs none. */
export function unapproved(root: string, r: RunState, id: string, c: Contract): string | null {
  return !onFullTrack(root, r) || insideAutopilot(root, r, c.task) ? null : notApproved(root, r, id, c);
}

/** Who has agreed to the task as its contract is now, on any track; undefined when nobody has. */
export function approvedBy(root: string, r: RunState, id: string, c: Contract): Attempt["approved"] {
  if (!notApproved(root, r, id, c)) return "user";
  return insideAutopilot(root, r, c.task) ? "autopilot" : undefined;
}

/**
 * Who agreed to what the contract of a task says now, or why nobody did. What the scope of an autopilot covered when the
 * task was handed out stays covered as long as the contract is the same.
 */
export function agreement(
  root: string,
  r: RunState,
  id: string,
  c: Contract,
): { by: NonNullable<Attempt["approved"]> } | { why: string } {
  const by = approvedBy(root, r, id, c);
  if (by) return { by };
  const last = r.tasks[id]!.history?.at(-1);
  if (last?.n !== r.tasks[id]!.attempt || !last.contract) return { why: notApproved(root, r, id, c)! };
  const changed = changedParts(last.contract, hashNow(root, r, id, c));
  return changed
    ? { why: `its ${changed} changed since the autopilot started it on ${last.at.slice(0, 10)}` }
    : { by: "autopilot" };
}

/** The contract as it is now, for comparing. What was a file when it was accepted may be a folder now. */
export const hashNow = (root: string, r: RunState, id: string, c: Contract) =>
  contractHash(
    c.task,
    c.body,
    r.declined,
    r.tasks[id]?.accepted?.filter((f) => !foldersIn(root)(f)),
  );

/** Which parts differ between two hashes of a contract; null when none does. */
function changedParts(then: string, now: string): string | null {
  if (then === now) return null;
  const old = then.split("-");
  return (
    now
      .split("-")
      .flatMap((x, i) => (x === old[i] ? [] : [COVERED[i]!]))
      .join(", ") || "contract"
  );
}

/** Says why the approvals on record don't cover the task as its contract is now; null when one does. */
function notApproved(root: string, r: RunState, id: string, c: Contract): string | null {
  const last = r.approvals?.findLast((a) => Object.hasOwn(a.tasks, id));
  if (!last) return "the user hasn't approved it";
  const changed = changedParts(last.tasks[id]!, hashNow(root, r, id, c));
  return changed && `its ${changed} changed since the user approved it on ${last.at.slice(0, 10)}`;
}

/** How a task gets its approval. */
export const approveCommand = (work: string) =>
  `Only the user can approve, not you: show them the tasks as they are now, and after their yes run \`run approve --work ${work} --note "<the user's words>"\``;

export function runApprove(p: Parsed, root: string, work: string): Result {
  const { text: note, cut } = recordText(str(p, "note"));
  if (!note) throw new CnError("CN_ARG_MISSING", "--note (the user's words)", 2);
  const names = unknownNames(p, root);
  /** A finished task that nobody agreed to as it is now: the track was raised later, or the contract changed. */
  const missed = (r: RunState, id: string) =>
    existsSync(contractPath(root, work, id)) && "why" in agreement(root, r, id, loadContract(root, work, id));
  const { approval, lines, warnings } = updateRun(root, work, (r) => {
    const finished = (id: string) => r.tasks[id]!.status === "VERIFIED";
    const ids = Object.keys(r.tasks)
      .filter((id) => r.tasks[id]!.status !== "DEFERRED" && (!finished(id) || missed(r, id)))
      .sort(compareIds);
    if (!ids.length)
      throw new CnError(
        "CN_TASK_NOT_FOUND",
        `There is nothing to approve in ${work}: ${Object.keys(r.tasks).length ? "every task is DEFERRED, or VERIFIED and approved" : "it has no tasks"}. Write the contracts first: \`task new\` or \`task import\``,
        1,
      );
    const unfit: string[] = [];
    const warnings: string[] = [];
    const tasks: Record<string, string> = {};
    const lines = ids.map((id) => {
      const c = loadContract(root, work, id);
      // Nobody hands out a finished task, so its contract needn't be fit for that.
      const problems = finished(id) ? [] : contractProblems(id, c);
      const wrong = finished(id) ? [] : names(c.task);
      // Older runs may start such a task.
      if (r.gates) problems.push(...wrong);
      else if (wrong.length) warnings.push(`WARNING: ${id}: ${wrong.join("; ")}`);
      if (problems.length) unfit.push(`${id}: ${problems.join("; ")}`);
      // All of its files: only what is accepted from now on is exempt.
      tasks[id] = contractHash(c.task, c.body, r.declined);
      delete r.tasks[id]!.accepted;
      const { title, owner, files_owned, permissions } = c.task;
      const may = Object.entries(permissions).flatMap(([k, v]) => (v ? [k] : []));
      return [
        `  ${id}  ${quoted(title)}`,
        quoted(owner),
        files_owned.length ? someFiles(files_owned.map(quoted), 5) : "no files",
        may.length ? `may use: ${may.join(", ")}` : "",
        finished(id) ? "VERIFIED already, not approved like this until now" : "",
      ]
        .filter(Boolean)
        .join(" · ");
    });
    if (unfit.length)
      throw new CnError(
        "CN_TASK_INVALID",
        `Not fit to hand out, so nothing was approved. ${unfit.join(". ")}. Correct them (\`task validate\` checks), show them to the user again and repeat`,
        9,
      );
    const approval = { at: new Date().toISOString(), note, tasks };
    r.approvals = [...(r.approvals ?? []), approval];
    return { approval, lines, warnings };
  });
  const ids = Object.keys(approval.tasks);
  appendJournal(root, work, {
    actor: "user",
    event: "plan approved",
    outcome: `${ids.join(", ")}: ${note}`,
  });
  return ok(
    "run",
    [
      `Recorded: the user approved ${ids.length} task(s) of ${work}, as they are now:`,
      ...lines,
      "A task that is added or changed later needs a new approval on the full track.",
      ...warnings,
      cut ? cutNote("note") : "",
    ]
      .filter(Boolean)
      .join("\n"),
    { approval, tasks: ids, warnings },
  );
}
