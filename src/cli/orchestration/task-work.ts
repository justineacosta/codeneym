// `task dispatch`, `collect`, `scope` and `integrate`: a task while an agent works on it.

import { existsSync, renameSync } from "node:fs";
import { resolve } from "node:path";
import { loadProjectConfig } from "../../lib/config.ts";
import {
  changing,
  currentFiles,
  decisionText,
  dependencies,
  freshness,
  type NowFiles,
  ownEdits,
  someFiles,
  staleBelow,
  unmet,
  unreadBelow,
} from "../../lib/current.ts";
import { CnError, ERROR_CODES } from "../../lib/errors.ts";
import { asListed, filesAt, MAX_PRINT, ownedDigest, sameOwned } from "../../lib/fingerprint.ts";
import { writeFileAtomic } from "../../lib/fsx.ts";
import { appendJournal } from "../../lib/journal.ts";
import { foldersIn, relativeInside, toPosix } from "../../lib/paths.ts";
import {
  endAttempt,
  findCycle,
  firstTree,
  needsDecision,
  type RunState,
  type RunTask,
  updateRun,
} from "../../lib/run.ts";
import {
  MAX_ATTEMPTS,
  normalisePath,
  ownershipOverlaps,
  scopeViolations,
  sectionText,
  TRANSITIONS,
} from "../../lib/task.ts";
import { actor, sameActor } from "../../lib/verdicts.ts";
import {
  bring,
  changedSince,
  collectWork,
  ignoredFiles,
  isWorktree,
  liveWorktree,
  planBringing,
  snapshot,
} from "../../lib/worktree.ts";
import { type Parsed, req, str } from "../args.ts";
import { ok, type Result } from "../common.ts";
import { approveCommand, approvedBy, hashNow, onFullTrack, singleFiles, unapproved } from "./approve.ts";
import { cutNote, oneLine, recordText } from "./init.ts";
import {
  away,
  beforeDispatch,
  belowTrack,
  byHandCommand,
  collectAgain,
  contractProblems,
  doneElsewhere,
  ledgerGen,
  leftBehind,
  loadContract,
  merged,
  notIntegrated,
  ownChanges,
  ownFiles,
  quoted,
  readOnlyTasks,
  readResult,
  refuseOrWarn,
  rel,
  requireRun,
  requireSame,
  resultPath,
  runTaskFrom,
  syncContract,
  taskId,
  unknownNames,
  withContracts,
} from "./shared.ts";
import { categoryOption, requireScopeDecided } from "./task-status.ts";

/** What VERIFIED rests on; null when the task isn't VERIFIED. */
const recordOf = (t: RunTask | undefined) => (t?.status === "VERIFIED" ? JSON.stringify(t.verified) : null);

/**
 * May this task build on what is under it? Refuses when a dependency isn't VERIFIED, can't be read or changed since.
 * In an older run, only the first of these refuses, and only for a dependency of the task itself. Returns warnings.
 */
function requireFoundation(
  r: RunState,
  id: string,
  files: NowFiles,
  own: Record<string, readonly string[]>,
): string[] {
  const open = unmet(r, id);
  const waits = open.map((d) => `${d.id} (${d.status})${d.under ? `, which ${d.under} builds on` : ""}`);
  if (open.some((d) => r.gates || !d.under))
    throw new CnError(
      "CN_TASK_DEPENDENCIES",
      `${id} waits for ${waits.join(", ")}. Get that VERIFIED first, or take what ${id} doesn't need out of depends_on in its contract`,
      8,
    );
  const fresh = freshness(r, files.now, files.unlisted, files.digests);
  const unread = unreadBelow(r, id, fresh);
  if (unread.length && r.gates)
    throw new CnError(
      "CN_GIT_FAILED",
      `the files of ${unread.join(", ")} couldn't be read, so nobody knows whether they changed since VERIFIED; try again. If it stays so, \`git status\` shows what is wrong`,
    );
  const { stale, shared } = staleBelow(r, id, fresh, own);
  const what = stale.map(([d, changed]) => `${d} (${someFiles(changed)})`).join(", ");
  const by = changing(
    r,
    id,
    stale.flatMap(([, changed]) => changed),
    own,
  );
  const ways = [
    by.length ? `get ${by.join(", ")} VERIFIED, which may change these files` : "",
    "undo the change",
    `run the checks${r.level >= 3 ? ", get a review of the files as they are" : ""} and verify again: ${stale
      .map(([d]) => `\`task set-status --id ${d} --status VERIFIED\``)
      .join(", ")}`,
  ].filter(Boolean);
  if (stale.length && r.gates)
    throw new CnError("CN_TASK_STALE", `${id} builds on ${what}. Ways on: ${ways.join("; or ")}`, 8);
  const unknown = dependencies(r.tasks, id).filter((d) => fresh[d]?.state === "unknown");
  return [
    open.length ? `WARNING: ${id} builds on work that isn't VERIFIED: ${waits.join(", ")}.` : "",
    stale.length
      ? `WARNING: ${id} builds on files that changed since they were VERIFIED: ${what}. Ways to settle it: ${ways.join("; or ")}.`
      : "",
    ...shared.map(
      (x) =>
        `WARNING: ${someFiles(x.files)} changed since ${x.of} was VERIFIED and may still change: ${x.task} isn't finished.`,
    ),
    unknown.length
      ? `WARNING: it isn't known whether the files of ${unknown.join(", ")} changed since VERIFIED. Look at them before you build on them.`
      : "",
  ].filter(Boolean);
}

