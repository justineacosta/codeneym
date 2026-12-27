// `task dispatch`, `collect`, `scope` and `integrate`: a task while an agent works on it.

import { existsSync, readFileSync, renameSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { loadProjectConfig } from "../../lib/config.ts";
import { CnError } from "../../lib/errors.ts";
import { writeFileAtomic } from "../../lib/fsx.ts";
import { git } from "../../lib/git.ts";
import { appendJournal } from "../../lib/journal.ts";
import { ownedContent } from "../../lib/patch-id.ts";
import { relativeInside, samePlace, toPosix } from "../../lib/paths.ts";
import { findCycle, type RunState, updateRun } from "../../lib/run.ts";
import {
  MAX_ATTEMPTS,
  normalisePath,
  ownershipOverlaps,
  parseResult,
  scopeViolations,
  TRANSITIONS,
} from "../../lib/task.ts";
import { actor, sameActor } from "../../lib/verdicts.ts";
import { bringFiles, changedSince, snapshot, worktreeBase } from "../../lib/worktree.ts";
import { type Parsed, req, str } from "../args.ts";
import { ok, type Result } from "../common.ts";
import {
  contractProblems,
  ledgerGen,
  loadContract,
  readOnlyTasks,
  rel,
  resultPath,
  runTaskFrom,
  syncContract,
  taskId,
  withContracts,
} from "./shared.ts";
import { requireScopeDecided } from "./task-status.ts";

export function taskDispatch(p: Parsed, root: string, work: string): Result {
  const id = taskId(p);
  const c = loadContract(root, work, id);
  const problems = contractProblems(id, c);
  if (problems.length) throw new CnError("CN_TASK_INVALID", `${id}: ${problems.join("; ")}`, 9);
  const lg = ledgerGen(p, root);
  const readOnly = readOnlyTasks(p);
  // git is slow, so look before taking the lock. A worktree is compared with its own first commit instead.
  const tree = c.task.isolation === "none" && !readOnly(c.task) ? snapshot(root) : null;
  const { maxParallel, arena } = loadProjectConfig(root).config.orchestration;
  // Checked and recorded under one lock: two dispatches started together must see each other.
  const { attempt, retry } = updateRun(root, work, (x) => {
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
    const cycle = findCycle(withContracts(root, x).tasks);
    if (cycle?.includes(id)) throw new CnError("CN_TASK_CYCLE", cycle.join(" → "), 8);
    const unmet = c.task.depends_on.filter((d) => x.tasks[d]?.status !== "VERIFIED");
    if (unmet.length)
      throw new CnError(
        "CN_TASK_DEPENDENCIES",
        `${id} waits for ${unmet.map((d) => `${d} (${x.tasks[d]?.status ?? "missing"})`).join(", ")}`,
        8,
      );
    const retry = t.dispatch !== null;
    const attempt = retry ? t.attempt + 1 : t.attempt;
    if (attempt > MAX_ATTEMPTS)
      throw new CnError("CN_TASK_ATTEMPTS", `${id} used ${t.attempt} of ${MAX_ATTEMPTS}`, 8);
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
        const o = ownershipOverlaps(c.task.files_owned, other.files_owned);
        if (o.length)
          throw new CnError(
            "CN_TASK_OVERLAP",
            `${id} and ${k}: ${o.map(([a, b]) => `${a} ~ ${b}`).join(", ")}`,
            8,
          );
      }
    }
    // An earlier attempt's result must not pass for this one's.
    const old = resultPath(root, work, id);
    if (existsSync(old)) renameSync(old, old.replace(/\.md$/, `-attempt-${retry ? t.attempt : 0}.md`));
    x.tasks[id] = {
      ...runTaskFrom(c.task, t),
      status: "IN_PROGRESS",
      attempt,
      dispatch: { gen: lg.gen, session: lg.session, at: new Date().toISOString(), level: x.level, tree },
      verified: null,
      scopeViolations: [],
      collected: null,
    };
    return { attempt, retry };
  });
  syncContract(root, work, id, "IN_PROGRESS", attempt);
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
    ]
      .filter(Boolean)
      .join("\n"),
    { id, attempt, owner: c.task.owner, isolation: c.task.isolation, contract, result, dispatchGen: lg.gen },
  );
}

