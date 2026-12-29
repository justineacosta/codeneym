// `task new`, `import` and `validate`: contracts before a task starts.

import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { BUILTIN_AGENTS, buildIndex } from "../../lib/capabilities.ts";
import { loadProjectConfig } from "../../lib/config.ts";
import { CnError } from "../../lib/errors.ts";
import { writeFileAtomic } from "../../lib/fsx.ts";
import { appendJournal } from "../../lib/journal.ts";
import { relativeInside } from "../../lib/paths.ts";
import { field, parseTasks, planDepends, planFiles } from "../../lib/plan.ts";
import {
  compareIds,
  findCycle,
  missingDependencies,
  type RunState,
  type RunTask,
  updateRun,
} from "../../lib/run.ts";
import {
  ARENA_RE,
  defaultBody,
  ISOLATION,
  type Isolation,
  parseTask,
  renderTask,
  type TaskContract,
} from "../../lib/task.ts";
import { type Parsed, req, str } from "../args.ts";
import { csv, ok, pluginRoot, type Result } from "../common.ts";
import {
  contractPath,
  contractProblems,
  hasOwn,
  loadContract,
  refuseOrWarn,
  rel,
  runTaskFrom,
  taskId,
  unknownNames,
  withContracts,
} from "./shared.ts";

export function buildContract(
  r: RunState,
  f: {
    id: string;
    title: string;
    owner?: string;
    depends?: string[];
    files?: string[];
    read?: string[];
    isolation?: string;
    arena?: string;
    skills?: string[];
  },
): TaskContract {
  const isolation = (f.isolation ?? "none") as Isolation;
  if (!ISOLATION.includes(isolation))
    throw new CnError("CN_ARG_INVALID", "--isolation must be none or worktree", 2);
  return {
    id: f.id,
    title: f.title.replace(/[\r\n]+/g, " ").slice(0, 120),
    status: "NOT_STARTED",
    level: r.level,
    owner: f.owner ?? "codeneym:implementer",
    depends_on: f.depends ?? [],
    files_owned: f.files ?? [],
    files_read: f.read ?? [],
    isolation,
    ...(f.arena === undefined ? {} : { arena: f.arena }),
    skills: f.skills ?? [],
    permissions: { commits: false, installs: false, network: false },
    approval_required: [],
    timeout_turns: 60,
    attempt: 1,
  };
}

/** Add contracts to the run; refuses unknown names and dependencies, and cycles, before writing anything. */
export function addContracts(
  p: Parsed,
  root: string,
  work: string,
  items: Array<{ contract: TaskContract; body: string }>,
): { created: string[]; warnings: string[] } {
  const unknown = unknownNames(p, root);
  return updateRun(root, work, (r) => {
    const next: Record<string, RunTask> = { ...r.tasks };
    const fresh = items.filter(
      (it) => !(it.contract.id in r.tasks) && !existsSync(contractPath(root, work, it.contract.id)),
    );
    for (const it of fresh) next[it.contract.id] = runTaskFrom(it.contract);
    const missing = missingDependencies(next);
    if (missing.length)
      throw new CnError(
        "CN_TASK_DEPENDENCIES",
        `unknown task(s): ${missing.map(([a, b]) => `${a} → ${b}`).join(", ")}`,
        8,
      );
    const cycle = findCycle(next);
    if (cycle) throw new CnError("CN_TASK_CYCLE", cycle.join(" → "), 8);
    const wrong = fresh.flatMap(({ contract: c }) => {
      const names = unknown(c);
      return names.length ? [`${c.id}: ${names.join("; ")}`] : [];
    });
    const warnings = wrong.length ? [refuseOrWarn(r, "CN_TASK_OWNER_UNKNOWN", wrong.join(". "))] : [];
    const texts = fresh.map((it) => {
      for (const a of r.declined ?? [])
        if (!it.contract.approval_required.includes(a)) it.contract.approval_required.push(a);
      const text = renderTask(it.contract, it.body);
      const parsed = parseTask(text);
      if (parsed.errors.length)
        throw new CnError("CN_TASK_INVALID", `${it.contract.id}: ${parsed.errors.join("; ")}`, 9);
      return { id: it.contract.id, text };
    });
    for (const { id, text } of texts) writeFileAtomic(contractPath(root, work, id), text);
    r.tasks = next;
    return { created: texts.map((x) => x.id), warnings };
  });
}

export function taskNew(p: Parsed, root: string, work: string, r: RunState): Result {
  const id = taskId(p);
  const arena = str(p, "arena");
  if (arena !== undefined && !ARENA_RE.test(arena))
    throw new CnError("CN_ARG_INVALID", "--arena must be lowercase letters, digits and hyphens", 2);
  if (arena !== undefined && loadProjectConfig(root).config.orchestration.arena === "off")
    throw new CnError("CN_POLICY_DISABLED", "orchestration.arena is off", 8);
  const c = buildContract(r, {
    id,
    title: req(p, "title"),
    owner: str(p, "owner"),
    depends: csv(str(p, "depends")),
    files: csv(str(p, "files")),
    read: csv(str(p, "read")),
    isolation: str(p, "isolation"),
    arena,
    skills: csv(str(p, "skills")),
  });
  const body = defaultBody(c, work, str(p, "objective"), str(p, "verify"));
  const { created, warnings } = addContracts(p, root, work, [{ contract: c, body }]);
  const path = rel(root, contractPath(root, work, id));
  if (!created.length)
    return ok("task", `Task ${id} already exists (${path}); not overwritten.`, { id, path, created: false });
  appendJournal(root, work, { actor: "main", task: id, event: "contract written", outcome: c.title });
  const wrote = `Wrote ${path}. Fill in the placeholders, then run \`task validate --id ${id}\`.`;
  return ok("task", [wrote, ...warnings].join("\n"), { id, path, created: true, warnings });
}