/** A contract without the fields that the CLI writes. */
const planText = (c: ReturnType<typeof loadContract>) =>
  JSON.stringify([{ ...c.task, status: null, attempt: null }, c.body, c.errors]);

export function taskDispatch(p: Parsed, root: string, work: string): Result {
  const id = taskId(p);
  const given = str(p, "decision");
  const { text: decision, cut } = recordText(given);
  if (given !== undefined && !decision)
    throw new CnError("CN_ARG_MISSING", "--decision (what was decided, and by whom)", 2);
  const c = loadContract(root, work, id);
  const problems = contractProblems(id, c);
  if (problems.length) throw new CnError("CN_TASK_INVALID", `${id}: ${problems.join("; ")}`, 9);
  const lg = ledgerGen(p, root);
  const readOnly = readOnlyTasks(p);
  // git is slow, so look before taking the lock. A worktree is compared with its own first commit instead.
  const tree = c.task.isolation === "none" && !readOnly(c.task) ? snapshot(root) : null;
  const { maxParallel, arena } = loadProjectConfig(root).config.orchestration;
  /** The run with this task as its contract has it now. */
  const planned = (x: RunState): RunState => {
    const g = withContracts(root, x);
    const { depends_on, files_owned } = c.task;
    return g.tasks[id]
      ? { ...g, tasks: { ...g.tasks, [id]: { ...g.tasks[id], depends_on, files_owned } } }
      : g;
  };
  const before = planned(requireRun(root, work));
  const looked = dependencies(before.tasks, id);
  const files = currentFiles(root, before, looked);
  const own = looked.length ? ownEdits(root, before, tree) : {};
  const wrongNames = unknownNames(p, root)(c.task);
  // Checked and recorded under one lock: two dispatches started together must see each other.
  const { attempt, retry, warnings } = updateRun(root, work, (x) => {
    const t = x.tasks[id];
    if (!t) throw new CnError("CN_TASK_NOT_FOUND", id, 1);
    if (t.status === "IN_PROGRESS")
      throw new CnError(
        "CN_TASK_TRANSITION",
        `${id} is already IN_PROGRESS (collect its result first; dispatch is never doubled)`,
        8,
      );
    if (!TRANSITIONS[t.status].includes("IN_PROGRESS"))
      throw new CnError("CN_TASK_TRANSITION", `${id}: ${t.status} → IN_PROGRESS`, 8);
    if (planText(loadContract(root, work, id)) !== planText(c))
      throw new CnError(
        "CN_TASK_TRANSITION",
        `the contract of ${id} (${rel(root, c.path)}) was changed just now, while it was being checked; try again`,
        8,
      );
    const plan = planned(x);
    const cycle = findCycle(plan.tasks);
    if (cycle?.includes(id)) throw new CnError("CN_TASK_CYCLE", cycle.join(" → "), 8);
    // The files were compared with the records of that moment.
    const moved = dependencies(plan.tasks, id).filter(
      (d) => !looked.includes(d) || recordOf(x.tasks[d]) !== recordOf(before.tasks[d]),
    );
    if (moved.length)
      throw new CnError(
        "CN_TASK_TRANSITION",
        `${moved.join(", ")} was changed by another command just now, and ${id} builds on it; look at \`run show\` and try again`,
        8,
      );
    const below = belowTrack(root, work)(c.task.files_owned);
    const warnings = [
      ...(wrongNames.length
        ? [
            refuseOrWarn(
              x,
              "CN_TASK_OWNER_UNKNOWN",
              `${id}: ${wrongNames.join("; ")}. Correct it in ${rel(root, c.path)}`,
            ),
          ]
        : []),
      ...(below
        ? [refuseOrWarn(x, "CN_TASK_TRACK", `${id}: ${below}, or take those files out of files_owned`)]
        : []),
      ...requireFoundation(plan, id, files, own),
    ];
    const retry = t.dispatch !== null;
    const attempt = retry ? t.attempt + 1 : t.attempt;
    if (attempt > MAX_ATTEMPTS)
      throw new CnError("CN_TASK_ATTEMPTS", `${id} used ${t.attempt} of ${MAX_ATTEMPTS}`, 8);
    const undecided = decision ? null : decisionText(t);
    if (undecided)
      warnings.push(
        refuseOrWarn(
          x,
          "CN_TASK_UNDECIDED",
          `${id}: ${undecided}. About permission, approval or security only the user decides, not Claude. Then: \`task dispatch --id ${id} --decision "<what was decided, by whom>"\``,
        ),
      );
    const missing = unapproved(root, x, id, c);
    if (missing)
      warnings.push(refuseOrWarn(x, "CN_TASK_UNAPPROVED", `${id}: ${missing}. ${approveCommand(work)}`));
    const running = Object.entries(x.tasks).filter(([k, o]) => k !== id && o.status === "IN_PROGRESS");
    if (running.length >= maxParallel)
      throw new CnError(
        "CN_TASK_SERIAL",
        `project limit orchestration.maxParallel = ${maxParallel}; in progress: ${running.map(([k]) => k).join(", ")}`,
        8,
      );
    // Playwright has one browser per server: two journeys at once would click in each other's page.
    const browsing = running.filter(([, o]) => sameActor(o.owner, "browser-tester")).map(([k]) => k);
    if (browsing.length && sameActor(c.task.owner, "browser-tester"))
      throw new CnError("CN_TASK_SERIAL", `${browsing[0]} is using the browser`, 8);
    // Tasks that can't change files may run beside anything.
    const writers = readOnly(c.task) ? [] : running.filter(([, o]) => !readOnly(o));
    if (writers.length) {
      if (!x.throughput?.allowed)
        throw new CnError("CN_TASK_SERIAL", `in progress: ${writers.map(([k]) => k).join(", ")}`, 8);
      const notIsolated = [
        [id, c.task.isolation] as const,
        ...writers.map(([k, o]) => [k, o.isolation] as const),
      ].filter(([, iso]) => iso !== "worktree");
      if (notIsolated.length)
        throw new CnError(
          "CN_TASK_SERIAL",
          `parallel writers need isolation: worktree (${notIsolated.map(([k]) => k).join(", ")} ${notIsolated.length > 1 ? "have" : "has"} none)`,
          8,
        );
      for (const [k, other] of writers) {
        // Arena candidates solve the same problem in their own worktrees, and only one is merged.
        if (arena !== "off" && c.task.arena && c.task.arena === other.arena) continue;
        // Only in runs from before a contract without files was refused.
        const unknown = [[id, c.task] as const, [k, other] as const].find(
          ([, o]) => /implementer/.test(o.owner) && o.files_owned.length === 0,
        );
        if (unknown)
          throw new CnError(
            "CN_TASK_OVERLAP",
            `${id} and ${k}: ${unknown[0]} has no files_owned, so overlaps can't be ruled out; list its files or run it alone`,
            8,
          );
        const o = ownershipOverlaps(c.task.files_owned, other.files_owned, foldersIn(root));
        if (o.length)
          throw new CnError(
            "CN_TASK_OVERLAP",
            `${id} and ${k}: ${someFiles(
              o.map(([a, b]) => `${quoted(a)} ~ ${quoted(b)}`),
              5,
            )}`,
            8,
          );
      }
    }
    // An earlier attempt's result must not pass for this one's.
    const old = resultPath(root, work, id);
    if (existsSync(old)) renameSync(old, earlierResult(root, work, id, retry ? t.attempt : 0));
    const at = new Date().toISOString();
    const approved = approvedBy(root, x, id, c);
    x.tasks[id] = {
      ...runTaskFrom(c.task, t),
      ...(c.task.files_owned.length || readOnly(c.task) ? {} : { began: retry ? firstTree(t) : tree }),
      status: "IN_PROGRESS",
      attempt,
      dispatch: { gen: lg.gen, session: lg.session, at, level: x.level, tree },
      verified: null,
      scopeViolations: [],
      collected: null,
      history: [
        ...(t.history ?? []),
        {
          n: attempt,
          at,
          ended: null,
          session: lg.session,
          owner: c.task.owner,
          outcome: null,
          category: null,
          reason: null,
          ...(approved ? { approved } : {}),
          ...(approved === "autopilot" ? { contract: hashNow(root, x, id, c) } : {}),
        },
      ],
    };
    syncContract(root, work, id, "IN_PROGRESS", attempt);
    return { attempt, retry, warnings };
  });
  if (decision) appendJournal(root, work, { actor: "main", task: id, event: "decision", outcome: decision });
  appendJournal(root, work, {
    actor: "main",
    task: id,
    event: retry ? `dispatched (attempt ${attempt})` : "dispatched",
    outcome: `${c.task.owner}${c.task.isolation === "worktree" ? " · worktree" : ""}`,
  });
  const contract = rel(root, c.path);
  const result = rel(root, resultPath(root, work, id));
  return ok(
    "task",
    [
      `Dispatched ${id} (attempt ${attempt}) to ${c.task.owner}.`,
      `Contract: ${contract}`,
      `Result:   ${result}`,
      c.task.isolation === "worktree"
        ? 'Use isolation: "worktree" on the Agent call. The worker writes the result at the same path inside its worktree; collect it with `task collect --from <worktree path>`.'
        : "",
      ...warnings,
      cut ? cutNote("decision") : "",
    ]
      .filter(Boolean)
      .join("\n"),
    {
      id,
      attempt,
      owner: c.task.owner,
      isolation: c.task.isolation,
      contract,
      result,
      dispatchGen: lg.gen,
      warnings,
    },
  );
}

