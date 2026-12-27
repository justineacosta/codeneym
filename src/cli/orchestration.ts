// Orchestration CLI commands (Stage 3.1, ORCHESTRATION_TASK_CONTRACTS §7, PARALLEL_EXECUTION §3,
// AUTONOMY §2–§4): run · task · journal · verdict · check-bar.
// The CLI is the only deterministic surface: it refuses unsafe status changes, overlapping
// dispatches, dependency cycles and VERIFIED without ledger evidence.

import { existsSync, readFileSync, renameSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { scanDiff } from "../lib/bar-check.ts";
import { buildIndex, INDEX_TOKEN_BUDGET, indexTokens, renderIndex } from "../lib/capabilities.ts";
import { loadProjectConfig, requiredChecks, TRACKS } from "../lib/config.ts";
import { CnError } from "../lib/errors.ts";
import { writeFileAtomic } from "../lib/fsx.ts";
import { git, gitRoot, rangeDiff, resolveRef } from "../lib/git.ts";
import { appendJournal, readJournal } from "../lib/journal.ts";
import { currentLedger, evidence } from "../lib/ledger.ts";
import { coversDiff, ownedContent, patchId, taskPatchId } from "../lib/patch-id.ts";
import { relativeInside, samePlace, toPosix, workDir } from "../lib/paths.ts";
import { field, parseTasks, planDepends, planFiles } from "../lib/plan.ts";
import { redact } from "../lib/redact.ts";
import {
  type Autonomy,
  compareIds,
  findCycle,
  LEVELS,
  missingDependencies,
  newRun,
  type RunState,
  type RunTask,
  readRun,
  readyTasks,
  statusCounts,
  tickAutonomy,
  topoOrder,
  updateRun,
  VERDICT_KINDS,
  VERDICT_RESULTS,
  type Verdict,
  validateAutonomy,
  writeRun,
} from "../lib/run.ts";
import {
  ARENA_RE,
  contractChecks,
  contractGaps,
  defaultBody,
  ISOLATION,
  type Isolation,
  MAX_ATTEMPTS,
  normalisePath,
  ownershipOverlaps,
  parseResult,
  parseTask,
  renderTask,
  STATUSES,
  scopeViolations,
  TASK_ID_RE,
  type TaskContract,
  type TaskStatus,
  TRANSITIONS,
} from "../lib/task.ts";
import { actor, approval, sameActor } from "../lib/verdicts.ts";
import { classifyCommand } from "../lib/verify-classifier.ts";
import { listWork } from "../lib/workspace.ts";
import { bringFiles, changedSince, snapshot, worktreeBase } from "../lib/worktree.ts";
import { bool, int, type Parsed, req, str } from "./args.ts";
import { csv, ok, optionalDataDir, project, type Result, requireWork, sessionId, workId } from "./common.ts";

// ---- shared ---------------------------------------------------------------------------------

function requireRun(root: string, id: string): RunState {
  const r = readRun(root, id);
  if (!r) throw new CnError("CN_RUN_NOT_FOUND", id, 1);
  return r;
}

function taskId(p: Parsed): string {
  const id = req(p, "id");
  if (!TASK_ID_RE.test(id))
    throw new CnError("CN_ARG_INVALID", `--id must look like T3 or T3.1, got ${JSON.stringify(id)}`, 2);
  return id;
}

function contractPath(root: string, work: string, id: string): string {
  return join(workDir(root, work), `task-${id}.md`);
}

function resultPath(root: string, work: string, id: string): string {
  return join(workDir(root, work), `task-${id}-result.md`);
}

function rel(root: string, abs: string): string {
  return relativeInside(root, abs) ?? toPosix(abs);
}

function loadContract(root: string, work: string, id: string) {
  const path = contractPath(root, work, id);
  if (!existsSync(path)) throw new CnError("CN_TASK_NOT_FOUND", `${id} (no ${rel(root, path)})`, 1);
  return { path, ...parseTask(readFileSync(path, "utf8")) };
}

function runTaskFrom(t: TaskContract, prev?: RunTask): RunTask {
  return {
    status: prev?.status ?? t.status,
    owner: t.owner,
    depends_on: t.depends_on,
    files_owned: t.files_owned,
    isolation: t.isolation,
    ...(t.arena ? { arena: t.arena } : {}),
    attempt: prev?.attempt ?? t.attempt,
    dispatch: prev?.dispatch ?? null,
    verified: prev?.verified ?? null,
    scopeViolations: prev?.scopeViolations ?? [],
    updatedAt: new Date().toISOString(),
  };
}

/** Write the CLI-owned fields (status, attempt) back into the contract header. */
function syncContract(
  root: string,
  work: string,
  id: string,
  status: TaskStatus,
  attempt: number,
  more: Partial<TaskContract> = {},
): void {
  const c = loadContract(root, work, id);
  writeFileAtomic(c.path, renderTask({ ...c.task, status, attempt, ...more }, c.body));
}

const STILL_PLANNED: readonly TaskStatus[] = ["NOT_STARTED", "FAILED", "BLOCKED", "DEFERRED"];

/**
 * The run with what its contracts say now: contracts are edited by hand until they are dispatched, so a
 * graph from run.json alone would miss files and dependencies. From the dispatch on, the recorded values count.
 */
function withContracts(root: string, r: RunState): RunState {
  const tasks: RunState["tasks"] = {};
  for (const [id, t] of Object.entries(r.tasks)) {
    tasks[id] = t;
    const path = contractPath(root, r.work, id);
    if (!STILL_PLANNED.includes(t.status) || !existsSync(path)) continue;
    const c = parseTask(readFileSync(path, "utf8"));
    if (c.errors.length || c.task.id !== id) continue;
    const { owner, depends_on, files_owned, isolation, arena } = c.task;
    tasks[id] = { ...t, owner, depends_on, files_owned, isolation };
    if (arena) tasks[id].arena = arena;
    else delete tasks[id].arena;
  }
  return { ...r, tasks };
}

/** Problems that make a contract unfit to hand out, apart from its dependencies. */
function contractProblems(id: string, c: ReturnType<typeof loadContract>): string[] {
  const errs = [...c.errors];
  if (c.task.id !== id) errs.push(`header id ${c.task.id} does not match file name ${id}`);
  if (c.task.owner !== "main" && c.task.files_owned.length === 0 && /implementer/.test(c.task.owner))
    errs.push("files_owned is empty: an implementer needs files it may change");
  const gaps = contractGaps(c.body);
  if (gaps.length)
    errs.push(
      `placeholders not filled in: ${gaps.join(", ")} (template text; an optional section may be deleted)`,
    );
  return errs;
}

/** Is this a task that can't change files: no files of its own, and an agent without edit tools? */
function readOnlyTasks(p: Parsed): (t: Pick<RunTask, "owner" | "files_owned">) => boolean {
  const names = new Set(
    buildIndex(pluginRoot(p))
      .agents.filter((a) => a.tools && !/\b(?:Edit|Write|NotebookEdit)\b/.test(a.tools))
      .map((a) => `codeneym:${a.name}`),
  );
  return (t) => t.files_owned.length === 0 && names.has(t.owner);
}

function ledgerGen(p: Parsed, root: string): { gen: number | null; session: string | null } {
  const dir = optionalDataDir(p);
  if (!dir) return { gen: null, session: null };
  try {
    const sid = sessionId(p, root);
    const l = currentLedger(dir, sid);
    return { gen: l ? l.gen : null, session: sid };
  } catch {
    return { gen: null, session: null };
  }
}

/** Walk dependencies: is `to` reachable from `from`? */
function reaches(tasks: Record<string, Pick<RunTask, "depends_on">>, from: string, to: string): boolean {
  const seen = new Set<string>();
  const stack = [from];
  while (stack.length) {
    const cur = stack.pop()!;
    if (cur === to) return true;
    if (seen.has(cur)) continue;
    seen.add(cur);
    stack.push(...(tasks[cur]?.depends_on ?? []));
  }
  return false;
}

function taskLine(id: string, t: RunTask): string {
  const deps = t.depends_on.length ? ` ← ${t.depends_on.join(", ")}` : "";
  const att = t.attempt > 1 ? ` (attempt ${t.attempt})` : "";
  return `  ${id}  [${t.status}] ${t.owner}${att}${deps}`;
}

function runSummary(r: RunState, journalTail: string[]): string {
  const counts = statusCounts(r);
  const total = Object.keys(r.tasks).length;
  const ready = readyTasks(r);
  const last = r.checkpoints[r.checkpoints.length - 1];
  const lines = [
    `Run ${r.work}: level L${r.level} · playbook ${r.chain.map((c) => c.playbook).join(" → ")}`,
    `Goal: ${r.goal}`,
    total
      ? `Tasks: ${total} (${Object.entries(counts)
          .map(([s, n]) => `${n} ${s}`)
          .join(", ")})`
      : "Tasks: none yet",
    ...Object.keys(r.tasks)
      .sort(compareIds)
      .map((id) => taskLine(id, r.tasks[id]!)),
    `Ready to dispatch: ${ready.length ? ready.join(", ") : "none"}`,
    `Parallel work: ${r.throughput ? (r.throughput.allowed ? "allowed by throughput checkpoint" : "not allowed (checkpoint failed)") : "serial (no throughput checkpoint)"}`,
  ];
  if (last)
    lines.push(
      `Last checkpoint: ${last.at.slice(0, 16)} · ${last.note}${last.next ? ` · next: ${last.next}` : ""}`,
    );
  if (r.autonomy)
    lines.push(
      `Autonomy: ${r.autonomy.armed ? "ARMED" : "not armed"} · iterations ${r.autonomy.iterations}/${r.autonomy.contract.limits.max_iterations}${r.autonomy.stopped ? ` · stopped: ${r.autonomy.stopped}` : ""}`,
    );
  if (journalTail.length) lines.push("Recent journal:", ...journalTail.map((l) => `  ${l}`));
  return lines.join("\n");
}

/** The most recently updated active work item that has a run, if any. */
export function activeRun(root: string): RunState | undefined {
  for (const w of listWork(root)) {
    if (w.status !== "active") continue;
    const r = readRun(root, w.id);
    if (r) return r;
  }
  return undefined;
}

// ---- run ------------------------------------------------------------------------------------

export function run(p: Parsed): Result {
  const sub = p.positionals[1];
  const root = project(p);
  if (sub === "autonomy") return autonomy(p, root);
  if (sub === "show" || sub === undefined) {
    const r = str(p, "work") ? requireRun(root, workId(p)) : activeRun(root);
    if (!r) return ok("run", "No active orchestration run.", { run: null }, 1);
    const tail = readJournal(root, r.work, 5);
    const now = withContracts(root, r);
    return ok("run", runSummary(now, tail), { run: now, ready: readyTasks(now), journal: tail });
  }
  const id = workId(p);
  const w = requireWork(root, id);
  if (sub === "init") {
    const level = Number(req(p, "level"));
    if (!LEVELS.includes(level as (typeof LEVELS)[number]))
      throw new CnError("CN_ARG_INVALID", "--level must be 0, 1, 2, 3 or 4", 2);
    const playbook = req(p, "playbook");
    if (!/^[a-z][a-z0-9-]{0,40}$/.test(playbook))
      throw new CnError("CN_ARG_INVALID", "--playbook must be a playbook name or custom", 2);
    knownPlaybook(p, playbook);
    const existing = readRun(root, id);
    if (existing) {
      if (existing.level !== level) {
        updateRun(root, id, (r) => {
          r.level = level;
        });
        appendJournal(root, id, {
          actor: "main",
          event: "level changed",
          outcome: `L${existing.level} → L${level}`,
        });
      }
      const r = requireRun(root, id);
      const other =
        r.playbook === playbook
          ? ""
          : ` To go on with ${playbook}, use \`run handoff --playbook ${playbook}\`.`;
      return ok("run", `Existing run for ${id} (L${r.level}, playbook ${r.playbook}).${other}`, {
        run: r,
        created: false,
      });
    }
    const r = newRun(id, level, playbook, (str(p, "goal") ?? w.title).slice(0, 300));
    writeRun(root, r);
    appendJournal(root, id, {
      actor: "main",
      event: "run started",
      outcome: `L${level} · playbook ${playbook}`,
    });
    return ok("run", `Started run for ${id}: L${level}, playbook ${playbook}.`, { run: r, created: true });
  }
  requireRun(root, id);
  if (sub === "checkpoint") {
    const note = req(p, "note")
      .replace(/[\r\n]+/g, " ")
      .slice(0, 300);
    const next =
      str(p, "next")
        ?.replace(/[\r\n]+/g, " ")
        .slice(0, 200) ?? null;
    const cp = updateRun(root, id, (r) => {
      const c = {
        at: new Date().toISOString(),
        note,
        next,
        statuses: Object.fromEntries(Object.entries(r.tasks).map(([k, t]) => [k, t.status])),
      };
      r.checkpoints.push(c);
      return c;
    });
    appendJournal(root, id, {
      actor: "main",
      event: "checkpoint",
      outcome: next ? `${note} · next: ${next}` : note,
    });
    return ok("run", `Checkpoint recorded for ${id}.`, { checkpoint: cp });
  }
  if (sub === "throughput") {
    const blocking = req(p, "blocking").slice(0, 200);
    const streams = int(p, "streams") ?? 1;
    const shared = req(p, "shared").slice(0, 200);
    const worthRaw = req(p, "worth").toLowerCase();
    if (!["yes", "no"].includes(worthRaw))
      throw new CnError("CN_ARG_INVALID", "--worth must be yes or no", 2);
    const worth = worthRaw === "yes";
    const sharedOk = /^(none|resolved\b)/i.test(shared);
    const allowed = streams >= 2 && worth && sharedOk;
    const t = updateRun(root, id, (r) => {
      r.throughput = { blocking, streams, shared, worth, allowed, at: new Date().toISOString() };
      return r.throughput;
    });
    const why = allowed
      ? "parallel dispatch allowed for tasks with disjoint files_owned and isolation: worktree"
      : `stays serial (${streams < 2 ? "fewer than 2 independent streams" : !worth ? "split not worth the integration cost" : 'shared state is not "none" or "resolved: ..."'})`;
    appendJournal(root, id, {
      actor: "main",
      event: "throughput checkpoint",
      outcome: allowed ? "parallel allowed" : "serial",
    });
    return ok("run", `Throughput checkpoint: ${why}.`, { throughput: t });
  }
  if (sub === "decline") {
    const action = req(p, "action")
      .replace(/[\r\n]+/g, " ")
      .trim()
      .slice(0, 120);
    const list = updateRun(root, id, (x) => {
      x.declined ??= [];
      if (!x.declined.includes(action)) x.declined.push(action);
      return x.declined;
    });
    appendJournal(root, id, { actor: "user", event: "declined", outcome: action });
    return ok(
      "run",
      `Recorded: the user declined "${action}". Later contracts list it under approval_required.`,
      {
        declined: list,
      },
    );
  }
  if (sub === "handoff") {
    const playbook = req(p, "playbook");
    if (!/^[a-z][a-z0-9-]{0,40}$/.test(playbook))
      throw new CnError("CN_ARG_INVALID", "--playbook must be a name", 2);
    const reason = str(p, "reason")?.slice(0, 200) ?? null;
    const known = knownPlaybook(p, playbook);
    const r = requireRun(root, id);
    if (r.chain.some((c) => c.playbook === playbook) && !reason)
      throw new CnError(
        "CN_RUN_CHAIN_REPEAT",
        `${playbook} (chain: ${r.chain.map((c) => c.playbook).join(" → ")})`,
        8,
      );
    // Multi-phase and autonomous runs, and custom ones, go through other playbooks in any order.
    const free = r.chain.some((c) => (known.find((k) => k.name === c.playbook)?.minLevel ?? 4) >= 4);
    const next = known.find((k) => k.name === r.playbook)?.next ?? [];
    if (!free && !reason && !next.includes(playbook))
      throw new CnError(
        "CN_RUN_HANDOFF",
        `${r.playbook} → ${playbook} (next: ${next.join(", ") || "none"})`,
        8,
      );
    updateRun(root, id, (x) => {
      x.chain.push({ playbook, reason, at: new Date().toISOString() });
      x.playbook = playbook;
    });
    appendJournal(root, id, {
      actor: "main",
      event: "playbook handoff",
      outcome: `${r.playbook} → ${playbook}${reason ? ` (${reason})` : ""}`,
    });
    return ok("run", `Handed off ${id} to playbook ${playbook}.`, { playbook });
  }
  throw new CnError(
    "CN_ARG_UNKNOWN_COMMAND",
    `run ${sub} (use init | show | checkpoint | throughput | handoff | decline | autonomy)`,
    2,
  );
}

/** The shipped playbooks; refuses a name that is neither one of them nor `custom`. */
function knownPlaybook(p: Parsed, name: string) {
  const { playbooks } = buildIndex(pluginRoot(p));
  if (playbooks.length && name !== "custom" && !playbooks.some((x) => x.name === name))
    throw new CnError(
      "CN_ARG_INVALID",
      `no playbook "${name}"; use one of ${playbooks.map((x) => x.name).join(", ")}, or custom`,
      2,
    );
  return playbooks;
}

/**
 * Is an autopilot's goal reached? The CLI looks where it can: at the tasks, or at the record of the command.
 * Returns a note when only Claude's word is left; throws when the goal isn't shown to be reached.
 */
function goalNote(p: Parsed, root: string, r: RunState): string {
  const unproven = (why: string) => new CnError("CN_AUTONOMY_UNPROVEN", why, 8);
  const { predicate } = r.autonomy!.contract;
  if (predicate.type === "tasks-verified") {
    const open = Object.entries(r.tasks)
      .filter(([, t]) => t.status !== "VERIFIED")
      .map(([id, t]) => `${id} ${t.status}`);
    if (open.length) throw unproven(`not VERIFIED: ${open.join(", ")}`);
    if (!Object.keys(r.tasks).length) throw unproven("the run has no tasks");
    return "";
  }
  const note = " The goal is self-reported: codeneym has no record of its command.";
  const { runner, isVerification } = classifyCommand(
    predicate.run ?? "",
    loadProjectConfig(root).config.verify.commands,
  );
  if (!isVerification || !runner) return note;
  const dir = optionalDataDir(p);
  if (!dir) throw unproven(`pass --data-dir and --session, so that the record of "${runner}" can be checked`);
  const l = currentLedger(dir, sessionId(p, root));
  if (!l) return note;
  const last = l.records.findLast(
    (x) => x.kind === "verify" && x.gen === l.gen && (x.runners ?? [x.runner]).includes(runner),
  );
  if (last?.kind !== "verify" || last.outcome !== "pass")
    throw unproven(`"${runner}" ${last ? "failed" : "hasn't run"} on the current code`);
  return "";
}

function autonomy(p: Parsed, root: string): Result {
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
    updateRun(root, id, (x) => {
      x.autonomy!.armed = true;
      x.autonomy!.armedAt = new Date().toISOString();
      x.autonomy!.stopped = null;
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
    const out = updateRun(root, id, (x) => {
      const stop = tickAutonomy(x.autonomy!, outcome as "pass" | "fail" | "done");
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
      { stop: out.stop, autonomy: out.state },
    );
  }
  if (sub === "show" || sub === undefined)
    return ok("autonomy", JSON.stringify(r.autonomy, null, 2), { autonomy: r.autonomy });
  throw new CnError(
    "CN_ARG_UNKNOWN_COMMAND",
    `run autonomy ${sub} (use validate | set | arm | disarm | tick | show)`,
    2,
  );
}

function readAutonomyFile(root: string, file: string): unknown {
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

// ---- task -----------------------------------------------------------------------------------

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
      return taskGraph(work, withContracts(root, r));
    case "conflicts":
      return taskConflicts(work, withContracts(root, r));
    default:
      throw new CnError(
        "CN_ARG_UNKNOWN_COMMAND",
        `task ${sub ?? ""} (use new | import | validate | dispatch | collect | scope | integrate | set-status | graph | conflicts)`,
        2,
      );
  }
}

function buildContract(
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

/** Add contracts to the run; refuses unknown dependencies and cycles before writing anything. */
function addContracts(
  root: string,
  work: string,
  items: Array<{ contract: TaskContract; body: string }>,
): string[] {
  const created: string[] = [];
  updateRun(root, work, (r) => {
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
    for (const it of fresh) {
      for (const a of r.declined ?? [])
        if (!it.contract.approval_required.includes(a)) it.contract.approval_required.push(a);
      const text = renderTask(it.contract, it.body);
      const parsed = parseTask(text);
      if (parsed.errors.length)
        throw new CnError("CN_TASK_INVALID", `${it.contract.id}: ${parsed.errors.join("; ")}`, 9);
      writeFileAtomic(contractPath(root, work, it.contract.id), text);
      created.push(it.contract.id);
    }
    r.tasks = next;
  });
  return created;
}

function taskNew(p: Parsed, root: string, work: string, r: RunState): Result {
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
  const created = addContracts(root, work, [{ contract: c, body }]);
  const path = rel(root, contractPath(root, work, id));
  if (!created.length)
    return ok("task", `Task ${id} already exists (${path}); not overwritten.`, { id, path, created: false });
  appendJournal(root, work, { actor: "main", task: id, event: "contract written", outcome: c.title });
  return ok("task", `Wrote ${path}. Fill in the placeholders, then run \`task validate --id ${id}\`.`, {
    id,
    path,
    created: true,
  });
}

function taskImport(p: Parsed, root: string, work: string, r: RunState): Result {
  const planArg = req(p, "plan");
  const abs = resolve(root, planArg);
  if (relativeInside(root, abs) === null) throw new CnError("CN_PATH_OUTSIDE", planArg, 2);
  if (!existsSync(abs)) throw new CnError("CN_PLAN_NOT_FOUND", planArg, 2);
  const md = readFileSync(abs, "utf8");
  const tasks = parseTasks(md);
  if (!tasks.length) throw new CnError("CN_PLAN_MALFORMED", "expected headings like `### Task 1: ...`", 2);
  const planRel = rel(root, abs);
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
    const owner = line("Owner").replace(/`/g, "").trim();
    const verify = field(t.body, "Verify")
      .map((x) => /`([^`]+)`/.exec(x)?.[1] ?? "")
      .filter(Boolean);
    const done = field(t.body, "Done when");
    const c = buildContract(r, {
      id: `T${t.n}`,
      title: t.title || `Task ${t.n}`,
      owner: owner ? (owner.includes(":") || owner === "main" ? owner : `codeneym:${owner}`) : undefined,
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
  const created = addContracts(root, work, items);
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
    ]
      .filter(Boolean)
      .join("\n"),
    { created, skipped, noFiles },
  );
}

function taskValidate(p: Parsed, root: string, work: string, before: RunState): Result {
  // Stored too, so that the session digest shows the same graph.
  updateRun(root, work, (x) => {
    x.tasks = withContracts(root, x).tasks;
  });
  const r = withContracts(root, before);
  const ids = str(p, "id") ? [taskId(p)] : Object.keys(r.tasks).sort(compareIds);
  const problems: Record<string, string[]> = {};
  for (const id of ids) {
    const c = loadContract(root, work, id);
    const errs = contractProblems(id, c);
    for (const d of c.task.depends_on) if (!(d in r.tasks)) errs.push(`depends_on ${d}: no such task`);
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
      `CN_TASK_INVALID:${bad.map((id) => `\n  ${id}:${problems[id]!.map((e) => `\n    - ${e}`).join("")}`).join("")}`,
      { problems },
      9,
    );
  return ok("task", `${ids.length} contract(s) valid.`, { problems: {} });
}

function taskDispatch(p: Parsed, root: string, work: string): Result {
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
function registeredWorktree(root: string, dir: string): string {
  const want = resolve(root, dir);
  const listed = git(root, ["worktree", "list", "--porcelain"])
    .split(/\r?\n/)
    .filter((l) => l.startsWith("worktree "))
    .map((l) => l.slice("worktree ".length));
  const hit = listed.find((x) => samePlace(x, want) && !samePlace(x, root));
  if (!hit) throw new CnError("CN_ARG_INVALID", `--from ${dir} is not a worktree of this repository`, 2);
  return want;
}

/**
 * Did the lead change a task's files after its worker handed them in? Then the lead is an author too,
 * and its approval isn't independent (F-15). Compares content, so merging or copying the worker's
 * files unchanged is fine.
 */
function editedByLead(root: string, t: RunTask, by: string): boolean {
  if (actor(by) !== "main" || !t.collected) return false;
  return ownedContent(root, t.files_owned) !== t.collected;
}

function taskCollect(p: Parsed, root: string, work: string, r: RunState): Result {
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
function taskScope(p: Parsed, root: string, work: string, r: RunState): Result {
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
function taskIntegrate(p: Parsed, root: string, work: string, r: RunState): Result {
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

function requireScopeDecided(id: string, t: RunTask): void {
  if (t.scopeViolations.length)
    throw new CnError(
      "CN_TASK_SCOPE",
      `${t.scopeViolations.join(", ")}. Decide first: \`task scope --id ${id} --decision accept|drop --reason "<why>"\``,
      8,
    );
}

function taskSetStatus(p: Parsed, root: string, work: string, r: RunState): Result {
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
    // Any passing check isn't enough: the ones the contract names have to pass too. The contract is read
    // now, so that a wrong command in it can be corrected.
    const own = contractChecks(loadContract(root, work, id).body).map((cmd) => ({
      cmd,
      cls: classifyCommand(cmd, config.verify.commands),
    }));
    unconfirmed = own.filter((x) => !x.cls.isVerification).map((x) => x.cmd);
    const named = own.flatMap((x) => (x.cls.isVerification ? (x.cls.runners ?? []) : []));
    const ev = evidence(l, [...new Set([...requiredChecks(config), ...named])]);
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
  return ok("task", `${id}: ${t.status} → ${to}.${more}${open}`, {
    id,
    from: t.status,
    to,
    verified,
    unconfirmed,
    ready: next,
  });
}

function taskGraph(work: string, r: RunState): Result {
  const cycle = findCycle(r.tasks);
  if (cycle) throw new CnError("CN_TASK_CYCLE", cycle.join(" → "), 8);
  const missing = missingDependencies(r.tasks);
  const order = topoOrder(r.tasks);
  const ready = readyTasks(r);
  const lines = [
    `Task graph for ${work} (dependencies first):`,
    ...order.map((id) => taskLine(id, r.tasks[id]!)),
    `Ready: ${ready.length ? ready.join(", ") : "none"}`,
  ];
  if (missing.length)
    lines.push(`Missing dependencies: ${missing.map(([a, b]) => `${a} → ${b}`).join(", ")}`);
  return ok("task", lines.join("\n"), { order, ready, missing, cycle: null });
}

function taskConflicts(work: string, r: RunState): Result {
  const ids = Object.keys(r.tasks).sort(compareIds);
  const conflicts: Array<{ a: string; b: string; overlaps: Array<[string, string]>; concurrent: boolean }> =
    [];
  for (let i = 0; i < ids.length; i++)
    for (let j = i + 1; j < ids.length; j++) {
      const a = ids[i]!;
      const b = ids[j]!;
      const o = ownershipOverlaps(r.tasks[a]!.files_owned, r.tasks[b]!.files_owned);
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

// ---- journal --------------------------------------------------------------------------------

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

// ---- verdict --------------------------------------------------------------------------------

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
    const note = own
      ? ` It doesn't count for ${taskArg}: its files changed after the worker's result was collected. Get a review from someone else.`
      : "";
    return ok("verdict", `Recorded ${kind} verdict ${result} for patch ${pid.slice(0, 12)}.${note}`, {
      verdict: v,
    });
  }
  if (sub === "check") {
    const kind = str(p, "kind");
    const about = (taskArg ? [r.tasks[taskArg]!] : Object.values(r.tasks)).filter(
      (t) => t.status !== "DEFERRED" && (t.files_owned.length > 0 || actor(t.owner) === "main"),
    );
    const authors = ["implementer", ...about.map((t) => t.owner)];
    // One task's review says nothing about the rest, unless the task is all there is.
    const whole = (v: Verdict) =>
      v.task === null || coversDiff(root, base, head, r.tasks[v.task]?.files_owned ?? []);
    const matching = r.verdicts.filter(
      (v) =>
        v.patchId === pid &&
        (taskArg ? v.task === taskArg : whole(v)) &&
        !authors.some((a) => sameActor(a, v.by)),
    );
    const found = kind
      ? approval(
          matching.filter((v) => v.kind === kind),
          [kind as Verdict["kind"]],
        )
      : approval(matching, ["review"]);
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

// ---- check-bar ------------------------------------------------------------------------------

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

// ---- capabilities ---------------------------------------------------------------------------

/** Plugin root: --plugin-root, else two levels above the running dist/cli.mjs. */
export function pluginRoot(p: Parsed): string {
  const given = str(p, "plugin-root");
  if (given && !given.includes("${")) return resolve(given);
  const script = process.argv[1] ?? "";
  return resolve(dirname(script), "..");
}

const ROUTE_USAGE =
  'decide the route first: capabilities --level <0-4> --playbook <name> --reason "<two or three reasons>" [--track quick|standard|full] (L0 and L1 need no playbook)';

/**
 * The route line for `capabilities`. Reminders in prose to announce the route were skipped in most
 * runs (F-07 in docs/archive/evals), so the index is only given to a caller that has decided on one.
 */
function routeLine(p: Parsed, playbooks: { name: string; minLevel: number; defaultTrack: string }[]): string {
  const missing = (what: string) => new CnError("CN_ROUTE_MISSING", `${what}; ${ROUTE_USAGE}`, 2);
  const raw = str(p, "level");
  if (raw === undefined) throw missing("no --level");
  const level = Number(raw.replace(/^L/i, ""));
  if (!LEVELS.includes(level as (typeof LEVELS)[number])) throw missing(`--level ${raw} is not 0-4`);
  const reason = redact((str(p, "reason") ?? "").replace(/\s+/g, " ").trim());
  if (reason.length < 10) throw missing("--reason needs a few words");
  const name = str(p, "playbook");
  if (level < 2) return `ROUTE: L${level} (${reason})`;
  if (!name) throw missing(`L${level} needs --playbook`);
  const known = playbooks.find((x) => x.name === name);
  if (!known && name !== "custom")
    throw missing(`no playbook "${name}"; use one of ${playbooks.map((x) => x.name).join(", ")}, or custom`);
  if (known && known.minLevel > level)
    throw missing(`playbook ${name} starts at L${known.minLevel}, not L${level}`);
  const track = str(p, "track") ?? known?.defaultTrack ?? "standard";
  if (!TRACKS.includes(track as (typeof TRACKS)[number])) throw missing(`--track ${track} is unknown`);
  return `ROUTE: L${level} · playbook ${name} · track ${track} (${reason})`;
}

export function capabilities(p: Parsed): Result {
  const root = pluginRoot(p);
  if (!existsSync(join(root, "skills")))
    throw new CnError("CN_ARG_INVALID", `no skills/ under ${toPosix(root)}; pass --plugin-root`, 2);
  const ix = buildIndex(root);
  // --unrouted is for maintainers and checks; the skill never mentions it.
  const route = bool(p, "unrouted") ? null : routeLine(p, ix.playbooks);
  const tokens = indexTokens(ix);
  const text = `${route ? `${route}\nTell the user this line before you change any file.\n\n` : ""}${renderIndex(ix)}`;
  const notes = [
    ix.problems.length
      ? `\nPROBLEMS (${ix.problems.length}):\n${ix.problems.map((x) => `  - ${x}`).join("\n")}`
      : "",
    tokens > INDEX_TOKEN_BUDGET ? `\nOVER BUDGET: ~${tokens} tokens > ${INDEX_TOKEN_BUDGET}` : "",
  ].join("");
  return ok("capabilities", `${text}${notes}`, { route, index: ix, tokens, budget: INDEX_TOKEN_BUDGET });
}
