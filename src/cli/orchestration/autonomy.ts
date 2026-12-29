// `run autonomy`: contract, arming and counting of an autopilot run.

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { type CheckRun, checkRuns, runText } from "../../lib/check-run.ts";
import { areaCommands, loadProjectConfig } from "../../lib/config.ts";
import { currentFiles, freshness, someFiles } from "../../lib/current.ts";
import { CnError } from "../../lib/errors.ts";
import { changeDigest } from "../../lib/fingerprint.ts";
import { matchesAny } from "../../lib/glob.ts";
import { appendJournal } from "../../lib/journal.ts";
import { currentLedger, runsOf } from "../../lib/ledger.ts";
import { relativeInside, samePlace } from "../../lib/paths.ts";
import {
  type Autonomy,
  GOAL_REACHED,
  type RunState,
  tickAutonomy,
  updateRun,
  validateAutonomy,
} from "../../lib/run.ts";
import { classifyCommand } from "../../lib/verify-classifier.ts";
import { changedSince, snapshot } from "../../lib/worktree.ts";
import { type Parsed, req, str } from "../args.ts";
import { ok, optionalDataDir, type Result, sessionId, workId } from "../common.ts";
import { requireRun } from "./shared.ts";

/**
 * Is an autopilot's goal reached? The CLI looks where it can: at the tasks, or at the record of the command.
 * Returns a note when only Claude's word is left; throws when the goal isn't shown to be reached.
 */
export function goalNote(p: Parsed, root: string, r: RunState): string {
  const unproven = (why: string) => new CnError("CN_AUTONOMY_UNPROVEN", why, 8);
  const { predicate } = r.autonomy!.contract;
  if (predicate.type === "tasks-verified") {
    const open = Object.entries(r.tasks)
      .filter(([, t]) => t.status !== "VERIFIED")
      .map(([id, t]) => `${id} ${t.status}`);
    if (open.length) throw unproven(`not VERIFIED: ${open.join(", ")}`);
    if (!Object.keys(r.tasks).length) throw unproven("the run has no tasks");
    if (r.gates) {
      const files = currentFiles(root, r);
      const moved = Object.entries(freshness(r, files.now, files.unlisted, files.digests)).flatMap(
        ([id, f]) =>
          f.state === "current"
            ? []
            : [
                `${id} (${f.state === "stale" ? `changed: ${someFiles(f.changed)}` : "nobody can say whether its files changed"})`,
              ],
      );
      if (moved.length)
        throw unproven(
          `not known to be as VERIFIED: ${moved.join(", ")}. Run the checks and verify again: \`task set-status --status VERIFIED\``,
        );
    }
    return "";
  }
  const note = " The goal is self-reported: codeneym has no record of its command.";
  const { config } = loadProjectConfig(root);
  const cls = classifyCommand(predicate.run ?? "", config.verify.commands, areaCommands(config));
  if (!cls.isVerification) return note;
  const goals = checkRuns(root, root, cls);
  if (goals.some((g) => g.lost))
    return " The goal is self-reported: codeneym can't tell in which folder its command runs.";
  const dir = optionalDataDir(p);
  const all = goals.map(runText).join(", ");
  if (!dir) throw unproven(`pass --data-dir and --session, so that the record of "${all}" can be checked`);
  const l = currentLedger(dir, sessionId(p, root));
  if (!l) return note;
  const ran = l.records.flatMap((x) =>
    x.kind === "verify" && x.gen === l.gen
      ? runsOf(x).map((run) => ({ run, passed: x.outcome === "pass" }))
      : [],
  );
  for (const goal of goals) {
    // What passed in another tree or folder, or for a part of the tests, says nothing about the goal.
    const inPlace = (r: CheckRun) =>
      samePlace(r.folder ?? root, goal.folder ?? root) && (r.dir ?? "") === (goal.dir ?? "");
    const those = ran.filter(
      ({ run, passed }) => run.runner === goal.runner && (run.lost ? !passed : inPlace(run)),
    );
    const exact = those.findLastIndex(({ run }) => (run.args ?? "") === (goal.args ?? ""));
    const text = runText(goal);
    if (exact < 0) {
      const other = those.findLast((x) => x.passed);
      throw unproven(
        `"${text}" hasn't run on the current code${other ? `, only "${runText(other.run)}" has` : ""}`,
      );
    }
    if (those.slice(exact).some((x) => !x.passed)) throw unproven(`"${text}" failed on the current code`);
  }
  return predicate.expect
    ? " The goal is self-reported: codeneym doesn't compare what the command printed with `expect`."
    : "";
}