/** Why a worker didn't finish: what it wrote under Blockers or, when that says nothing, its summary. */
function whyNot(body: string): ReturnType<typeof recordText> {
  const all = ["Blockers", "Summary"].map((name) => recordText(sectionText(body, name)));
  const says = all.find(({ text }) => text && !/^(?:[-*] )?(?:none\.?|<[^>]*>)$/i.test(text));
  return says ?? { text: null, cut: false };
}

/**
 * Does the header speak for another attempt than this one? Workers may leave the template's 1, so a 1 says something
 * only if the first attempt never handed in a result: then its worker may be the one that did now.
 */
function otherAttempt(root: string, work: string, id: string, t: RunTask, said: number | null): boolean {
  if (said === null || said === t.attempt) return false;
  return said !== 1 || !existsSync(earlierResult(root, work, id, 1));
}

/** Where `task dispatch` puts the result of an earlier attempt. */
const earlierResult = (root: string, work: string, id: string, n: number) =>
  resultPath(root, work, id).replace(/\.md$/, `-attempt-${n}.md`);

/** `dir` resolved, if it is a worktree of this repository other than the main one; else an error. */
export function registeredWorktree(root: string, dir: string): string {
  if (!isWorktree(root, dir))
    throw new CnError("CN_ARG_INVALID", `--from ${dir} is not a worktree of this repository`, 2);
  return resolve(root, dir);
}

