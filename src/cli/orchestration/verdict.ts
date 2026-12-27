import { scanDiff } from "../../lib/bar-check.ts";
import { loadProjectConfig } from "../../lib/config.ts";
import { CnError } from "../../lib/errors.ts";
import { gitRoot, rangeDiff, resolveRef } from "../../lib/git.ts";
import { appendJournal, readJournal } from "../../lib/journal.ts";
import { coversDiff, patchId, taskPatchId } from "../../lib/patch-id.ts";
import { type RunState, updateRun, VERDICT_KINDS, VERDICT_RESULTS, type Verdict } from "../../lib/run.ts";
import { type Approval, actor, approval, sameActor } from "../../lib/verdicts.ts";
import { int, type Parsed, req, str } from "../args.ts";
import { ok, project, type Result, requireWork, workId } from "../common.ts";
import { agentSeen, editedByLead, requireRun } from "./shared.ts";

export function journal(p: Parsed): Result {
  const sub = p.positionals[1];
  const root = project(p);
  const work = workId(p);
  requireWork(root, work);
  if (sub === "add") {
    const line = appendJournal(root, work, {
      actor: str(p, "actor") ?? "main",
      task: str(p, "task") ?? null,
      event: req(p, "event"),
      outcome: str(p, "outcome") ?? null,
    });
    return ok("journal", `Journal: ${line}`, { line });
  }
  if (sub === "show" || sub === undefined) {
    const lines = readJournal(root, work, int(p, "tail"));
    return ok("journal", lines.length ? lines.join("\n") : "Journal is empty.", { lines });
  }
  throw new CnError("CN_ARG_UNKNOWN_COMMAND", `journal ${sub} (use add | show)`, 2);
}

/** The verdict that decides for exactly this diff, leaving out authors and agents that didn't run. */
function matchingReview(
  root: string,
  r: RunState,
  o: { base: string; head: string | null; pid: string; task: string | null; kind?: string },
): Approval {
  const about = (o.task ? [r.tasks[o.task]!] : Object.values(r.tasks)).filter(
    (t) => t.status !== "DEFERRED" && (t.files_owned.length > 0 || actor(t.owner) === "main"),
  );
  const authors = ["implementer", ...about.map((t) => t.owner)];
  // One task's review says nothing about the rest, unless the task is all there is.
  const whole = (v: Verdict) =>
    v.task === null || coversDiff(root, o.base, o.head, r.tasks[v.task]?.files_owned ?? []);
  const matching = r.verdicts.filter(
    (v) =>
      v.patchId === o.pid &&
      (o.task ? v.task === o.task : whole(v)) &&
      v.seen !== false &&
      !authors.some((a) => sameActor(a, v.by)),
  );
  return o.kind
    ? approval(
        matching.filter((v) => v.kind === o.kind),
        [o.kind as Verdict["kind"]],
      )
    : approval(matching, ["review"]);
}

/** One line for `ledger summary`: is there a review of exactly this diff? */
export function reviewLine(p: Parsed, root: string, work: string): string {
  requireWork(root, work);
  const r = requireRun(root, work);
  const base = resolveRef(root, req(p, "base"));
  const headRef = str(p, "head");
  const head = headRef ? resolveRef(root, headRef) : null;
  const pid = patchId(root, base, head);
  const found = pid ? matchingReview(root, r, { base, head, pid, task: null }) : null;
  const v = found?.objection ?? found?.verdict;
  if (!v) return "Review: none recorded for this diff.";
  const how = v.result === "approve" ? "approved" : "changes requested";
  return `Review: ${how} by ${v.by}${v.seen ? "" : " (not confirmed by the record)"}, for exactly this diff.`;
}

