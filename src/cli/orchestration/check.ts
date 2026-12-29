// `run check`: may this run be called finished? One answer per condition. What isn't known is `unknown`, never `pass`.

import { existsSync } from "node:fs";
import { runText } from "../../lib/check-run.ts";
import { checkRules, loadProjectConfig, type Track, trackGap } from "../../lib/config.ts";
import { currentFiles, type Freshness, freshness, someFiles } from "../../lib/current.ts";
import { changeDigest, filesAt } from "../../lib/fingerprint.ts";
import { changedNames, OWN_FILE, rangeDiff, resolveRef } from "../../lib/git.ts";
import { matchesAny } from "../../lib/glob.ts";
import { currentLedger, type Failure, type Ledger, MAX_CMD } from "../../lib/ledger.ts";
import { patchIdOfDiff } from "../../lib/patch-id.ts";
import {
  type Closed,
  compareIds,
  GOAL_REACHED,
  type RunState,
  statusCounts,
  unfinished,
} from "../../lib/run.ts";
import { scopeViolations } from "../../lib/task.ts";
import { taskEvidence } from "../../lib/task-evidence.ts";
import { GONE, type TreeState } from "../../lib/tree.ts";
import { loadWork } from "../../lib/workspace.ts";
import { changedSince, ignoredFiles, nestedRepos, sinceCommit, snapshot } from "../../lib/worktree.ts";
import { type Parsed, str } from "../args.ts";
import { ok, optionalDataDir, type Result, sessionId } from "../common.ts";
import { agreement, approveCommand, onFullTrack } from "./approve.ts";
import { contractPath, doneElsewhere, loadContract, notIntegrated, quoted, requireRun } from "./shared.ts";
import { AUDITOR, mayApprove } from "./verdict.ts";

export type Outcome = "pass" | "accepted" | "fail" | "stale" | "waived" | "unknown" | "not applicable";
type ConditionId =
  "tasks" | "current" | "scope" | "integrated" | "checks" | "review" | "audit" | "track" | "approval";

export interface Condition {
  id: ConditionId;
  outcome: Outcome;
  why: string;
  /** What to do about it, when it is open. */
  next?: string;
}
type Answer = Omit<Condition, "id">;

const OPEN: readonly Outcome[] = ["fail", "stale", "unknown"];
/** The conditions that keep a run from being finished. */
export const openConditions = (list: readonly Condition[]): Condition[] =>
  list.filter((c) => OPEN.includes(c.outcome));

const LEDGER = "--data-dir <dir> --session <id>";
const AGAIN = "repeat `run check`; if it stays so, `git status` shows what is wrong";
/** What to do about a folder that git takes for another repository. */
const NESTED =
  "ask the user about that folder: if its files belong to this project, its own .git has to go; if not, .gitignore should name it";
const UNLISTED: Answer = {
  outcome: "unknown",
  why: "the files that changed since the base can't be listed",
  next: AGAIN,
};
const NOTHING: Answer = { outcome: "not applicable", why: "nothing changed since the run's base" };
const message = (err: unknown) => (err instanceof Error ? err.message : String(err)).split("\n")[0]!;
const names = (ids: readonly string[]) => ids.join(", ");
const oneLine = (text: string) => text.replace(/\s+/g, " ").trim();

export interface Change {
  /** Files that differ from the base, committed or not; null when they can't be listed. */
  files: string[] | null;
  /** The files that a review of the change sees. */
  inDiff: string[];
  /** Folders that are repositories of their own: nobody can say what is in them. */
  nested: string[];
  /** Files of VERIFIED tasks that git ignores, so that no list, check or diff has them. */
  ignored: string[];
  base: string;
  /** Identity of the diff from the base to the files as they are; null when it is empty. */
  pid: string | null;
  /** The changed files exactly as they are (`changeDigest`); null when that can't be known. */
  digest: string | null;
}

/** What git ignores of the files that VERIFIED tasks have, or own when no list of them is on record. */
function ignoredWork(root: string, r: RunState): string[] {
  const files = Object.values(r.tasks).flatMap((t) => {
    if (t.status !== "VERIFIED" || t.verified?.state === "accepted") return [];
    const then = t.verified?.files;
    return then ? Object.keys(then).filter((f) => then[f] !== GONE) : t.files_owned;
  });
  return ignoredFiles(root, null, [...new Set(files)]);
}

