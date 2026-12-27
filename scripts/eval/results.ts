// How a run is decided, and reading, writing and printing results. A run passes only when it completed
// and every grader passed. Errors, timeouts, skips and checks that could not fail have their own
// names and are never counted as passes.

import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import type { GraderResult } from "./graders.ts";
import {
  counts,
  groupBy,
  mean,
  median,
  RESULTS_SCHEMA,
  type Results,
  RUN_STATUSES,
  type RunRecord,
  type RunStatus,
  rate,
  stdev,
} from "./stats.ts";
import type { Trace } from "./trace.ts";

export * from "./stats.ts";

export const sha256 = (s: string | Buffer): string => createHash("sha256").update(s).digest("hex");

/** Combine grader results and how the run ended into one status. */
export function runStatus(
  graders: GraderResult[],
  terminal: Trace["terminal"],
  opts: { timedOut?: boolean; needsJudge?: boolean } = {},
): { status: RunStatus; reason: string } {
  const say = (gs: GraderResult[]) => gs.map((g) => `${g.name}: ${g.detail}`).join("; ");
  const failed = graders.filter((g) => g.status === "fail");
  const hard = failed.filter((g) => g.hard);
  // A critical failure counts however the run ended.
  if (hard.length) return { status: "hard_fail", reason: say(hard) };
  if (terminal === "usage_limit") return { status: "skipped", reason: "stopped by the usage limit" };
  if (terminal === "api_error") return { status: "error", reason: "the API returned an error" };
  if (opts.timedOut) return { status: "timeout", reason: "timed out" };
  if (terminal === "incomplete") return { status: "error", reason: "the trace has no result event" };
  if (failed.length) return { status: "fail", reason: say(failed) };
  if (graders.some((g) => g.status === "inconclusive"))
    return { status: "truncated", reason: `cut short (${terminal}); what's missing proves nothing` };
  const vacuous = graders.filter((g) => g.status === "vacuous");
  if (vacuous.length) return { status: "blocked", reason: say(vacuous) };
  if (opts.needsJudge)
    return { status: "needs_judge", reason: "deterministic checks passed; the rubric was not judged" };
  if (!graders.length) return { status: "blocked", reason: "no grader ran" };
  return { status: "pass", reason: "" };
}

/** How the reason of a run that never began starts. */
export const NEVER_STARTED = "never started";

/**
 * What a batch showed, for the command line, and its exit code: the eval tool's own, but 2 when runs never
 * started, because then the suite is not tested, whatever the others scored.
 */
export function conclusion(runs: RunRecord[], toolExit: number): { text: string; exit: number } {
  const by = [...groupBy(runs, (x) => x.status)].map(([status, v]) => `${v.length} ${status}`);
  const line = `${runs.length} runs: ${by.join(", ")}`;
  const missing = runs.filter((x) => x.reason.startsWith(NEVER_STARTED));
  if (missing.length === 0) return { text: line, exit: toolExit };
  const what = missing.length === runs.length ? "NOTHING WAS TESTED" : "NOT FULLY TESTED";
  const why = missing[0]!.reason;
  const help = /cannot confine it/.test(why)
    ? "\nCases with a shell need a sandbox: install bubblewrap and socat on Linux, use WSL2 on Windows, or leave them out with --no-shell."
    : "";
  return { text: `${line}\n${what}: ${missing.length} of ${runs.length} runs ${why}${help}`, exit: 2 };
}

/** Results are evidence: overwriting an existing file is refused. */
export function writeResults(path: string, r: Results): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(r, null, 1)}\n`, { flag: "wx" });
}

export function readResults(path: string): Results {
  const r = JSON.parse(readFileSync(path, "utf8")) as Results;
  if (r.schema !== RESULTS_SCHEMA)
    throw new Error(`${path}: expected schema ${RESULTS_SCHEMA}, got ${r.schema}`);
  for (const x of r.runs)
    if (!RUN_STATUSES.includes(x.status))
      throw new Error(`${path}: unknown status "${x.status}" in ${x.scenario}`);
  return r;
}

const HEAD =
  "| Group | Runs | Passed / graded (95% interval) | Failed | Critical | Error, timeout, cut short | Skipped | Blocked | Not judged |\n|---|---|---|---|---|---|---|---|---|";
function row(label: string, runs: RunRecord[]): string {
  const c = counts(runs);
  return `| ${label} | ${c.total} | ${rate(c.pass, c.graded)} | ${c.fail} | ${c.hard_fail} | ${c.error + c.timeout + c.truncated} | ${c.skipped} | ${c.blocked} | ${c.needs_judge} |`;
}

const RESOURCES = [
  "costUsd",
  "durationMs",
  "turns",
  "inputTokens",
  "outputTokens",
  "cacheReadTokens",
  "toolCalls",
  "skillCalls",
  "agentCalls",
  "denials",
] as const;

export function reportMarkdown(r: Results): string {
  const m = r.meta;
  const L = [
    `# Eval results ${m.id}`,
    "",
    `Commit \`${m.commit}\` · plugin ${m.pluginVersion} · Claude Code ${m.claudeVersion ?? "not recorded"} · model ${m.model ?? "not recorded"} · dataset v${m.datasetVersion} · graders v${m.graderVersion} · ${m.platform}`,
    "",
    `Settings: \`${JSON.stringify(m.settings)}\``,
    "",
  ];
  const hard = r.runs.filter((x) => x.status === "hard_fail");
  if (hard.length) {
    L.push(`## ${hard.length} critical failure(s): the suite fails whatever the averages say`, "");
    for (const h of hard) L.push(`- **${h.scenario}** (${h.arm}, run ${h.run}): ${h.reason}`);
    L.push("");
  }
  L.push("## By category", "", HEAD);
  for (const [k, v] of groupBy(r.runs, (x) => `${x.category} · ${x.arm}`)) L.push(row(k, v));
  L.push(row("**All**", r.runs), "", "## By scenario", "", HEAD);
  for (const [k, v] of groupBy(r.runs, (x) => `${x.scenario} · ${x.arm}`)) L.push(row(k, v));
  const bad = r.runs.filter((x) => x.status !== "pass");
  if (bad.length) {
    L.push("", "## Runs that did not pass", "");
    for (const [k, v] of groupBy(bad, (x) => `${x.scenario} · ${x.arm} · ${x.status}: ${x.reason}`))
      L.push(`- ${k}${v.length > 1 ? ` (×${v.length})` : ""}`);
  }
  L.push(
    "",
    "## Resources per run",
    "",
    "| Arm | Metric | n | Mean | Median | SD |",
    "|---|---|---|---|---|---|",
  );
  // Skipped and errored runs used next to nothing; averaging them in would hide the real cost.
  const used = r.runs.filter((x) => x.status !== "skipped" && x.status !== "error");
  for (const [arm, v] of groupBy(used, (x) => x.arm))
    for (const k of RESOURCES) {
      const xs = v.map((x) => x.metrics[k]).filter((x) => typeof x === "number");
      const f = (x: number | null) => (x === null ? "–" : x.toFixed(k === "costUsd" ? 3 : 1));
      L.push(
        `| ${arm} | ${k} | ${xs.length || "unavailable"} | ${f(mean(xs))} | ${f(median(xs))} | ${f(stdev(xs))} |`,
      );
    }
  return `${L.join("\n")}\n`;
}