/** `dir` resolved, if it is a worktree of this repository other than the main one; else an error. */
export function registeredWorktree(root: string, dir: string): string {
  const want = resolve(root, dir);
  const listed = git(root, ["worktree", "list", "--porcelain"])
    .split(/\r?\n/)
    .filter((l) => l.startsWith("worktree "))
    .map((l) => l.slice("worktree ".length));
  const hit = listed.find((x) => samePlace(x, want) && !samePlace(x, root));
  if (!hit) throw new CnError("CN_ARG_INVALID", `--from ${dir} is not a worktree of this repository`, 2);
  return want;
}

export function taskCollect(p: Parsed, root: string, work: string, r: RunState): Result {
  const id = taskId(p);
  const t = r.tasks[id];
  if (!t) throw new CnError("CN_TASK_NOT_FOUND", id, 1);
  const path = resultPath(root, work, id);
  const from = str(p, "from");
  const wt = from ? registeredWorktree(root, from) : null;
  if (wt) {
    // A worker isolated in a worktree can't write into the main tree: it writes the same relative
    // path inside its worktree, and the lead collects it from there.
    const src = join(wt, ".codeneym", "run", work, `task-${id}-result.md`);
    if (!existsSync(src)) throw new CnError("CN_RESULT_MISSING", toPosix(src), 1);
    // A second of tolerance: file systems keep coarser times than the clock.
    if (t.dispatch && statSync(src).mtimeMs < Date.parse(t.dispatch.at) - 1000)
      throw new CnError("CN_RESULT_MISSING", `${toPosix(src)} is older than the dispatch`, 1);
    writeFileAtomic(path, readFileSync(src, "utf8"));
  }
  if (!existsSync(path))
    throw new CnError(
      "CN_RESULT_MISSING",
      `${rel(root, path)}${t.isolation === "worktree" ? " (worker in a worktree: add --from <its worktree path>)" : ""}`,
      1,
    );
  const res = parseResult(readFileSync(path, "utf8"));
  if (res.result.task && res.result.task !== id)
    res.errors.push(`result is for ${res.result.task}, not ${id}`);
  if (res.errors.length)
    return ok(
      "task",
      `CN_RESULT_INVALID: ${rel(root, path)}${res.errors.map((e) => `\n  - ${e}`).join("")}`,
      { errors: res.errors },
      9,
    );
  if (t.status !== "IN_PROGRESS")
    throw new CnError("CN_TASK_TRANSITION", `${id} is ${t.status}, not IN_PROGRESS; nothing to collect`, 8);
  const place = wt ?? root;
  const reported = res.result.files_changed.map((f) => normalisePath(relativeInside(place, f) ?? f));
  const readOnly = readOnlyTasks(p)(t);
  const observed = readOnly
    ? null
    : wt
      ? changedSince(wt, { head: worktreeBase(root, wt), dirty: {} })
      : t.dispatch?.tree
        ? changedSince(root, t.dispatch.tree)
        : null;
  // Work of the main conversation without a file list covers whatever it changed.
  const undeclared = actor(t.owner) === "main" && t.files_owned.length === 0;
  const violations = undeclared
    ? []
    : scopeViolations([...new Set([...reported, ...(observed ?? [])])], t.files_owned);
  const status = res.result.status;
  const collected = ownedContent(place, t.files_owned);
  updateRun(root, work, (x) => {
    x.tasks[id]!.collected = collected;
    x.tasks[id]!.worktree = wt ? toPosix(wt) : null;
    x.tasks[id]!.status = status;
    x.tasks[id]!.scopeViolations = violations;
    x.tasks[id]!.updatedAt = new Date().toISOString();
  });
  syncContract(root, work, id, status, t.attempt);
  appendJournal(root, work, {
    actor: res.result.agent || t.owner,
    task: id,
    event: "result collected",
    outcome: `${status}${violations.length ? `; SCOPE VIOLATION: ${violations.join(", ")}` : ""}`,
  });
  const lines = [
    `Collected ${id}: worker claims ${status} (${res.result.files_changed.length} file(s) changed).`,
  ];
  if (violations.length)
    lines.push(
      `SCOPE VIOLATION: changed outside files_owned: ${violations.join(", ")}. Decide with \`task scope --id ${id} --decision accept|drop --reason "<why>"\`; until then it can't be integrated or VERIFIED.`,
    );
  if (observed) {
    const untouched = reported.filter((f) => !observed.includes(f));
    if (untouched.length) lines.push(`WARNING: reported but not changed: ${untouched.join(", ")}.`);
  } else if (!readOnly)
    lines.push(
      `WARNING: the report couldn't be compared with the files${t.isolation === "worktree" ? " (add --from <its worktree path>)" : ""}; look at \`git status\` yourself.`,
    );
  if (wt && status === "IMPLEMENTED_NOT_VERIFIED")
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
  if (decision === "accept") {
    const readOnly = readOnlyTasks(p);
    for (const [k, o] of Object.entries(r.tasks)) {
      const hit =
        k !== id && o.status === "IN_PROGRESS" && !readOnly(o) ? ownershipOverlaps(files, o.files_owned) : [];
      if (hit.length) throw new CnError("CN_TASK_OVERLAP", `${k} is changing ${hit[0]![1]} right now`, 8);
    }
    const place = t.worktree ? registeredWorktree(root, t.worktree) : root;
    owned = [...t.files_owned, ...files];
    // Edits by the lead since then must stay visible, so the fingerprint moves on only if it still fits.
    if (collected === ownedContent(place, t.files_owned)) collected = ownedContent(place, owned);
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
    cur.scopeViolations = [];
    cur.files_owned = owned;
    cur.collected = collected;
    cur.updatedAt = new Date().toISOString();
  });
  if (decision === "accept") syncContract(root, work, id, t.status, t.attempt, { files_owned: owned });
  appendJournal(root, work, {
    actor: "main",
    task: id,
    event: decision === "accept" ? "scope accepted" : "scope dropped",
    outcome: `${files.join(", ")}: ${reason}`,
  });
  return ok(
    "task",
    decision === "accept"
      ? `${id} now also owns ${files.join(", ")}; its review has to cover them.`
      : `${id}: ${files.join(", ")} ${t.worktree ? "stay behind in the worktree" : "are as they were at the dispatch"}.`,
    { id, decision, files, files_owned: owned },
  );
}

