import type { Track } from "../../lib/config.ts";
import { CnError } from "../../lib/errors.ts";
import { appendJournal, readJournal } from "../../lib/journal.ts";
import { autonomyName, compareIds, type RunState, readRun, statusCounts, updateRun } from "../../lib/run.ts";
import { listWork, loadWork } from "../../lib/workspace.ts";
import { int, type Parsed, req, str } from "../args.ts";
import { brokenNotes, ok, project, type Result, requireWork, workId } from "../common.ts";
import { runApprove } from "./approve.ts";
import { autonomy } from "./autonomy.ts";
import { closedLines, phaseEnd, runCheck } from "./check.ts";
import { runInit } from "./init.ts";
import { knownPlaybook, requireRun, withContracts } from "./shared.ts";
import { type Standing, standing, taskLine, waitingLines } from "./standing.ts";

export function runSummary(r: RunState, track: Track, journalTail: string[], now: Standing): string {
  const counts = statusCounts(r);
  const total = Object.keys(r.tasks).length;
  const { ready } = now;
  const last = r.checkpoints[r.checkpoints.length - 1];
  const lines = [
    `Run ${r.work}: level L${r.level} · playbook ${r.chain.map((c) => c.playbook).join(" → ")}`,
    `Goal: ${r.goal}`,
    ...routeLines(r, track),
    ...(r.closed ? closedLines(r.closed) : []),
    total
      ? `Tasks: ${total} (${Object.entries(counts)
          .map(([s, n]) => `${n} ${s}`)
          .join(", ")})`
      : "Tasks: none yet",
    ...Object.keys(r.tasks)
      .sort(compareIds)
      .map((id) => taskLine(id, r.tasks[id]!, now.freshness[id])),
    `Ready to dispatch: ${ready.length ? ready.join(", ") : "none"}`,
    ...waitingLines(now),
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

const MAX_SHOWN = 1000;

function routeLines(r: RunState, track: Track): string[] {
  const higher = [
    r.peak && r.peak.level > r.level ? `L${r.peak.level}` : "",
    r.peak && r.peak.track !== track ? r.peak.track : "",
  ].filter(Boolean);
  const { request } = r;
  return [
    [
      `Route: track ${track}${higher.length ? ` (highest: ${higher.join(", ")})` : ""}`,
      r.type ? `type ${r.type}` : "",
      `autonomy ${autonomyName(r)}`,
      r.risks?.length ? `risks ${r.risks.join(", ")}` : "",
    ]
      .filter(Boolean)
      .join(" · "),
    r.reason ? `Reason: ${r.reason}` : "",
    r.base
      ? `Base: ${r.base} (what the run started from; give this to \`--base\` to review the change since then)`
      : "",
    request
      ? `Request${request.cut ? " (cut at 8,000 characters)" : ""}: ${request.text.slice(0, MAX_SHOWN)}${request.text.length > MAX_SHOWN ? `… (${request.text.length} characters, all of it with --json)` : ""}`
      : "",
  ].filter(Boolean);
}

/** The most recently updated active work item that has a run, if any. One that can't be read is left out. */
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
    const notes = str(p, "work") ? [] : brokenNotes(root);
    if (!r) return ok("run", ["No active orchestration run.", ...notes].join("\n"), { run: null }, 1);
    const tail = readJournal(root, r.work, 5);
    const now = withContracts(root, r);
    const track = loadWork(root, r.work)?.track ?? "standard";
    const state = standing(p, root, now);
    return ok("run", [runSummary(now, track, tail, state), ...notes].join("\n"), {
      run: now,
      track,
      autonomy: autonomyName(now),
      ...state,
      journal: tail,
    });
  }
  const id = workId(p);
  const w = requireWork(root, id);
  if (sub === "init") return runInit(p, root, w);
  requireRun(root, id);
  if (sub === "approve") return runApprove(p, root, id);
  if (sub === "check") return runCheck(p, root, id);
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
    const phase = phaseEnd(p, root, r);
    updateRun(root, id, (x) => {
      x.chain.push({ playbook, reason, at: new Date().toISOString() });
      x.playbook = playbook;
      if (!phase.base) return;
      x.base = phase.base;
      // It was reached and everything passed, so it holds for the empty change of the new phase too.
      if (x.autonomy?.reached) x.autonomy.reached.files = phase.digest;
    });
    appendJournal(root, id, {
      actor: "main",
      event: "playbook handoff",
      outcome: `${r.playbook} → ${playbook}${reason ? ` (${reason})` : ""}`,
    });
    return ok("run", `Handed off ${id} to playbook ${playbook}.\n${phase.note}`, {
      playbook,
      base: phase.base ?? r.base ?? null,
    });
  }
  throw new CnError(
    "CN_ARG_UNKNOWN_COMMAND",
    `run ${sub} (use init | show | approve | check | checkpoint | throughput | handoff | decline | autonomy)`,
    2,
  );
}
