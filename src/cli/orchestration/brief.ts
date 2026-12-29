// `brief`: one task of a plan as a file of its own, for the agent that builds it.

import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { CnError } from "../../lib/errors.ts";
import { writeFileAtomic } from "../../lib/fsx.ts";
import { relativeInside, workDir } from "../../lib/paths.ts";
import { buildBrief, parseTasks } from "../../lib/plan.ts";
import { planHash } from "../../lib/workspace.ts";
import { int, type Parsed, req } from "../args.ts";
import { ok, project, type Result, requireWork, workId } from "../common.ts";

export function brief(p: Parsed): Result {
  const root = project(p);
  const id = workId(p);
  const work = requireWork(root, id);
  const planArg = req(p, "plan");
  const n = int(p, "task");
  if (n === undefined) throw new CnError("CN_ARG_MISSING", "--task", 2);
  const planAbs = resolve(root, planArg);
  if (relativeInside(root, planAbs) === null) throw new CnError("CN_PATH_OUTSIDE", planArg, 2);
  if (!existsSync(planAbs)) throw new CnError("CN_PLAN_NOT_FOUND", planArg, 2);
  const md = readFileSync(planAbs, "utf8");
  const tasks = parseTasks(md);
  if (tasks.length === 0)
    throw new CnError("CN_PLAN_MALFORMED", "expected headings like `### Task 1: ...`", 2);
  const relPlan = relativeInside(root, planAbs)!;
  const text = buildBrief(md, n, relPlan);
  if (!text)
    throw new CnError("CN_PLAN_TASK_NOT_FOUND", `task ${n}; plan has ${tasks.map((t) => t.n).join(", ")}`, 1);
  const out = join(workDir(root, id), `task-${n}-brief.md`);
  writeFileAtomic(out, text);
  const rel = relativeInside(root, out)!;
  const planChanged =
    work.artifacts.plan === relPlan &&
    work.artifacts.planHash !== undefined &&
    work.artifacts.planHash !== planHash(md);
  const warning = planChanged
    ? "\nWARNING: the plan changed since it was recorded with `workspace update --plan`; confirm the change was approved, then re-record it."
    : "";
  return ok("brief", `Wrote ${rel} (${text.length} chars) for task ${n} of ${tasks.length}${warning}`, {
    path: rel,
    task: n,
    tasks: tasks.length,
    planChanged,
  });
}