/** What the run changed so far, with `now` as the files; the answer for every condition about it when that isn't known. */
export function changeSince(root: string, r: RunState, now: TreeState | null): Change | Answer {
  const unknown = (why: string, next: string): Answer => ({ outcome: "unknown", why, next });
  if (!r.base)
    return unknown(
      "this run has no base on record, so nobody can say what it changed",
      "nothing can settle that in this run; look at the change yourself, for example with `verdict check --base <the commit before the run>`",
    );
  let base: string;
  try {
    base = resolveRef(root, r.base);
  } catch {
    return unknown(
      `the run's base ${r.base.slice(0, 12)} can't be found in this repository`,
      "fetch that commit if it exists elsewhere, then repeat `run check`",
    );
  }
  try {
    const inDiff = changedNames(root, base, null);
    const diff = rangeDiff(root, base, null);
    const pid = patchIdOfDiff(root, diff);
    if (diff.trim() && !pid) return unknown("git gives the change since the base no identity", AGAIN);
    return {
      files: changedSince(root, sinceCommit(base), now)?.filter((f) => f !== OWN_FILE) ?? null,
      inDiff,
      nested: nestedRepos(root),
      ignored: ignoredWork(root, r),
      base,
      pid,
      digest: changeDigest(root, base, null),
    };
  } catch (err) {
    return unknown(`the change since the base can't be read: ${message(err)}`, AGAIN);
  }
}

// ---- the tasks --------------------------------------------------------------------------------

/** What the run said about its autopilot's goal, if it still holds. */
function goal(r: RunState, change: Change | Answer): Answer | null {
  const { reached } = r.autonomy ?? {};
  if (!reached) return null;
  const again = `show the user that the goal is still reached, or arm the autopilot again after their yes and record it: \`run autonomy tick --work ${r.work} --outcome done ${LEDGER}\``;
  const now = "outcome" in change ? null : change.digest;
  if (!now || !reached.files)
    return {
      outcome: "unknown",
      why: "the run has no tasks, and nobody can say whether files changed since its autopilot goal was recorded as reached",
      next: again,
    };
  if (now !== reached.files)
    return {
      outcome: "stale",
      why: "the run has no tasks, and files changed since its autopilot goal was recorded as reached",
      next: again,
    };
  return {
    outcome: "not applicable",
    why: `the run has no tasks, and its autopilot goal was recorded as reached${reached.selfReported ? ". That is self-reported: codeneym couldn't check it" : ""}`,
  };
}

function tasks(r: RunState, change: Change | Answer): Answer {
  const { work } = r;
  const ids = Object.keys(r.tasks).sort(compareIds);
  if (!ids.length) {
    const a = r.autonomy;
    const said = goal(r, change);
    if (said) return said;
    if (a?.stopped === GOAL_REACHED)
      return {
        outcome: "unknown",
        why: "the run has no tasks; its autopilot says that the goal is reached, but not whether that is recorded or self-reported",
        next: `show the user that the goal is reached, or arm the autopilot again after their yes and record it: \`run autonomy tick --work ${work} --outcome done ${LEDGER}\``,
      };
    return {
      outcome: "fail",
      why: "the run has no tasks",
      next: a
        ? `reach the autopilot's goal and record it: \`run autonomy tick --work ${work} --outcome done ${LEDGER}\``
        : `put the work on record: \`task new --work ${work} --id T1 --title "<title>"\`, or \`task import --work ${work} --plan <path>\``,
    };
  }
  const of = (is: (t: RunState["tasks"][string]) => boolean) => ids.filter((id) => is(r.tasks[id]!));
  const done = of((t) => t.status === "VERIFIED");
  const deferred = of((t) => t.status === "DEFERRED");
  const open = unfinished(r);
  if (open.length)
    return {
      outcome: "fail",
      why: `not finished: ${names(open)}`,
      next: `finish them (\`run show --work ${work}\` says what each waits for), or leave one out: \`task set-status --work ${work} --id <id> --status DEFERRED --reason "<why>"\` (one that was handed in goes to FAILED first)`,
    };
  if (!done.length)
    return {
      outcome: "fail",
      why: `every task is DEFERRED (${names(deferred)}), so nothing was done`,
      next: `take one up again: \`task set-status --work ${work} --id ${deferred[0]} --status NOT_STARTED\``,
    };
  const bare = done.filter((id) => !r.tasks[id]!.verified);
  if (bare.length)
    return {
      outcome: "unknown",
      why: `nothing is on record about why ${names(bare)} ${bare.length > 1 ? "are" : "is"} VERIFIED`,
      next: `verify again: ${verifyAgain(work, bare)}`,
    };
  const state = (s: string) => done.filter((id) => r.tasks[id]!.verified!.state === s);
  const [waived, accepted] = [state("waived"), state("accepted")];
  const uncompared = done.filter((id) => r.tasks[id]!.verified!.compared === false);
  const checked = state("verified");
  return {
    outcome: waived.length ? "waived" : deferred.length || accepted.length ? "accepted" : "pass",
    why: [
      checked.length ? `VERIFIED: ${names(checked)}` : "",
      waived.length ? `VERIFIED with waived checks: ${names(waived)}` : "",
      accepted.length ? `accepted, no code: ${names(accepted)}` : "",
      deferred.length ? `DEFERRED, not done: ${names(deferred)}` : "",
      uncompared.length ? `not compared then with the files the checks ran on: ${names(uncompared)}` : "",
    ]
      .filter(Boolean)
      .join("; "),
  };
}

