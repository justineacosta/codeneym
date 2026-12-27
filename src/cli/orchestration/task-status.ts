import { areaCommands, checkRules, loadProjectConfig } from "../../lib/config.ts";
import { CnError } from "../../lib/errors.ts";
import { appendJournal } from "../../lib/journal.ts";
import { currentLedger, evidence } from "../../lib/ledger.ts";
import { taskPatchId } from "../../lib/patch-id.ts";
import { type RunState, type RunTask, readyTasks, updateRun, type Verdict } from "../../lib/run.ts";
import { contractChecks, STATUSES, type TaskStatus, TRANSITIONS } from "../../lib/task.ts";
import { approval, sameActor } from "../../lib/verdicts.ts";
import { classifyCommand } from "../../lib/verify-classifier.ts";
import { type Parsed, req, str } from "../args.ts";
import { ok, optionalDataDir, type Result, sessionId } from "../common.ts";
import {
  agentSeen,
  editedByLead,
  loadContract,
  reaches,
  requireRun,
  syncContract,
  taskId,
  withContracts,
} from "./shared.ts";

export function requireScopeDecided(id: string, t: RunTask): void {
  if (t.scopeViolations.length)
    throw new CnError(
      "CN_TASK_SCOPE",
      `${t.scopeViolations.join(", ")}. Decide first: \`task scope --id ${id} --decision accept|drop --reason "<why>"\``,
      8,
    );
}

export function taskSetStatus(p: Parsed, root: string, work: string, r: RunState): Result {
  const id = taskId(p);
  const to = req(p, "status") as TaskStatus;
  if (!STATUSES.includes(to))
    throw new CnError("CN_ARG_INVALID", `--status must be one of ${STATUSES.join(", ")}`, 2);
  const t = r.tasks[id];
  if (!t) throw new CnError("CN_TASK_NOT_FOUND", id, 1);
  if (to === "IN_PROGRESS") throw new CnError("CN_TASK_TRANSITION", "use `task dispatch` to start a task", 2);
  if (!TRANSITIONS[t.status].includes(to))
    throw new CnError("CN_TASK_TRANSITION", `${id}: ${t.status} → ${to}`, 8);
  const reason =
    str(p, "reason")
      ?.replace(/[\r\n]+/g, " ")
      .slice(0, 300) ?? null;
  if ((to === "DEFERRED" || to === "FAILED" || to === "BLOCKED") && !reason)
    throw new CnError("CN_ARG_MISSING", `--reason (required for ${to})`, 2);
  let verified: RunTask["verified"] = null;
  let unconfirmed: string[] = [];
  let reviewNote = "";
  if (to === "VERIFIED") {
    requireScopeDecided(id, t);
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
    const rules = checkRules(config);
    // Any passing check isn't enough: the ones the contract names have to pass too. The contract is read
    // now, so that a wrong command in it can be corrected.
    const own = contractChecks(loadContract(root, work, id).body).map((cmd) => ({
      cmd,
      cls: classifyCommand(cmd, config.verify.commands, areaCommands(config)),
    }));
    unconfirmed = own.filter((x) => !x.cls.isVerification).map((x) => x.cmd);
    const named = own.flatMap((x) => (x.cls.isVerification ? (x.cls.runners ?? []) : []));
    const ev = evidence(l, { ...rules, required: [...new Set([...rules.required, ...named])] });
    if (ev.state !== "verified" && ev.state !== "waived")
      throw new CnError(
        "CN_TASK_UNVERIFIED",
        `ledger evidence is ${ev.state} at generation ${l.gen}${ev.missing ? ` (not run yet: ${ev.missing.join(", ")})` : ev.untested ? ` (only ${ev.untested} passed, no test has run)` : ""}`,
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
          `L${level}: ${id}'s files changed after the worker's result was collected, so the approval by ${last.by} isn't independent; get a review of the current files from someone else`,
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
        reviewNote = `\nThe record can't confirm that ${latest.by} did this review. Say so in the report.`;
      if (latest.taskPatchId === null && t.files_owned.length)
        throw new CnError(
          "CN_TASK_REVIEW_REQUIRED",
          `L${level}: the diff ${latest.by} approved has none of ${id}'s files in it; review their change`,
          8,
        );
      if (latest.taskPatchId !== taskPatchId(root, latest.base, null, t.files_owned))
        throw new CnError(
          "CN_TASK_REVIEW_REQUIRED",
          `L${level}: ${id}'s files aren't what ${latest.by} approved (changed since, or not merged here yet); merge or review them again`,
          8,
        );
    }
    verified = { gen: l.gen, session: sid, state: ev.state, at: new Date().toISOString() };
  }
  updateRun(root, work, (x) => {
    const cur = x.tasks[id]!;
    cur.status = to;
    if (verified || t.status === "VERIFIED") cur.verified = verified;
    cur.updatedAt = new Date().toISOString();
  });
  syncContract(root, work, id, to, t.attempt);
  appendJournal(root, work, {
    actor: "main",
    task: id,
    event: `status ${to}`,
    outcome: verified ? `ledger ${verified.state} at gen ${verified.gen}` : (reason ?? `from ${t.status}`),
  });
  const next = to === "VERIFIED" ? readyTasks(withContracts(root, requireRun(root, work))) : [];
  // A result that no longer holds: whatever was built on it needs another look.
  const waiting =
    t.status === "VERIFIED"
      ? Object.entries(r.tasks)
          .filter(([d, x]) => d !== id && reaches(r.tasks, d, id) && x.status !== "DEFERRED")
          .map(([d, x]) => `${d} (${x.status})`)
      : [];
  const more = next.length
    ? ` Now ready: ${next.join(", ")}.`
    : waiting.length
      ? ` Waiting for it: ${waiting.join(", ")}.`
      : "";
  const open = unconfirmed.length
    ? `\nNot confirmed by the record, because codeneym doesn't know these as checks: ${unconfirmed.join(" · ")}. Say what you saw when you ran them.`
    : "";
  return ok("task", `${id}: ${t.status} → ${to}.${more}${open}${reviewNote}`, {
    id,
    from: t.status,
    to,
    verified,
    unconfirmed,
    ready: next,
  });
}