export function taskImport(p: Parsed, root: string, work: string, r: RunState): Result {
  const planArg = req(p, "plan");
  const abs = resolve(root, planArg);
  if (relativeInside(root, abs) === null) throw new CnError("CN_PATH_OUTSIDE", planArg, 2);
  if (!existsSync(abs)) throw new CnError("CN_PLAN_NOT_FOUND", planArg, 2);
  const md = readFileSync(abs, "utf8");
  const tasks = parseTasks(md);
  if (!tasks.length) throw new CnError("CN_PLAN_MALFORMED", "expected headings like `### Task 1: ...`", 2);
  const planRel = rel(root, abs);
  const { agents } = buildIndex(pluginRoot(p));
  /** Names that a plan gives in full, and the project's or user's own agents; any other is one of codeneym's. */
  const asWritten = (owner: string) =>
    owner.includes(":") ||
    owner === "main" ||
    BUILTIN_AGENTS.includes(owner) ||
    (!agents.some((a) => a.name === owner) && hasOwn(root, "agents", owner));
  const items = tasks.map((t) => {
    const read = (name: string, parse: (items: string[]) => string[]) => {
      try {
        return parse(field(t.body, name));
      } catch (err) {
        throw new CnError("CN_PLAN_MALFORMED", `Task ${t.n}: ${(err as Error).message}`, 2);
      }
    };
    const line = (name: string) => field(t.body, name).join("; ");
    const files = read("Files", planFiles);
    const depends = read("Depends on", planDepends);
    const owner = line("Owner")
      .replace(/`/g, "")
      .replace(/\([^)]*\)\s*$/, "")
      .trim();
    const verify = field(t.body, "Verify")
      .map((x) => /`([^`]+)`/.exec(x)?.[1] ?? "")
      .filter(Boolean);
    const done = field(t.body, "Done when");
    const c = buildContract(r, {
      id: `T${t.n}`,
      title: t.title || `Task ${t.n}`,
      owner: owner ? (asWritten(owner) ? owner : `codeneym:${owner}`) : undefined,
      depends,
      files,
    });
    const body = [
      "## Objective",
      `${t.title}.${line("Produces") ? ` Produces: ${line("Produces")}` : ""}`,
      "",
      "## Background",
      `- Plan: \`${planRel}\`, Task ${t.n} (the plan is the source of truth; read its global sections and this task).`,
      line("Consumes") ? `- Consumes: ${line("Consumes")}` : "- Consumes: see the plan.",
      "",
      "## Acceptance criteria",
      ...(done.length ? done : ["The plan's steps for this task are done and its verification passes."]).map(
        (x, i) => `${i + 1}. ${x}`,
      ),
      "",
      "## Verification",
      ...(verify.length
        ? verify.map((x) => `- \`${x}\` → expected: passes`)
        : ["- Run the plan's project checks → expected: pass"]),
      "",
      "## Expected artifacts",
      "- code changes in files_owned only",
      `- result report: .codeneym/run/${work}/task-T${t.n}-result.md, relative to your working directory (in a worktree, inside it) (template: templates/task-result.md)`,
      "",
    ].join("\n");
    return { contract: c, body };
  });
  const { created, warnings } = addContracts(p, root, work, items);
  appendJournal(root, work, {
    actor: "main",
    event: "contracts imported",
    outcome: `${created.length} from ${planRel}`,
  });
  const skipped = items.length - created.length;
  const noFiles = items
    .filter((i) => created.includes(i.contract.id) && i.contract.files_owned.length === 0)
    .map((i) => i.contract.id);
  return ok(
    "task",
    [
      `Imported ${created.length} task contract(s) from ${planRel}${skipped ? ` (${skipped} already existed)` : ""}.`,
      noFiles.length
        ? `WARNING: no Files: line for ${noFiles.join(", ")}; set files_owned before dispatching them.`
        : "",
      ...warnings,
    ]
      .filter(Boolean)
      .join("\n"),
    { created, skipped, noFiles, warnings },
  );
}

export function taskValidate(p: Parsed, root: string, work: string, before: RunState): Result {
  // Stored too, so that the session digest shows the same graph.
  updateRun(root, work, (x) => {
    x.tasks = withContracts(root, x).tasks;
  });
  const r = withContracts(root, before);
  const ids = str(p, "id") ? [taskId(p)] : Object.keys(r.tasks).sort(compareIds);
  const problems: Record<string, string[]> = {};
  const warnings: string[] = [];
  const unknown = unknownNames(p, root);
  for (const id of ids) {
    const c = loadContract(root, work, id);
    const errs = contractProblems(id, c);
    for (const d of c.task.depends_on) if (!(d in r.tasks)) errs.push(`depends_on ${d}: no such task`);
    const names = unknown(c.task);
    if (r.gates) errs.push(...names);
    else if (names.length) warnings.push(`WARNING: ${id}: ${names.join("; ")}`);
    if (errs.length) problems[id] = errs;
  }
  const cycle = findCycle(r.tasks);
  if (cycle) {
    const id = cycle[0]!;
    problems[id] = [...(problems[id] ?? []), `dependency cycle: ${cycle.join(" → ")}`];
  }
  const bad = Object.keys(problems);
  if (bad.length)
    return ok(
      "task",
      [
        `CN_TASK_INVALID:${bad.map((id) => `\n  ${id}:${problems[id]!.map((e) => `\n    - ${e}`).join("")}`).join("")}`,
        ...warnings,
      ].join("\n"),
      { problems, warnings },
      9,
    );
  return ok("task", [`${ids.length} contract(s) valid.`, ...warnings].join("\n"), { problems: {}, warnings });
}