const verifyAgain = (work: string, ids: readonly string[]) =>
  ids.map((id) => `\`task set-status --work ${work} --id ${id} --status VERIFIED ${LEDGER}\``).join(", ");

const highestLevel = (r: RunState) => Math.max(r.level, r.peak?.level ?? 0);

function current(root: string, r: RunState): Answer {
  const files = currentFiles(root, r);
  const fresh = freshness(r, files.now, files.unlisted, files.digests);
  const ids = Object.keys(fresh).filter((id) => r.tasks[id]!.verified?.state !== "accepted");
  if (!ids.length)
    return {
      outcome: "not applicable",
      why: `no task is VERIFIED${Object.keys(fresh).length ? " with code of its own" : ""}`,
    };
  const those = (s: Freshness["state"]) => ids.filter((id) => fresh[id]!.state === s);
  const review = highestLevel(r) >= 3 ? ", get a review of the files as they are" : "";
  const stale = those("stale");
  if (stale.length)
    return {
      outcome: "stale",
      why: `changed since VERIFIED: ${stale.map((id) => `${id} (${someFiles(fresh[id]!.changed, 5)})`).join(", ")}`,
      next: `undo the change, or run the checks${review} and verify again: ${verifyAgain(r.work, stale)}`,
    };
  const unknown = those("unknown");
  if (unknown.length)
    return {
      outcome: "unknown",
      why: `nobody can say whether the files of ${names(unknown)} changed since VERIFIED`,
      next: unknown.some((id) => fresh[id]!.unread)
        ? AGAIN
        : `run the checks${review} and verify again: ${verifyAgain(r.work, unknown)}`,
    };
  return { outcome: "pass", why: `the files are as they were VERIFIED: ${names(ids)}` };
}

/** Tasks that the run wants done. */
const wanted = (r: RunState) =>
  Object.keys(r.tasks)
    .filter((id) => r.tasks[id]!.status !== "DEFERRED")
    .sort(compareIds);

function scope(r: RunState): Answer {
  const ids = wanted(r);
  if (!ids.length) return { outcome: "not applicable", why: "no task to decide about" };
  const open = ids.filter((id) => r.tasks[id]!.scopeViolations.length);
  if (!open.length) return { outcome: "pass", why: "no decision is open about files outside a task" };
  return {
    outcome: "fail",
    why: `a decision is open about files outside the task: ${open.map((id) => `${id} (${someFiles(r.tasks[id]!.scopeViolations, 5)})`).join(", ")}`,
    next: open
      .map((id) => `\`task scope --work ${r.work} --id ${id} --decision accept|drop --reason "<why>"\``)
      .join(", "),
  };
}

function integrated(p: Parsed, root: string, r: RunState): Answer {
  const handedIn = (id: string) => ["IMPLEMENTED_NOT_VERIFIED", "VERIFIED"].includes(r.tasks[id]!.status);
  const ids = wanted(r).filter((id) => doneElsewhere(r.tasks[id]!) && handedIn(id));
  if (!ids.length) return { outcome: "not applicable", why: "no result came from a worktree" };
  const left: string[] = [];
  const out: string[] = [];
  const unread: string[] = [];
  for (const id of ids)
    try {
      const text = notIntegrated(p, root, r, id);
      if (text) {
        out.push(id);
        left.push(text);
      }
    } catch {
      unread.push(id);
    }
  if (left.length)
    return {
      outcome: "fail",
      why: `not in the main tree: what ${names(out)} changed in a worktree`,
      next: left.join(". "),
    };
  if (unread.length)
    return {
      outcome: "unknown",
      why: `the files of ${names(unread)} couldn't be read, so nobody knows whether they are in the main tree`,
      next: AGAIN,
    };
  return { outcome: "pass", why: `nothing is left in a worktree: ${names(ids)}` };
}

