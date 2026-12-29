// `task`: finds the subcommand; dependency order and overlaps.

import { CnError } from "../../lib/errors.ts";
import { foldersIn } from "../../lib/paths.ts";
import { compareIds, findCycle, missingDependencies, type RunState, topoOrder } from "../../lib/run.ts";
import { ownershipOverlaps } from "../../lib/task.ts";
import type { Parsed } from "../args.ts";
import { ok, project, type Result, requireWork, workId } from "../common.ts";
import { reaches, requireRun, withContracts } from "./shared.ts";
import { standing, taskLine, waitingLines } from "./standing.ts";
import { taskImport, taskNew, taskValidate } from "./task-plan.ts";
import { taskSetStatus } from "./task-status.ts";
import { taskCollect, taskDispatch, taskIntegrate, taskScope } from "./task-work.ts";

export function task(p: Parsed): Result {
  const sub = p.positionals[1];
  const root = project(p);
  const work = workId(p);
  requireWork(root, work);
  const r = requireRun(root, work);
  switch (sub) {
    case "new":
      return taskNew(p, root, work, r);
    case "import":
      return taskImport(p, root, work, r);
    case "validate":
      return taskValidate(p, root, work, r);
    case "dispatch":
      return taskDispatch(p, root, work);
    case "collect":
      return taskCollect(p, root, work, r);
    case "scope":
      return taskScope(p, root, work, r);
    case "integrate":
      return taskIntegrate(p, root, work, r);
    case "set-status":
      return taskSetStatus(p, root, work, r);
    case "graph":
      return taskGraph(p, root, work, withContracts(root, r));
    case "conflicts":
      return taskConflicts(root, work, withContracts(root, r));
    default:
      throw new CnError(
        "CN_ARG_UNKNOWN_COMMAND",
        `task ${sub ?? ""} (use new | import | validate | dispatch | collect | scope | integrate | set-status | graph | conflicts)`,
        2,
      );
  }
}

export function taskGraph(p: Parsed, root: string, work: string, r: RunState): Result {
  const cycle = findCycle(r.tasks);
  if (cycle) throw new CnError("CN_TASK_CYCLE", cycle.join(" → "), 8);
  const missing = missingDependencies(r.tasks);
  const order = topoOrder(r.tasks);
  const now = standing(p, root, r);
  const { ready } = now;
  const lines = [
    `Task graph for ${work} (dependencies first):`,
    ...order.map((id) => taskLine(id, r.tasks[id]!, now.freshness[id])),
    `Ready: ${ready.length ? ready.join(", ") : "none"}`,
    ...waitingLines(now),
  ];
  if (missing.length)
    lines.push(`Missing dependencies: ${missing.map(([a, b]) => `${a} → ${b}`).join(", ")}`);
  return ok("task", lines.join("\n"), { order, ...now, missing, cycle: null });
}

export function taskConflicts(root: string, work: string, r: RunState): Result {
  const ids = Object.keys(r.tasks).sort(compareIds);
  const conflicts: Array<{ a: string; b: string; overlaps: Array<[string, string]>; concurrent: boolean }> =
    [];
  for (let i = 0; i < ids.length; i++)
    for (let j = i + 1; j < ids.length; j++) {
      const a = ids[i]!;
      const b = ids[j]!;
      const o = ownershipOverlaps(r.tasks[a]!.files_owned, r.tasks[b]!.files_owned, foldersIn(root));
      if (!o.length) continue;
      const concurrent = !reaches(r.tasks, a, b) && !reaches(r.tasks, b, a);
      conflicts.push({ a, b, overlaps: o, concurrent });
    }
  const risky = conflicts.filter((c) => c.concurrent);
  const text = conflicts.length
    ? [
        `File ownership overlaps in ${work}:`,
        ...conflicts.map(
          (c) =>
            `  ${c.a} ~ ${c.b}: ${c.overlaps.map(([x, y]) => (x === y ? x : `${x} ~ ${y}`)).join(", ")}${c.concurrent ? "  (no dependency between them: must run serially)" : "  (ordered by dependency)"}`,
        ),
      ].join("\n")
    : `No file ownership overlaps in ${work}.`;
  return ok("task", text, { conflicts, concurrentConflicts: risky.length });
}