export function taskCollect(p: Parsed, root: string, work: string, r: RunState): Result {
  const id = taskId(p);
  const option = categoryOption(p);
  const t = r.tasks[id];
  if (!t) throw new CnError("CN_TASK_NOT_FOUND", id, 1);
  const path = resultPath(root, work, id);
  const from = str(p, "from");
  const wt = from ? registeredWorktree(root, from) : null;
  // Once more, for a result that was collected without the worktree it came from.
  const again = t.status === "IMPLEMENTED_NOT_VERIFIED" && !t.worktree && wt !== null;
  if (t.status !== "IN_PROGRESS" && !again)
    throw new CnError("CN_TASK_TRANSITION", `${id} is ${t.status}, not IN_PROGRESS; nothing to collect`, 8);
  // A worker isolated in a worktree can't write into the main tree: it writes the same relative
  // path inside its worktree, and the lead collects it from there.
  const src = wt ? resultPath(wt, work, id) : path;
  if (wt) {
    if (!existsSync(src)) throw new CnError("CN_RESULT_MISSING", toPosix(src), 1);
    if (beforeDispatch(t, src))
      throw new CnError("CN_RESULT_MISSING", `${toPosix(src)} is older than the dispatch`, 1);
  }
  if (!existsSync(src))
    throw new CnError(
      "CN_RESULT_MISSING",
      `${rel(root, path)}${t.isolation === "worktree" ? " (worker in a worktree: add --from <its worktree path>)" : ""}`,
      1,
    );
  const res = readResult(src, id);
  const status = res.result.status;
  if (again && !res.errors.length && status !== t.status && !TRANSITIONS[t.status].includes(status))
    throw new CnError("CN_TASK_TRANSITION", `${id}: ${t.status} → ${status}`, 8);
  if (res.errors.length)
    return ok(
      "task",
      `CN_RESULT_INVALID: ${rel(root, src)}${res.errors.map((e) => `\n  - ${e}`).join("")}`,
      { errors: res.errors },
      9,
    );
  const unfinished = status === "BLOCKED" || status === "FAILED";
  if (option && !unfinished)
    throw new CnError(
      "CN_ARG_INVALID",
      `--category goes with FAILED or BLOCKED, and the result says ${status}`,
      2,
    );
  const said = unfinished ? res.result.category : null;
  const category = unfinished ? (option ?? said) : null;
  const claimed = said !== category ? said : null;
  const why = unfinished ? whyNot(res.body) : null;
  if (wt) writeFileAtomic(path, res.text);
  const place = wt ?? root;
  const given = res.result.files_changed.map((f) => normalisePath(relativeInside(place, f) ?? f));
  const readOnly = readOnlyTasks(p)(t);
  const seen =
    wt && !readOnly ? collectWork(root, wt, [...t.files_owned.map(normalisePath), ...given]) : null;
  const lost = !wt && t.isolation === "worktree";
  const observed = wt
    ? seen && Object.keys(seen.after)
    : !readOnly && !lost && t.dispatch?.tree
      ? changedSince(root, t.dispatch.tree)
      : null;
  // Nobody could look, but a result with an empty list of files leaves nothing to look for.
  const changed = lost && !readOnly && res.result.listed && !given.length ? [] : observed;
  const reported = asListed(place, given, observed ?? []);
  // Work of the main conversation without a file list covers whatever it changed.
  const undeclared = actor(t.owner) === "main" && t.files_owned.length === 0;
  const violations = undeclared
    ? []
    : scopeViolations([...new Set([...reported, ...(observed ?? [])])], t.files_owned);
  const collected = ownedDigest(place, t.files_owned);
  updateRun(root, work, (x) => {
    const cur = x.tasks[id]!;
    requireSame(id, t, cur);
    cur.collected = collected;
    cur.changed = changed;
    // Only a result that is collected again can have these.
    for (const k of ["work", "integrated", "byHand", "untouched", "without"] as const) delete cur[k];
    if (seen && observed && observed.length <= MAX_PRINT) cur.work = seen;
    cur.worktree = wt ? toPosix(wt) : null;
    endAttempt(cur, status, { category, claimed, reason: why?.text });
    cur.status = status;
    cur.scopeViolations = violations;
    cur.updatedAt = new Date().toISOString();
    syncContract(root, work, id, status, cur.attempt);
  });
  appendJournal(root, work, {
    actor: res.result.agent || t.owner,
    task: id,
    event: `result collected${again ? " again" : ""}${category ? ` (${category})` : ""}`,
    outcome: `${status}${claimed ? `; the result said ${claimed}` : ""}${violations.length ? `; SCOPE VIOLATION: ${violations.join(", ")}` : ""}`,
  });
  const lines = [
    `Collected ${id}: worker claims ${status} (${res.result.files_changed.length} file(s) changed).`,
  ];
  if (claimed)
    lines.push(
      `The result said ${claimed}; recorded is ${category}, as you gave it.${r.gates && needsDecision(claimed) && !needsDecision(category) ? ` A decision is still needed before ${id} starts again.` : ""}`,
    );
  if (why?.cut) lines.push(cutNote("reason"));
  if (otherAttempt(root, work, id, t, res.result.attempt))
    lines.push(
      `WARNING: the result says attempt ${res.result.attempt}, and this is attempt ${t.attempt}. If an earlier worker wrote it late, it isn't about this attempt: compare it with the files.`,
    );
  if (violations.length)
    lines.push(
      `SCOPE VIOLATION: changed outside files_owned: ${violations.join(", ")}. Decide with \`task scope --id ${id} --decision accept|drop --reason "<why>"\`; until then it can't be integrated or VERIFIED.`,
    );
  if (observed) {
    const rest = reported.filter((f) => !observed.includes(f));
    const ignored = ignoredFiles(root, wt, rest);
    const untouched = rest.filter((f) => !ignored.includes(f));
    if (untouched.length) lines.push(`WARNING: reported but not changed: ${untouched.join(", ")}.`);
    if (ignored.length)
      lines.push(`WARNING: git ignores ${ignored.join(", ")}, so codeneym can't tell what changed there.`);
  } else if (!readOnly) {
    const follows =
      lost && !changed && status === "IMPLEMENTED_NOT_VERIFIED"
        ? ` Before ${id} is VERIFIED: ${collectAgain(id)}.`
        : "";
    lines.push(
      `WARNING: the report couldn't be compared with the files${lost ? ", because it was collected without --from" : ""}; look at \`git status\` yourself.${follows}`,
    );
  }
  if (wt && status === "IMPLEMENTED_NOT_VERIFIED" && changed?.length !== 0)
    lines.push(`Then bring its files into the main tree: \`task integrate --id ${id}\`.`);
  if (status === "IMPLEMENTED_NOT_VERIFIED")
    lines.push(
      "Next: verify independently, then `task set-status --status VERIFIED` (needs ledger evidence).",
    );
  return ok("task", lines.join("\n"), {
    id,
    status,
    scopeViolations: violations,
    files_changed: res.result.files_changed,
    observed,
  });
}