// ---- the change since the base ------------------------------------------------------------------

/** The record of the session, or why there is none. */
function readSession(p: Parsed, root: string): Ledger | string {
  const dir = optionalDataDir(p);
  if (!dir) return "the record of the checks wasn't given";
  try {
    return currentLedger(dir, sessionId(p, root)) ?? "this session has no record of checks (hooks inactive?)";
  } catch (err) {
    return `the record of the checks can't be read: ${message(err)}`;
  }
}

/** With a damaged config, rules may be missing that nobody asks for then. */
function withRules(errors: readonly string[], a: Answer): Answer {
  if (!errors.length || a.outcome === "fail" || a.outcome === "stale") return a;
  return {
    outcome: "unknown",
    why: ".codeneym/config.json has errors, so the project's rules aren't all known",
    next: "correct what `config validate` shows",
  };
}

/** The line that failed, on one line. */
const lineOf = ({ record }: Failure) => oneLine(record.cmd) + (record.cmd.length < MAX_CMD ? "" : "…");

/** Failures that nothing has settled, by the line that failed. */
function failuresText(failed: readonly Failure[]): string {
  return [...new Set(failed.map(lineOf))]
    .map((cmd) => {
      // Of several checks in one line, nobody knows which one failed.
      const those = failed.filter((f) => lineOf(f) === cmd);
      const what = names([...new Set(those.map((f) => runText(f.run)))]);
      const where = those.some((f) => f.run.lost) ? " (nobody can tell in which folder it ran)" : "";
      return `"${cmd}" failed${where}, and ${what} hasn't passed here since`;
    })
    .join("; ");
}

/** What settles them. */
function settling(failed: readonly Failure[], waive: string): string {
  const lines = [...new Set(failed.map(lineOf))];
  const again = (of: readonly string[]) => of.map((c) => `\`${c}\``).join(", ");
  const lost = [...new Set(failed.filter((f) => f.run.lost).map(lineOf))];
  const known = lines.filter((c) => !lost.includes(c));
  const moves = lines.some((c) => /(^|[\s(])(cd|pushd|(set|push)-location)\s/i.test(c));
  return [
    known.length ? `run again what failed, exactly as it was and from the same folder: ${again(known)}` : "",
    lost.length
      ? `run these in the project's folder, with a path that has no variable in it: ${again(lost)}`
      : "",
    lines.length > 1
      ? `Several can be repeated in one line with \`&&\`${moves ? ", each `cd` in parentheses with its check" : ""}`
      : "",
    `If one can't pass any more, for example because it was mistyped: ${waive}, and the report has to say so`,
  ]
    .filter(Boolean)
    .join(". ");
}

function checks(
  p: Parsed,
  root: string,
  r: RunState,
  change: Change,
  now: TreeState | null,
  ledger: Ledger | string,
): Answer {
  const { config } = loadProjectConfig(root);
  const code = (files: readonly string[]) => files.filter((f) => !matchesAny(f, config.evidence.ignore));
  if (!change.files)
    return {
      outcome: "unknown",
      why: "the files that changed since the base can't be listed, for example because they are too many",
      next: "commit or remove what isn't part of the work, then repeat `run check`",
    };
  const files = code(change.files);
  // Submodules, folders with a repository of their own, ignored files: no check has a record of them.
  const odd = code([
    ...change.inDiff.filter((f) => !change.files!.includes(f)),
    ...change.nested,
    ...change.ignored,
  ]);
  const unseen: Answer = {
    outcome: "unknown",
    why: `git doesn't show what is in ${someFiles(odd, 5)}, so nobody can say whether the checks ran on that`,
    next: `${change.nested.length ? NESTED : "look at that yourself, and tell the user what you saw"}`,
  };
  if (!files.length && odd.length) return unseen;
  if (!files.length)
    return change.files.length || change.inDiff.length
      ? { outcome: "not applicable", why: "only files changed that `evidence.ignore` covers" }
      : NOTHING;
  const repeat = `\`run check --work ${r.work} ${LEDGER}\``;
  if (typeof ledger === "string") return { outcome: "unknown", why: ledger, next: repeat };
  const ev = taskEvidence(ledger, now, root, config, null, [], { changed: files, strict: true });
  const rules = checkRules(config);
  const known = [...new Set([...rules.required, ...rules.areas.flatMap((a) => a.commands), ...rules.whole])];
  const run = `run the project's checks here, each by itself${known.length ? ` and as a whole (it names ${known.map(quoted).join(", ")})` : ""}, then ${repeat}`;
  const waive = `\`ledger waive --reason "<why>" ${LEDGER}\``;
  if (ev.failed)
    return {
      outcome: "fail",
      why: failuresText(ev.failed),
      next: `${settling(ev.failed, waive)}. Then ${repeat}`,
    };
  if (ev.unread)
    return {
      outcome: "unknown",
      why: ev.why,
      next: ev.unread.length
        ? `run each by itself, without a pipe, \`;\`, \`||\`, parentheses or background: ${[...new Set(ev.unread.map((u) => `\`${runText(u.run)}\``))].join(", ")}. If one can't be run like that: ${waive}, and the report has to say so. Then ${repeat}`
        : `nobody can name them all, so no run settles this: ${run}; then ${waive}, and the report has to say so`,
    };
  if (!ev.ok)
    return {
      outcome: ev.stale ? "stale" : "fail",
      why: ev.why,
      next: ev.stale
        ? `${run}. A file that a check writes every time belongs in .gitignore or, if the user agrees, in \`evidence.ignore\` of the project's config`
        : `${run}. What can't be checked here needs ${waive}, and the report has to say so`,
    };
  if (odd.length) return unseen;
  if (!ev.compared)
    return {
      outcome: "unknown",
      why: `the files can't be compared with those the checks ${ev.state === "waived" ? "were waived for" : "ran on"}`,
      next: run,
    };
  const whose = str(p, "session") ? "" : " in the session that started last (no --session was given)";
  if (ev.state === "waived")
    return {
      outcome: "waived",
      why: `the checks were waived for these files${whose}, so they didn't all pass`,
    };
  return {
    outcome: "pass",
    why: `${ev.checks.map(oneLine).join(", ")} passed on the files as they are${whose}${ev.rewritesSeen ? "" : "; codeneym couldn't tell whether a check changed files while it ran"}`,
  };
}