export function autonomy(p: Parsed, root: string): Result {
  const sub = p.positionals[2];
  if (sub === "validate" && !str(p, "work")) {
    const contract = readAutonomyFile(root, req(p, "file"));
    const errors = validateAutonomy(contract);
    if (errors.length)
      return ok("autonomy", `CN_AUTONOMY_INVALID:${errors.map((e) => `\n  - ${e}`).join("")}`, { errors }, 9);
    return ok("autonomy", "Autonomy contract is valid.", { errors: [] });
  }
  const id = workId(p);
  const r = requireRun(root, id);
  if (sub === "set" || sub === "validate") {
    const contract = readAutonomyFile(root, req(p, "file"));
    const errors = validateAutonomy(contract);
    if (errors.length)
      return ok("autonomy", `CN_AUTONOMY_INVALID:${errors.map((e) => `\n  - ${e}`).join("")}`, { errors }, 9);
    if (sub === "validate") return ok("autonomy", "Autonomy contract is valid.", { errors: [] });
    updateRun(root, id, (x) => {
      x.autonomy = {
        contract: contract as Autonomy,
        armed: false,
        armedAt: null,
        iterations: 0,
        consecutiveFailures: 0,
        stopped: null,
      };
    });
    appendJournal(root, id, {
      actor: "main",
      event: "autonomy contract set",
      outcome: (contract as Autonomy).goal,
    });
    return ok(
      "autonomy",
      "Autonomy contract stored (not armed). Show it to the user; arm only after a clear yes.",
      {
        armed: false,
      },
    );
  }
  if (!r.autonomy) throw new CnError("CN_AUTONOMY_NOT_SET", id, 1);
  if (sub === "arm") {
    if (loadProjectConfig(root).config.orchestration.autonomy === "off")
      throw new CnError("CN_POLICY_DISABLED", "orchestration.autonomy is off", 8);
    const tree = snapshot(root);
    updateRun(root, id, (x) => {
      x.autonomy!.tree = tree;
      x.autonomy!.armed = true;
      x.autonomy!.armedAt = new Date().toISOString();
      x.autonomy!.stopped = null;
      delete x.autonomy!.reached;
      x.autonomy!.consecutiveFailures = 0;
    });
    appendJournal(root, id, { actor: "user", event: "autonomy armed", outcome: r.autonomy.contract.goal });
    return ok("autonomy", `Autonomy armed for ${id}: ${r.autonomy.contract.goal}`, { armed: true });
  }
  if (sub === "disarm") {
    const reason = str(p, "reason") ?? "user said stop";
    updateRun(root, id, (x) => {
      x.autonomy!.armed = false;
      x.autonomy!.stopped = reason.slice(0, 200);
    });
    appendJournal(root, id, { actor: "main", event: "autonomy disarmed", outcome: reason });
    return ok("autonomy", `Autonomy disarmed for ${id}: ${reason}`, { armed: false });
  }
  if (sub === "tick") {
    const outcome = req(p, "outcome");
    if (!["pass", "fail", "done"].includes(outcome))
      throw new CnError("CN_ARG_INVALID", "--outcome must be pass, fail or done", 2);
    const note = outcome === "done" && r.autonomy.armed ? goalNote(p, root, r) : "";
    // Whatever tool changed them: the files themselves are compared.
    const { tree, contract } = r.autonomy;
    const outside = tree
      ? (changedSince(root, tree) ?? []).filter((f) => !matchesAny(f, contract.scope))
      : [];
    const files = outcome === "done" && r.base ? changeDigest(root, r.base, null) : null;
    const out = updateRun(root, id, (x) => {
      const stop = tickAutonomy(x.autonomy!, outcome as "pass" | "fail" | "done", new Date(), outside);
      if (stop === GOAL_REACHED)
        x.autonomy!.reached = { at: new Date().toISOString(), selfReported: note !== "", files };
      return { stop, state: x.autonomy! };
    });
    appendJournal(root, id, {
      actor: "main",
      event: `autonomy iteration ${out.state.iterations}`,
      outcome: `${outcome}${out.stop ? `; STOP: ${out.stop}` : ""}${note ? " (self-reported)" : ""}`,
    });
    return ok(
      "autonomy",
      out.stop
        ? `STOP: ${out.stop}. Report to the user.${note}`
        : `Continue (iteration ${out.state.iterations} of ${out.state.contract.limits.max_iterations}).`,
      { stop: out.stop, autonomy: { ...out.state, tree: undefined } },
    );
  }
  if (sub === "show" || sub === undefined)
    return ok("autonomy", JSON.stringify({ ...r.autonomy, tree: undefined }, null, 2), {
      autonomy: { ...r.autonomy, tree: undefined },
    });
  throw new CnError(
    "CN_ARG_UNKNOWN_COMMAND",
    `run autonomy ${sub} (use validate | set | arm | disarm | tick | show)`,
    2,
  );
}

export function readAutonomyFile(root: string, file: string): unknown {
  const abs = resolve(root, file);
  if (relativeInside(root, abs) === null) throw new CnError("CN_PATH_OUTSIDE", file, 2);
  try {
    return JSON.parse(readFileSync(abs, "utf8"));
  } catch (err) {
    throw new CnError(
      "CN_AUTONOMY_INVALID",
      `cannot read ${file}: ${(err as Error).message.split("\n")[0]}`,
      9,
    );
  }
}
