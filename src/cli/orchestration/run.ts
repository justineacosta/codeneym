import { buildIndex } from "../../lib/capabilities.ts";
import { CnError } from "../../lib/errors.ts";
import { appendJournal, readJournal } from "../../lib/journal.ts";
import {
  compareIds,
  LEVELS,
  newRun,
  type RunState,
  type RunTask,
  readRun,
  readyTasks,
  statusCounts,
  updateRun,
  writeRun,
} from "../../lib/run.ts";
import { listWork } from "../../lib/workspace.ts";
import { int, type Parsed, req, str } from "../args.ts";
import { ok, pluginRoot, project, type Result, requireWork, workId } from "../common.ts";
import { autonomy } from "./autonomy.ts";
import { requireRun, withContracts } from "./shared.ts";

export function taskLine(id: string, t: RunTask): string {
  const deps = t.depends_on.length ? ` ← ${t.depends_on.join(", ")}` : "";
  const att = t.attempt > 1 ? ` (attempt ${t.attempt})` : "";
  return `  ${id}  [${t.status}] ${t.owner}${att}${deps}`;
}

export function runSummary(r: RunState, journalTail: string[]): string {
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
export function knownPlaybook(p: Parsed, name: string) {
  const { playbooks } = buildIndex(pluginRoot(p));
  if (playbooks.length && name !== "custom" && !playbooks.some((x) => x.name === name))
    throw new CnError(
      "CN_ARG_INVALID",
      `no playbook "${name}"; use one of ${playbooks.map((x) => x.name).join(", ")}, or custom`,
      2,
    );
  return playbooks;
}