/** Decide about files a worker changed outside its task: they become the task's, or they must be gone. */
export function taskScope(p: Parsed, root: string, work: string, r: RunState): Result {
  const id = taskId(p);
  const t = r.tasks[id];
  if (!t) throw new CnError("CN_TASK_NOT_FOUND", id, 1);
  const decision = req(p, "decision");
  if (!["accept", "drop"].includes(decision))
    throw new CnError("CN_ARG_INVALID", "--decision must be accept or drop", 2);
  const reason = req(p, "reason")
    .replace(/[\r\n]+/g, " ")
    .slice(0, 300);
  const files = t.scopeViolations;
  if (!files.length) return ok("task", `${id}: nothing to decide.`, { id, files: [] });
  let owned = t.files_owned;
  let collected = t.collected ?? null;
  let warning = "";
  let single: string[] = [];
  if (decision === "accept") {
    const below = belowTrack(root, work)(files);
    if (below)
      warning = refuseOrWarn(
        r,
        "CN_TASK_TRACK",
        `${id}: ${below}, or undo the change and use \`--decision drop\``,
      );
    const readOnly = readOnlyTasks(p);
    for (const [k, o] of Object.entries(r.tasks)) {
      const hit =
        k !== id && o.status === "IN_PROGRESS" && !readOnly(o)
          ? ownershipOverlaps(files, o.files_owned, foldersIn(root))
          : [];
      if (hit.length)
        throw new CnError("CN_TASK_OVERLAP", `${k} is changing ${quoted(hit[0]![1])} right now`, 8);
    }
    const place = t.worktree ? registeredWorktree(root, t.worktree) : root;
    owned = [...t.files_owned, ...files];
    single = singleFiles(place, files, t.changed ?? []);
    // Edits by the lead since then must stay visible, so the fingerprint moves on only if it still fits.
    if (collected && sameOwned(place, t.files_owned, collected)) collected = ownedDigest(place, owned);
  } else if (!t.worktree && t.dispatch?.tree) {
    const now = changedSince(root, t.dispatch.tree);
    const still = files.filter((f) => !now || now.includes(f));
    if (still.length)
      throw new CnError(
        "CN_TASK_SCOPE",
        `still changed since the dispatch: ${still.join(", ")}; undo that first, or accept them`,
        8,
      );
  }
  updateRun(root, work, (x) => {
    const cur = x.tasks[id]!;
    requireSame(id, t, cur);
    cur.scopeViolations = [];
    cur.files_owned = owned;
    cur.collected = collected;
    if (single.length) cur.accepted = [...new Set([...(cur.accepted ?? []), ...single])];
    // What was dropped isn't the task's work.
    if (decision === "drop" && cur.work)
      for (const f of files) {
        delete cur.work.before[f];
        delete cur.work.after[f];
      }
    cur.updatedAt = new Date().toISOString();
    if (decision === "accept") syncContract(root, work, id, cur.status, cur.attempt, { files_owned: owned });
  });
  appendJournal(root, work, {
    actor: "main",
    task: id,
    event: decision === "accept" ? "scope accepted" : "scope dropped",
    outcome: `${files.join(", ")}: ${reason}`,
  });
  const wide = decision === "accept" ? files.filter((f) => !single.includes(f)) : [];
  const again =
    wide.length && onFullTrack(root, r)
      ? `\nNot known to be single files: ${someFiles(wide)}. So ${id} needs a new approval. ${approveCommand(work)}`
      : "";
  return ok(
    "task",
    decision === "accept"
      ? `${id} now also owns ${files.join(", ")}; its review has to cover them.${warning && `\n${warning}`}${again}`
      : `${id}: ${files.join(", ")} ${t.worktree ? "stay behind in the worktree" : "are as they were at the dispatch"}.`,
    { id, decision, files, files_owned: owned, warnings: warning ? [warning] : [] },
  );
}