/** Is there an approval of exactly this change, by somebody who may give it, and no objection since? */
function judged(r: RunState, change: Change, kind: "review" | "audit", needed = true): Answer {
  const { base, pid, digest, inDiff } = change;
  const isAudit = kind === "audit";
  const next = `write the diff with \`review-package --work ${r.work} --base ${base}\`, have ${isAudit ? AUDITOR : "codeneym:reviewer, or somebody else who is neither an author nor the main conversation,"} look at it, and record what they say: \`verdict add --work ${r.work} --kind ${kind} --result approve|changes|reject --base ${base} --by ${isAudit ? AUDITOR : "<who>"} ${LEDGER}\``;
  const may = mayApprove(r, kind, inDiff);
  // The digest decides where both are known: a patch-id is the same for other whitespace.
  const here = r.verdicts.filter((v) => (v.files && digest ? v.files === digest : v.patchId === pid));
  // Anybody can object, about any part of the change; only a later approval of all of it settles that.
  const against = here.findLastIndex((v) => v.result !== "approve" && (!isAudit || v.kind === kind));
  const later = here.slice(against + 1).filter((v) => v.patchId === pid && may(v));
  const exact = later.findLast((v) => v.files && v.files === digest);
  if (against >= 0 && !exact) {
    const v = here[against]!;
    const by = oneLine(v.by);
    return {
      outcome: "fail",
      why: `the latest ${v.kind} verdict${v.task ? ` for ${v.task}` : ""} on this change is "${v.result}", by ${by}`,
      next: `correct what ${by} found, or have somebody independent judge it; for the whole change: ${next}`,
    };
  }
  if (!needed)
    return {
      outcome: "not applicable",
      why: `the run was never above level ${highestLevel(r)}, nor on the full track`,
    };
  const odd = [...(change.files ?? []).filter((f) => !inDiff.includes(f)), ...change.nested];
  if (odd.length || (!pid && change.ignored.length))
    return {
      outcome: "unknown",
      why: `the diff since the base doesn't show ${someFiles(odd.length ? odd : change.ignored, 5)}`,
      next: change.nested.length ? NESTED : "look at that yourself, and tell the user what you saw",
    };
  if (!pid) return change.files ? NOTHING : UNLISTED;
  if (exact) {
    const by = oneLine(exact.by);
    return {
      outcome: "pass",
      why: [
        `${by} approved exactly the change since the base`,
        exact.seen ? "" : `the hooks couldn't confirm that ${by} looked at all of it`,
        change.ignored.length ? `git ignores, so no diff shows: ${someFiles(change.ignored, 5)}` : "",
      ]
        .filter(Boolean)
        .join("; "),
    };
  }
  const vague = later.findLast((v) => !v.files || !digest);
  if (vague)
    return {
      outcome: "unknown",
      why: `nobody can say whether the files are exactly as ${oneLine(vague.by)} approved them`,
      next,
    };
  const old = r.verdicts.findLast(
    (v) => v.kind === kind && !here.includes(v) && (v.result !== "approve" || (v.task === null && may(v))),
  );
  if (old)
    return {
      outcome: "stale",
      why: `${oneLine(old.by)} ${old.result === "approve" ? "approved" : `said "${old.result}" about`} another state of the change, on ${old.at.slice(0, 16).replace("T", " ")}`,
      next,
    };
  const others = here.filter((v) => v.kind === kind);
  const none = isAudit
    ? `no ${AUDITOR} audit of this change is on record`
    : "no independent review of the whole change is on record";
  return {
    outcome: "fail",
    why: `${none}${others.length ? `. These don't count: ${[...new Set(others.map((v) => `${oneLine(v.by)}${v.task ? ` for ${v.task}` : ""}${v.seen === false ? " (the hooks saw no such agent finish)" : ""}`))].join(", ")}` : ""}`,
    next,
  };
}