export function verdict(p: Parsed): Result {
  const sub = p.positionals[1];
  const root = project(p);
  const work = workId(p);
  requireWork(root, work);
  const r = requireRun(root, work);
  gitRoot(root);
  const baseRef = req(p, "base");
  const base = resolveRef(root, baseRef);
  const headRef = str(p, "head");
  const head = headRef ? resolveRef(root, headRef) : null;
  const pid = patchId(root, base, head);
  if (!pid) throw new CnError("CN_GIT_EMPTY_DIFF", `${baseRef}..${headRef ?? "working tree"}`, 1);
  const taskArg = str(p, "task") ?? null;
  if (taskArg && !(taskArg in r.tasks)) throw new CnError("CN_TASK_NOT_FOUND", taskArg, 1);
  if (sub === "add") {
    const kind = req(p, "kind") as Verdict["kind"];
    if (!VERDICT_KINDS.includes(kind))
      throw new CnError("CN_ARG_INVALID", `--kind must be ${VERDICT_KINDS.join(", ")}`, 2);
    if (kind === "arena" && loadProjectConfig(root).config.orchestration.arena === "off")
      throw new CnError("CN_POLICY_DISABLED", "orchestration.arena is off", 8);
    const result = req(p, "result") as Verdict["result"];
    if (!VERDICT_RESULTS.includes(result))
      throw new CnError("CN_ARG_INVALID", `--result must be ${VERDICT_RESULTS.join(", ")}`, 2);
    const seen = agentSeen(p, root, str(p, "by") ?? "main", taskArg ? r.tasks[taskArg]! : null);
    const v: Verdict = {
      kind,
      result,
      patchId: pid,
      ...(taskArg ? { taskPatchId: taskPatchId(root, base, head, r.tasks[taskArg]!.files_owned) } : {}),
      base,
      head,
      task: taskArg,
      by: (str(p, "by") ?? "main").slice(0, 60),
      at: new Date().toISOString(),
      ...(seen === undefined ? {} : { seen }),
    };
    updateRun(root, work, (x) => {
      x.verdicts.push(v);
      if (x.verdicts.length > 100) x.verdicts = x.verdicts.slice(-100);
    });
    appendJournal(root, work, {
      actor: v.by,
      task: taskArg,
      event: `${kind} verdict`,
      outcome: `${result} · patch ${pid.slice(0, 12)}`,
    });
    const own =
      taskArg && r.level >= 3 && result === "approve" && editedByLead(root, r.tasks[taskArg]!, v.by);
    const note =
      seen === false
        ? ` It doesn't count: no ${v.by} finished ${taskArg ? `since ${taskArg} started` : "in this session"}, as far as the hooks saw. Have the review done, then record it.`
        : own
          ? ` It doesn't count for ${taskArg}: its files changed after the worker's result was collected. Get a review from someone else.`
          : "";
    return ok("verdict", `Recorded ${kind} verdict ${result} for patch ${pid.slice(0, 12)}.${note}`, {
      verdict: v,
    });
  }
  if (sub === "check") {
    const kind = str(p, "kind");
    const found = matchingReview(root, r, { base, head, pid, task: taskArg, kind });
    const latest = found.objection ?? found.verdict;
    const current = latest?.result === "approve";
    const others = r.verdicts.filter((v) => (!kind || v.kind === kind) && (!taskArg || v.task === taskArg));
    const text = current
      ? `Current: ${latest!.kind} verdict approve by ${latest!.by} at ${latest!.at.slice(0, 16)} matches patch ${pid.slice(0, 12)}${actor(latest!.by) === "main" ? " (not independent: say so)" : ""}.`
      : latest
        ? `CN_VERDICT_STALE: the latest verdict for this diff is ${latest.result}, not approve.`
        : `CN_VERDICT_STALE: no review of the whole change matches patch ${pid.slice(0, 12)}${others.length ? ` (${others.length} verdict(s) exist for other diffs, for single tasks or by an author)` : ""}.`;
    return ok("verdict", text, { patchId: pid, current, verdict: latest ?? null }, current ? 0 : 7);
  }
  throw new CnError("CN_ARG_UNKNOWN_COMMAND", `verdict ${sub ?? ""} (use add | check)`, 2);
}

export function checkBar(p: Parsed): Result {
  const root = project(p);
  gitRoot(root);
  const baseRef = req(p, "base");
  const base = resolveRef(root, baseRef);
  const headRef = str(p, "head");
  const head = headRef ? resolveRef(root, headRef) : null;
  const findings = scanDiff(rangeDiff(root, base, head, ["-U0"]));
  if (!findings.length)
    return ok(
      "check-bar",
      `Bar not lowered: no new skips, suppressions or deleted tests in ${baseRef}..${headRef ?? "working tree"}.`,
      {
        findings,
      },
    );
  const text = [
    `CN_BAR_LOWERED: ${findings.length} finding(s) in ${baseRef}..${headRef ?? "working tree"}. Justify each in the evidence table or undo it:`,
    ...findings.map((f) => `  ${f.kind.padEnd(18)} ${f.file}${f.line ? `:${f.line}` : ""}  ${f.text}`),
  ].join("\n");
  return ok("check-bar", text, { findings }, 7);
}
