import { existsSync } from "node:fs";
import { loadProjectConfig } from "../../lib/config.ts";
import { someFiles } from "../../lib/current.ts";
import { CnError } from "../../lib/errors.ts";
import { changeDigest, type Files, notListed, ownedDigest, recordable } from "../../lib/fingerprint.ts";
import { matchesAny } from "../../lib/glob.ts";
import { appendJournal } from "../../lib/journal.ts";
import { currentLedger, lookAtTree } from "../../lib/ledger.ts";
import { taskPatchId } from "../../lib/patch-id.ts";
import {
  CATEGORIES,
  type Category,
  endAttempt,
  firstTree,
  type RunState,
  type RunTask,
  updateRun,
  type Verdict,
} from "../../lib/run.ts";
import { contractChecks, isCategory, STATUSES, type TaskStatus, TRANSITIONS } from "../../lib/task.ts";
import { movedSince, type TaskEvidence, taskEvidence, unseenBy } from "../../lib/task-evidence.ts";
import { approval, sameActor } from "../../lib/verdicts.ts";
import { changedSince, sinceCommit } from "../../lib/worktree.ts";
import { type Parsed, req, str } from "../args.ts";
import { ok, optionalDataDir, type Result, sessionId } from "../common.ts";
import { cutNote, recordText } from "./init.ts";
import {
  agentSeen,
  doneElsewhere,
  editedByLead,
  leadsPart,
  loadContract,
  merged,
  notIntegrated,
  quoted,
  reaches,
  readOnlyTasks,
  readResult,
  refuseOrWarn,
  requireRun,
  requireSame,
  resultPath,
  syncContract,
  taskId,
  withContracts,
} from "./shared.ts";
import { standing } from "./standing.ts";

/** Earlier VERIFIED records kept per task. */
const MAX_PAST = 10;

export function requireScopeDecided(id: string, t: RunTask): void {
  if (t.scopeViolations.length)
    throw new CnError(
      "CN_TASK_SCOPE",
      `${t.scopeViolations.join(", ")}. Decide first: \`task scope --id ${id} --decision accept|drop --reason "<why>"\``,
      8,
    );
}

/** `--category`: why a task is BLOCKED or FAILED. */
export function categoryOption(p: Parsed): Category | null {
  const given = str(p, "category");
  if (given === undefined) return null;
  if (!isCategory(given))
    throw new CnError(
      "CN_ARG_INVALID",
      `--category ${quoted(given)} is unknown; use ${CATEGORIES.join(", ")}`,
      2,
    );
  return given;
}