const review = (root: string, r: RunState, change: Change): Answer =>
  judged(r, change, "review", highestLevel(r) >= 3 || onFullTrack(root, r));

function audit(r: RunState, change: Change): Answer {
  if (!r.risks)
    return {
      outcome: "unknown",
      why: "this run doesn't say whether it has a risk that needs an audit",
      next: `decide with the user, and name it: \`run init --work ${r.work} --level ${r.level} --playbook ${r.playbook} --risk <risk>\``,
    };
  if (!r.risks.length) return { outcome: "not applicable", why: "no risk is recorded" };
  const a = judged(r, change, "audit");
  return { ...a, why: `${a.why} (risks: ${r.risks.join(", ")})` };
}

const trackOf = (root: string, r: RunState): Track => loadWork(root, r.work)?.track ?? "standard";

function track(root: string, r: RunState, change: Change): Answer {
  const { config } = loadProjectConfig(root);
  if (!config.tracks.minimum.length)
    return { outcome: "not applicable", why: "the project has no minimum track" };
  const now = trackOf(root, r);
  const files = [...new Set([...(change.files ?? []), ...change.inDiff])].sort();
  const gap = trackGap(config, now, files, (f, rule) => !scopeViolations([f], [rule]).length);
  if (gap)
    return {
      outcome: "fail",
      why: `${quoted(gap.path)} changed, for which the project wants track ${gap.track} (${quoted(gap.rule)}); this run is on ${now}`,
      next: `\`workspace update --work ${r.work} --track ${gap.track}\``,
    };
  if (!change.files) return UNLISTED;
  if (change.nested.length)
    return {
      outcome: "unknown",
      why: `git doesn't show what is in ${someFiles(change.nested, 5)}`,
      next: NESTED,
    };
  return { outcome: "pass", why: `${now} is enough for the ${files.length} changed file(s)` };
}

function approval(root: string, r: RunState): Answer {
  if (!onFullTrack(root, r)) return { outcome: "not applicable", why: "the run was never on the full track" };
  const ids = wanted(r);
  if (!ids.length) return { outcome: "not applicable", why: "no task to approve" };
  const missing: string[] = [];
  const lost: string[] = [];
  const auto: string[] = [];
  for (const id of ids) {
    if (!existsSync(contractPath(root, r.work, id))) {
      lost.push(id);
      continue;
    }
    const a = agreement(root, r, id, loadContract(root, r.work, id));
    if ("why" in a) missing.push(`${id}: ${a.why}`);
    else if (a.by === "autopilot") auto.push(id);
  }
  const next = approveCommand(r.work);
  if (missing.length)
    return r.gates
      ? { outcome: "fail", why: missing.join("; "), next }
      : {
          outcome: "unknown",
          why: `no approval is on record, which older runs didn't ask for. ${missing.join("; ")}`,
          next,
        };
  if (lost.length)
    return {
      outcome: "unknown",
      why: `the contract of ${names(lost)} is missing, so nobody can say whether it was approved`,
      next: `put ${lost.map((id) => `task-${id}.md`).join(", ")} back into .codeneym/run/${r.work}/`,
    };
  return {
    outcome: "pass",
    why: `every task was approved${auto.length ? `; inside the scope of the autopilot the user armed: ${names(auto)}` : ""}`,
  };
}