/** What comes after a change to the files of a task that may be VERIFIED already (older runs). */
const nextStep = (id: string, t: RunTask) =>
  t.status === "VERIFIED"
    ? `Next: run the checks here and verify again: \`task set-status --id ${id} --status VERIFIED\`.`
    : "Next: run the checks here, then get the review.";

/** Put on record that the lead merged a worktree task's files. Nothing is copied, and the worktree may be gone. */
function mergedByHand(p: Parsed, root: string, r: RunState, id: string): Result {
  const { work } = r;
  const t = r.tasks[id]!;
  const reason = oneLine(req(p, "reason"));
  if (!reason) throw new CnError("CN_ARG_MISSING", "--reason", 2);
  const untouched = away(root, r, id)?.untouched ?? [];
  const { without, asCommitted } = merged(root, t, true);
  const own = asCommitted.filter((f) => !untouched.includes(f));
  updateRun(root, work, (x) => {
    const cur = x.tasks[id]!;
    requireSame(id, t, cur);
    cur.byHand = reason;
    cur.untouched = untouched;
    cur.without = without;
    cur.updatedAt = new Date().toISOString();
    cur.integrated ??= cur.updatedAt;
  });
  appendJournal(root, work, { actor: "main", task: id, event: "integrated by hand", outcome: reason });
  const warnings = [
    untouched.length
      ? `WARNING: still without ${id}'s change: ${someFiles(untouched)}. Merge that too if it is needed: nothing asks for it any more.`
      : "",
    own.length
      ? `WARNING: still what the main tree's last commit has: ${someFiles(own)}. If that commit doesn't have your merge, merge it and record that again: nothing asks for it any more.`
      : "",
  ].filter(Boolean);
  return ok(
    "task",
    [
      `Recorded: ${id} was merged by hand (${reason}). That makes you an author of it, so somebody else has to review it.`,
      ...warnings,
      nextStep(id, t),
    ].join("\n"),
    { id, byHand: reason, warnings },
  );
}