/** A result that is there and could be collected says more than a status set by hand, so it must not be passed over. */
function requireCollected(root: string, r: RunState, id: string): string {
  const path = resultPath(root, r.work, id);
  if (!existsSync(path) || readResult(path, id).errors.length) return "";
  return `${refuseOrWarn(
    r,
    "CN_TASK_TRANSITION",
    `${id} has a result that wasn't collected, and what it says would be lost. Collect it first: \`task collect --id ${id}\` (\`--category\` records another reason)`,
  )}.`;
}

export function taskSetStatus(p: Parsed, root: string, work: string, r: RunState): Result {
  const id = taskId(p);
  const to = req(p, "status") as TaskStatus;
  if (!STATUSES.includes(to))
    throw new CnError("CN_ARG_INVALID", `--status must be one of ${STATUSES.join(", ")}`, 2);
  const category = categoryOption(p);
  if (category && to !== "FAILED" && to !== "BLOCKED")
    throw new CnError("CN_ARG_INVALID", `--category goes with FAILED or BLOCKED, not with ${to}`, 2);
  const t = r.tasks[id];
  if (!t) throw new CnError("CN_TASK_NOT_FOUND", id, 1);
  if (to === "IN_PROGRESS") throw new CnError("CN_TASK_TRANSITION", "use `task dispatch` to start a task", 2);
  // Verifying again isn't a new status: everything is checked anew, and a refusal leaves the old record.
  const again = t.status === "VERIFIED" && to === "VERIFIED";
  if (!again && !TRANSITIONS[t.status].includes(to))
    throw new CnError("CN_TASK_TRANSITION", `${id}: ${t.status} → ${to}`, 8);
  const { text: reason, cut } = recordText(str(p, "reason"));
  if ((to === "DEFERRED" || to === "FAILED" || to === "BLOCKED") && !reason)
    throw new CnError("CN_ARG_MISSING", `--reason (required for ${to})`, 2);
  let verified: RunTask["verified"] = null;
  let ev: TaskEvidence | null = null;
  let reviewNote = "";
  const readOnly = to === "VERIFIED" && readOnlyTasks(p)(t);
  if (to === "VERIFIED") requireScopeDecided(id, t);
  const left = to === "VERIFIED" ? notIntegrated(p, root, r, id) : null;
  const warning = left ? `${refuseOrWarn(r, "CN_TASK_NOT_INTEGRATED", left)}.` : "";
  if (readOnly && reason) {
    // Nothing to test and no diff to review: somebody looked at the result, and says how.
    verified = { gen: null, session: null, state: "accepted", at: new Date().toISOString(), reason };
  } else if (to === "VERIFIED") {
    const dir = optionalDataDir(p);
    if (!dir)
      throw new CnError(
        "CN_TASK_UNVERIFIED",
        "pass --data-dir (and --session) so the ledger can be checked",
        8,
      );
    const sid = sessionId(p, root);
    const l = currentLedger(dir, sid);
    if (!l) throw new CnError("CN_TASK_UNVERIFIED", "no ledger for this session (hooks inactive?)", 8);
    const { config } = loadProjectConfig(root);
    const now = lookAtTree(root).tree;
    // The contract is read now, so that a wrong command in it can be corrected.
    const named = contractChecks(loadContract(root, work, id).body);
    const owned = t.files_owned.length ? t.files_owned : null;
    const first = owned ? null : firstTree(t);
    const changed = first && changedSince(root, first);
    // Of a task's own files, those that changed at all in this run.
    const since = owned && r.base ? changedSince(root, sinceCommit(r.base)) : changed;
    ev = taskEvidence(l, now, root, config, owned, named, { changed: since ?? [] });
    if (!ev.ok)
      throw new CnError(
        "CN_TASK_UNVERIFIED",
        `${ev.why}${readOnly ? ". For a task without code, say how its result was checked: --reason" : ""}`,
        8,
      );
    if (t.dispatch?.session === sid && t.dispatch.gen !== null && l.gen < t.dispatch.gen)
      throw new CnError("CN_TASK_UNVERIFIED", "ledger generation is older than the dispatch", 8);
    const level = Math.max(r.level, t.dispatch?.level ?? 0);
    if (level >= 3) {
      const since = t.dispatch?.at ?? "";
      const verdicts = r.verdicts.filter((v) => v.task === id && v.at >= since);
      // The author's verdicts never count; among the others the latest one decides.
      const others = verdicts.filter((v) => !sameActor(v.by, t.owner));
      const own = (v: Verdict) => v.result === "approve" && editedByLead(root, t, v.by);
      const { verdict: review, objection } = approval(
        others.filter((v) => !own(v)),
        t.arena ? ["review", "arena"] : ["review"],
      );
      const latest = objection ?? review;
      const last = others.at(-1);
      if (last && own(last))
        throw new CnError(
          "CN_TASK_REVIEW_REQUIRED",
          `L${level}: ${id}'s files ${leadsPart(t)}, so the approval by ${last.by} isn't independent; get a review of the current files from someone else`,
          8,
        );
      if (!latest && verdicts.some((v) => v.result === "approve" && sameActor(v.by, t.owner)))
        throw new CnError(
          "CN_TASK_REVIEW_REQUIRED",
          `L${level}: the approving verdict is by the task's own author (${t.owner}); the verifier must be someone else`,
          8,
        );
      if (latest && latest.result !== "approve")
        throw new CnError(
          "CN_TASK_REVIEW_REQUIRED",
          `L${level}: the latest verdict is ${latest.result} by ${latest.by}; fix it and record a new approving verdict`,
          8,
        );
      if (!latest)
        throw new CnError(
          "CN_TASK_REVIEW_REQUIRED",
          `L${level}: record one with \`verdict add --task ${id} --kind review --result approve --base <ref>\``,
          8,
        );
      const seen = latest.seen ?? agentSeen(p, root, latest.by, t);
      if (seen === false)
        throw new CnError(
          "CN_TASK_REVIEW_REQUIRED",
          `L${level}: no ${latest.by} finished since ${id} started, as far as the hooks saw; have the review done and record it`,
          8,
        );
      if (seen === undefined)
        reviewNote = `The record can't confirm that ${latest.by} did this review. Say so in the report.`;
      if (latest.taskPatchId === null && t.files_owned.length)
        throw new CnError(
          "CN_TASK_REVIEW_REQUIRED",
          `L${level}: the diff ${latest.by} approved has none of ${id}'s files in it. ${notInDiff(root, id, t, latest, r.base)}`,
          8,
        );
      if (r.gates && !latest.taskFiles)
        throw new CnError(
          "CN_TASK_REVIEW_REQUIRED",
          `L${level}: the verdict by ${latest.by} doesn't say how ${id}'s files were then, so they can't be compared; review them again and record it`,
          8,
        );
      if (
        latest.taskPatchId !== taskPatchId(root, latest.base, null, t.files_owned) ||
        (r.gates && latest.taskFiles !== changeDigest(root, latest.base, null, t.files_owned))
      )
        throw new CnError(
          "CN_TASK_REVIEW_REQUIRED",
          `L${level}: ${id}'s files aren't what ${latest.by} approved (changed since, or not merged here yet); merge or review them again`,
          8,
        );
    }
    const print = owned ? recordable(root, { owned }) : changed && recordable(root, { files: changed });
    const files = print?.files ?? null;
    // An edit since the comparison above must not be sealed with it.
    const code = codeOnly(files ?? {}, config.evidence.ignore);
    const unseen = now ? unseenBy(root, now, code) : [];
    const moved = now ? movedSince(root, now, code, unseen) : [];
    if (unseen.length || (print && !print.files && print.why === "only ignored")) ev.compared = false;
    if (moved.length)
      throw new CnError(
        "CN_TASK_UNVERIFIED",
        `${moved.join(", ")} changed just now; run the checks again`,
        8,
      );
    const whole =
      print && !print.files && print.why === "too many" && owned ? ownedDigest(root, owned) : null;
    verified = {
      ...(whole ? { digest: whole } : {}),
      gen: l.gen,
      session: sid,
      state: ev.state,
      at: new Date().toISOString(),
      files,
      checks: ev.checks,
      head: now?.head ?? null,
      compared: ev.compared,
    };
  }
  const here = verified && !left && !readOnly && doneElsewhere(t) ? merged(root, t).without : null;
  let passedOver = "";
  const from = updateRun(root, work, (x) => {
    const cur = x.tasks[id]!;
    const before = cur.status;
    // Evidence and review were looked at for the task as it was.
    if (to === "VERIFIED") requireSame(id, t, cur);
    else if (!TRANSITIONS[before].includes(to))
      throw new CnError("CN_TASK_TRANSITION", `${id}: ${before} → ${to}`, 8);
    if (before === "IN_PROGRESS" && (to === "FAILED" || to === "BLOCKED"))
      passedOver = requireCollected(root, x, id);
    if (before === "VERIFIED" && cur.verified) {
      const { files: _, ...old } = cur.verified;
      cur.past = [...(cur.past ?? []), old].slice(-MAX_PAST);
    }
    if (verified || before === "VERIFIED") cur.verified = verified;
    // Later the main tree moves on, and nobody could tell any more that the files were here.
    if (verified && here) {
      cur.integrated ??= verified.at;
      cur.without = here;
    }
    // Deferring a task, or taking it up again, says nothing about its last attempt.
    if (to !== "DEFERRED" && to !== "NOT_STARTED") endAttempt(cur, to, { category, reason });
    cur.status = to;
    cur.updatedAt = new Date().toISOString();
    syncContract(root, work, id, to, cur.attempt);
    return before;
  });
  appendJournal(root, work, {
    actor: "main",
    task: id,
    event: `status ${to}${category ? ` (${category})` : ""}`,
    outcome: !verified
      ? (reason ?? `from ${from}`)
      : verified.state === "accepted"
        ? `accepted, no code: ${reason}`
        : `ledger ${verified.state} at gen ${verified.gen}`,
  });
  const next = to === "VERIFIED" ? standing(p, root, withContracts(root, requireRun(root, work))).ready : [];
  // A result that no longer holds: whatever was built on it needs another look.
  const waiting =
    from === "VERIFIED" && !again
      ? Object.entries(r.tasks)
          .filter(([d, x]) => d !== id && reaches(r.tasks, d, id) && x.status !== "DEFERRED")
          .map(([d, x]) => `${d} (${x.status})`)
      : [];
  const more = next.length
    ? ` Now ready: ${next.join(", ")}.`
    : waiting.length
      ? ` Waiting for it: ${waiting.join(", ")}.`
      : "";
  const notes = [
    warning,
    passedOver,
    cut ? cutNote("reason") : "",
    ev?.unconfirmed.length
      ? `Not confirmed by the record, because codeneym doesn't know these as checks: ${ev.unconfirmed.join(" · ")}. Say what you saw when you ran them.`
      : "",
    ev && !ev.compared
      ? `The files couldn't be compared with those the checks ran on. Say so in the report.`
      : "",
    ev && !ev.rewritesSeen
      ? "codeneym couldn't tell whether a check changed files while it ran. Running it once more by itself settles that."
      : "",
    reviewNote,
  ].filter(Boolean);
  const what =
    verified?.state === "accepted"
      ? `${id}: ${from} → VERIFIED (accepted, no code).`
      : again
        ? `${id}: VERIFIED again.`
        : `${id}: ${from} → ${to}.`;
  return ok("task", [`${what}${more}`, ...notes].join("\n"), {
    id,
    from,
    to,
    verified,
    unconfirmed: ev?.unconfirmed ?? [],
    ready: next,
    warnings: [warning, passedOver].filter(Boolean),
  });
}