// ---- all of it ----------------------------------------------------------------------------------

/** What can't be true any more when files changed while it was looked at. */
const ABOUT_FILES: readonly ConditionId[] = [
  "tasks",
  "current",
  "integrated",
  "checks",
  "review",
  "audit",
  "track",
];

/** Every condition for calling this run finished. Changes nothing in the project; uses git, so never inside a lock. */
export function conditions(p: Parsed, root: string, r: RunState): Condition[] {
  // The record before the files: a check that ends in between can't cover an edit it didn't see.
  const ledger = readSession(p, root);
  const now = snapshot(root);
  const change = changeSince(root, r, now);
  const { errors } = loadProjectConfig(root);
  const about = (use: (c: Change) => Answer) => () => ("outcome" in change ? change : use(change));
  const all: Array<[ConditionId, () => Answer]> = [
    ["tasks", () => tasks(r, change)],
    ["current", () => current(root, r)],
    ["scope", () => scope(r)],
    ["integrated", () => integrated(p, root, r)],
    ["checks", about((c) => withRules(errors, checks(p, root, r, c, now, ledger)))],
    ["review", about((c) => review(root, r, c))],
    ["audit", about((c) => audit(r, c))],
    ["track", about((c) => withRules(errors, track(root, r, c)))],
    ["approval", () => approval(root, r)],
  ];
  const list = all.map(([id, ask]): Condition => {
    try {
      return { id, ...ask() };
    } catch (err) {
      return { id, outcome: "unknown", why: `that couldn't be looked at: ${message(err)}`, next: AGAIN };
    }
  });
  if (JSON.stringify(snapshot(root)) === JSON.stringify(now)) return list;
  return list.map((c) =>
    ABOUT_FILES.includes(c.id) && !OPEN.includes(c.outcome)
      ? {
          id: c.id,
          outcome: "unknown",
          why: "files changed while they were being looked at",
          next: "repeat `run check` when nothing else is writing files",
        }
      : c,
  );
}

const tally = (keys: readonly string[]) => {
  const out: Record<string, number> = {};
  for (const k of keys) out[k] = (out[k] ?? 0) + 1;
  return out;
};

/** What the run's records say in numbers. Nothing is estimated: `unrecorded` are attempts nothing is known about. */
export function counts(r: RunState) {
  const list = Object.values(r.tasks);
  const kept = list.flatMap((t) => t.history ?? []);
  const attempts = list.reduce((n, t) => n + Math.max(t.history?.length ?? 0, t.dispatch ? t.attempt : 0), 0);
  const kinds = [...new Set(r.verdicts.map((v) => v.kind))].sort();
  const to = r.closed?.at ?? r.updatedAt;
  const ms = Date.parse(to) - Date.parse(r.createdAt);
  return {
    tasks: statusCounts(r),
    attempts: { total: attempts, unrecorded: attempts - kept.length },
    failures: tally(
      kept
        .filter((a) => a.outcome === "FAILED" || a.outcome === "BLOCKED")
        .map((a) => a.category ?? "unknown"),
    ),
    verdicts: Object.fromEntries(
      kinds.map((k) => [k, tally(r.verdicts.filter((v) => v.kind === k).map((v) => v.result))]),
    ),
    elapsed: { from: r.createdAt, to, seconds: Number.isFinite(ms) ? Math.round(ms / 1000) : null },
  };
}

// ---- closing, and phases ------------------------------------------------------------------------

/** What goes on record when a run is closed. Uses git, so never inside a lock. */
export function closing(p: Parsed, root: string, r: RunState, reason: string | null): Closed {
  const list = conditions(p, root, r);
  const change = changeSince(root, r, snapshot(root));
  const files = "outcome" in change || !change.files ? null : filesAt(root, change.files);
  const open = openConditions(list).map((c) => `${c.id} (${c.outcome}): ${c.why}`);
  if (!files) open.push("the files couldn't be recorded, so a later change to them can't be seen");
  return {
    at: new Date().toISOString(),
    result: open.length ? "open" : "complete",
    open,
    reason,
    special: list
      .filter((c) => c.outcome === "waived" || c.outcome === "accepted")
      .map((c) => `${c.id} (${c.outcome})`),
    files,
  };
}

const day = (at: string) => at.slice(0, 16).replace("T", " ");