/** Bring a worktree worker's own files into the main tree, whether it committed them or not. */
export function taskIntegrate(p: Parsed, root: string, work: string, r: RunState): Result {
  const id = taskId(p);
  const t = r.tasks[id];
  if (!t) throw new CnError("CN_TASK_NOT_FOUND", id, 1);
  if (t.status !== "IMPLEMENTED_NOT_VERIFIED")
    throw new CnError("CN_TASK_TRANSITION", `${id} is ${t.status}; collect a finished result first`, 8);
  if (!t.worktree)
    throw new CnError(
      "CN_ARG_INVALID",
      `${id} wasn't collected from a worktree; its files are here already`,
      2,
    );
  const wt = registeredWorktree(root, t.worktree);
  requireScopeDecided(id, t);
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
  if (t.collected && ownedContent(wt, t.files_owned) !== t.collected)
    throw new CnError(
      "CN_INTEGRATE_CONFLICT",
      `${id}'s files in ${t.worktree} changed after its result was collected`,
      8,
    );
  const base = worktreeBase(root, wt);
  const changed = changedSince(wt, { head: base, dirty: {} });
  if (!changed) throw new CnError("CN_GIT_FAILED", `cannot tell what changed in ${t.worktree}`);
  const files = changed.filter((f) => !t.files_owned.length || !scopeViolations([f], t.files_owned).length);
  if (!files.length)
    throw new CnError("CN_GIT_EMPTY_DIFF", `${id} changed none of its files in ${t.worktree}`, 1);
  const { copied, deleted, conflicts } = bringFiles(root, wt, base, files);
  if (conflicts.length)
    throw new CnError(
      "CN_INTEGRATE_CONFLICT",
      `the main tree has its own changes to ${conflicts.join(", ")}. Merge them by hand, or hand the task out again`,
      8,
    );
  updateRun(root, work, (x) => {
    x.tasks[id]!.integrated = new Date().toISOString();
  });
  if (!copied.length && !deleted.length)
    return ok("task", `${id}'s files are already in the main tree.`, { id, copied, deleted });
  const what = [
    copied.length ? `copied ${copied.join(", ")}` : "",
    deleted.length ? `deleted ${deleted.join(", ")}` : "",
  ]
    .filter(Boolean)
    .join("; ");
  appendJournal(root, work, { actor: "main", task: id, event: "integrated", outcome: what });
  return ok(
    "task",
    `Integrated ${id}: ${what}. Nothing is committed.\nNext: run the checks here, then get the review.`,
    { id, copied, deleted },
  );
}