/** Why an approved diff can have none of a task's files, and what to do. Never how to commit an ignored file. */
function notInDiff(root: string, id: string, t: RunTask, review: Verdict, start: string | undefined): string {
  const print = recordable(root, { owned: t.files_owned });
  const mine = Object.keys(print.files ?? {});
  const ignored =
    !print.files && print.why === "only ignored" ? t.files_owned : mine.length ? notListed(root, mine) : [];
  const listed = mine.filter((f) => !ignored.includes(f));
  const out: string[] = [];
  if (listed.length && review.base !== start)
    out.push(
      `The review's base may be wrong, because ${someFiles(listed)} may be committed already: have it reviewed again with \`--base ${start ?? `<the commit before ${id}>`}\``,
    );
  if (ignored.length)
    out.push(
      `git ignores ${someFiles(ignored)}, so no diff can show that. Only the user decides whether it belongs in the repository, as such files are often local settings or credentials. The other way: set ${id} to FAILED, take it out of files_owned in the contract and dispatch ${id} again`,
    );
  return out.join(". ") || "Review their change";
}

/** The files that count as code. */
const codeOnly = (files: Files, ignore: readonly string[]): Files =>
  Object.fromEntries(Object.entries(files).filter(([f]) => !matchesAny(f, ignore)));