/** How a closed run is described, without looking at any file. */
export function closedLines(c: Closed): string[] {
  return [
    c.result === "complete"
      ? `Closed as complete on ${day(c.at)}`
      : `Closed with open points on ${day(c.at)}${c.reason ? ` (reason: ${oneLine(c.reason)})` : ""}, so it isn't complete:`,
    ...c.open.map((o) => `  ${o}`),
    ...(c.special?.length ? [`Not passed, though not open: ${names(c.special)}`] : []),
  ];
}

/** The files that differ from those at closing; null when that can't be known. */
function changedAfter(root: string, r: RunState, closed: Closed): string[] | null {
  const change = changeSince(root, r, snapshot(root));
  if (!closed.files || "outcome" in change || !change.files) return null;
  const all = [...new Set([...change.files, ...Object.keys(closed.files)])].sort();
  const now = filesAt(root, all);
  return now && all.filter((f) => now[f] !== closed.files![f]);
}

function closedCheck(root: string, r: RunState, closed: Closed): Result {
  const changed = changedAfter(root, r, closed);
  const added = closed.result === "complete" ? unfinished(r) : [];
  const same = changed?.length === 0 && !added.length;
  const again = `Set it back with \`workspace update --work ${r.work} --status active\`, verify, and close it again.`;
  const lines = [
    `Run ${r.work} is closed.`,
    ...closedLines(closed),
    changed === null
      ? "Nobody can say whether files changed since then."
      : changed.length
        ? `Stale: changed since then: ${someFiles(changed, 5)}. ${again}`
        : "Its files are as they were then.",
    ...(added.length ? [`Stale: not finished now: ${names(added)}. ${again}`] : []),
  ];
  return ok(
    "run",
    lines.join("\n"),
    {
      work: r.work,
      base: r.base ?? null,
      closed: { ...closed, files: undefined },
      changed,
      counts: counts(r),
    },
    same && closed.result === "complete" ? 0 : 7,
  );
}

export interface PhaseEnd {
  /** The new base; null when it stays. */
  base: string | null;
  digest: string | null;
  note: string;
}

/** May the next phase start from here? Only after everything passed and was committed. Uses git, so never inside a lock. */
export function phaseEnd(p: Parsed, root: string, r: RunState): PhaseEnd {
  const stays = (why: string): PhaseEnd => ({
    base: null,
    digest: null,
    note: `The base stays, so the next review covers this phase too: ${why}.`,
  });
  if (!r.base) return stays("this run has no base on record");
  const before = snapshot(root);
  if (!before?.head) return stays("there is no commit to start the next phase from");
  const open = openConditions(conditions(p, root, r));
  if (open.length)
    return stays(
      `\`run check --work ${r.work} ${LEDGER}\` doesn't pass: ${open.map((c) => `${c.id} (${c.outcome})`).join(", ")}`,
    );
  const dirty = Object.keys(before.dirty).filter((f) => !f.startsWith(".codeneym/"));
  if (dirty.length) return stays(`not committed: ${someFiles(dirty, 5)}`);
  if (JSON.stringify(snapshot(root)) !== JSON.stringify(before))
    return stays("files changed while they were being looked at");
  return {
    base: before.head,
    digest: changeDigest(root, before.head, null),
    note: `The next phase starts at ${before.head.slice(0, 12)}: give that to \`--base\` from now on.`,
  };
}

export function runCheck(p: Parsed, root: string, work: string): Result {
  const r = requireRun(root, work);
  if (r.closed && loadWork(root, work)?.status === "done") return closedCheck(root, r, r.closed);
  const list = conditions(p, root, r);
  const open = openConditions(list);
  const special = list.filter((c) => c.outcome === "waived" || c.outcome === "accepted");
  const title = open.length
    ? `Run ${work} isn't finished: ${open.length} of ${list.length} conditions are open.`
    : special.length
      ? `Run ${work}: no condition is open, but not all of them passed: ${special.map((c) => `${c.id} (${c.outcome})`).join(", ")}. Say so in the report.`
      : `Run ${work}: every condition that applies has passed.`;
  const lines = [
    title,
    ...list.map((c) => `  ${c.outcome.padEnd(14)}  ${c.id.padEnd(10)}  ${c.why}`),
    ...(open.length ? ["What to do next:", ...open.map((c) => `  ${c.id}: ${c.next}`)] : []),
    ...(open.length && !r.gates
      ? [
          "This run is from an older version, which kept less on record: what is unknown here can't always be settled.",
        ]
      : []),
  ];
  return ok(
    "run",
    lines.join("\n"),
    { work, base: r.base ?? null, conditions: list, open: open.map((c) => c.id), counts: counts(r) },
    open.length ? 7 : 0,
  );
}