const broughtText = (x: { copied: string[]; deleted: string[] }) =>
  [
    x.copied.length ? `copied ${x.copied.join(", ")}` : "",
    x.deleted.length ? `deleted ${x.deleted.join(", ")}` : "",
  ]
    .filter(Boolean)
    .join("; ");

/** Bring a worktree worker's own files into the main tree, whether it committed them or not. */
export function taskIntegrate(p: Parsed, root: string, work: string, r: RunState): Result {
  const id = taskId(p);
  const t = r.tasks[id];
  if (!t) throw new CnError("CN_TASK_NOT_FOUND", id, 1);
  // In an older run a task can be VERIFIED although its files never came here.
  if (t.status !== "IMPLEMENTED_NOT_VERIFIED" && !(t.status === "VERIFIED" && notIntegrated(p, root, r, id)))
    throw new CnError(
      "CN_TASK_TRANSITION",
      `${id} is ${t.status}; ${t.status === "VERIFIED" ? "nothing of it is left behind" : "collect a finished result first"}`,
      8,
    );
  if (!doneElsewhere(t))
    throw new CnError(
      "CN_ARG_INVALID",
      `${id} wasn't collected from a worktree; its files are here already`,
      2,
    );
  const hand = p.flags.get("by-hand");
  if (typeof hand === "string")
    throw new CnError("CN_ARG_INVALID", "--by-hand takes no value; say with --reason what you merged", 2);
  requireScopeDecided(id, t);
  if (hand) return mergedByHand(p, root, r, id);
  /** Under the lock: the task is still what was looked at. */
  const record = (all = true) => {
    const { without } = merged(root, t);
    updateRun(root, work, (x) => {
      const cur = x.tasks[id]!;
      requireSame(id, t, cur);
      cur.without = without;
      // The first time stays: records made since then may rest on this task's files.
      if (all) cur.integrated ??= new Date().toISOString();
    });
  };
  const nothing = () => {
    record();
    const text =
      ownChanges(t)?.length === 0
        ? `${id} changed none of its files, so there is nothing to bring over.`
        : `${id}'s files are already in the main tree${t.untouched?.length ? `, except ${someFiles(t.untouched)}, left as before on purpose` : ""}.`;
    return ok("task", text, { id, copied: [], deleted: [] });
  };
  const wt = liveWorktree(root, t.worktree);
  if (!wt) {
    const left = notIntegrated(p, root, r, id);
    if (left) throw new CnError("CN_TASK_NOT_INTEGRATED", left, 8);
    return nothing();
  }
  const readOnly = readOnlyTasks(p);
  const here = Object.entries(r.tasks)
    .filter(([, o]) => o.status === "IN_PROGRESS" && o.isolation === "none" && !readOnly(o))
    .map(([k]) => k);
  if (here.length)
    throw new CnError(
      "CN_TASK_SERIAL",
      `${here.join(", ")} is changing files in the main tree; collect it first`,
      8,
    );
  const mine = ownChanges(t) ?? [];
  const now = t.work && mine.length ? filesAt(wt, mine) : null;
  if (
    (t.collected && !sameOwned(wt, t.files_owned, t.collected)) ||
    (now && mine.some((f) => now[f] !== t.work!.after[f]))
  )
    throw new CnError(
      "CN_INTEGRATE_CONFLICT",
      `${id}'s files in ${t.worktree} changed after its result was collected`,
      8,
    );
  const did = t.work ?? collectWork(root, wt, []);
  if (!did) throw new CnError("CN_GIT_FAILED", `cannot tell what changed in ${t.worktree}`);
  const files = away(root, r, id)?.files ?? ownFiles(t, Object.keys(did.after));
  if (!files.length) return nothing();
  const ignored = ignoredFiles(root, wt, files);
  const tracked = files.filter((f) => !ignored.includes(f));
  const left = ignored.length ? leftBehind(id, ignored, wt) : "";
  if (!tracked.length) throw new CnError("CN_TASK_NOT_INTEGRATED", left, 8);
  const plan = planBringing(root, wt, tracked, did.before);
  const { conflicts, executables } = plan;
  if (conflicts.length)
    throw new CnError(
      "CN_INTEGRATE_CONFLICT",
      `the main tree has its own changes to ${conflicts.join(", ")}, or they can't be copied as they are. Merge all of ${id}'s files by hand and record it: ${byHandCommand(id)}; or hand the task out again${
        executables.length
          ? `. Executable in the worktree, which Windows can't copy: git update-index --chmod=+x ${executables.join(" ")}`
          : ""
      }`,
      8,
    );
  if (!plan.copy.length && !plan.remove.length && !left) return nothing();
  // git took its time, so look again before anything is written.
  requireSame(id, t, requireRun(root, work).tasks[id]!);
  const done: Parameters<typeof bring>[3] = { copied: [], deleted: [] };
  try {
    bring(root, wt, plan, done);
    record(!left);
  } catch (err) {
    const part = done.writing ? `${done.writing} may be written only in part` : "";
    const text = [broughtText(done), part].filter(Boolean).join("; ");
    if (text)
      appendJournal(root, work, {
        actor: "main",
        task: id,
        event: "integration not recorded",
        outcome: text,
      });
    const code =
      err instanceof CnError && err.code === "CN_TASK_TRANSITION" ? err.code : "CN_TASK_NOT_INTEGRATED";
    const why = (err as Error).message.split("\n")[0]!.replace(`${ERROR_CODES[code]} `, "");
    const first = part ? `Compare it with the one in ${t.worktree} and put it right, then repeat` : "Repeat";
    throw new CnError(
      code,
      `${id}: ${why}. ${text ? `By then: ${text}. ${first} \`task integrate --id ${id}\` once the cause is gone` : "Nothing was written"}`,
      8,
    );
  }
  const what = broughtText(done);
  appendJournal(root, work, {
    actor: "main",
    task: id,
    event: "integrated",
    outcome: `${what}${ignored.length ? `; left behind: ${ignored.join(", ")}` : ""}`,
  });
  return ok(
    "task",
    [`Integrated ${id}: ${what}. Nothing is committed.`, left && `WARNING: ${left}.`, nextStep(id, t)]
      .filter(Boolean)
      .join("\n"),
    { id, ...done, leftBehind: ignored },
  );
}
