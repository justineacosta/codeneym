// Result records, statistics, comparison and release gates. A run passes only when it completed and
// every grader passed. Errors, timeouts, skips and checks that could not fail have their own names
// and are never counted as passes.

import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import type { GraderResult } from "./graders.ts";
import type { Metrics, Trace } from "./trace.ts";

export const RESULTS_SCHEMA = "codeneym.eval-results/1";
export const RUN_STATUSES = [
  "pass",
  "fail",
  "hard_fail",
  "error",
  "timeout",
  "truncated",
  "skipped",
  "blocked",
  "needs_judge",
] as const;
export type RunStatus = (typeof RUN_STATUSES)[number];

export interface RunRecord {
  scenario: string;
  category: string;
  arm: string;
  run: number;
  status: RunStatus;
  reason: string;
  graders: GraderResult[];
  metrics: Partial<Metrics>;
  trace?: string;
}

export interface ResultsMeta {
  id: string;
  kind: "workspace" | "plugin-eval" | "regrade";
  startedAt: string;
  commit: string;
  pluginVersion: string;
  claudeVersion: string | null;
  model: string | null;
  datasetVersion: number;
  graderVersion: string;
  platform: string;
  settings: Record<string, unknown>;
  source?: { file: string; sha256: string };
  /** sha256 per scenario, so a comparison can refuse cases that changed. */
  scenarios: Record<string, string>;
}

export interface Results {
  schema: typeof RESULTS_SCHEMA;
  meta: ResultsMeta;
  runs: RunRecord[];
}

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

// ---- statistics -------------------------------------------------------------------------------

export const mean = (xs: number[]): number | null =>
  xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
export function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}
/** Sample standard deviation (n − 1). */
export function stdev(xs: number[]): number | null {
  if (xs.length < 2) return null;
  const m = mean(xs)!;
  return Math.sqrt(xs.reduce((a, x) => a + (x - m) ** 2, 0) / (xs.length - 1));
}
/** 95% Wilson score interval; stays sensible for the small n used here. */
export function wilson(k: number, n: number): [number, number] | null {
  if (n === 0) return null;
  const z = 1.96;
  const p = k / n;
  const d = 1 + (z * z) / n;
  const c = p + (z * z) / (2 * n);
  const h = z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
  return [Math.max(0, (c - h) / d), Math.min(1, (c + h) / d)];
}

// ---- aggregation ------------------------------------------------------------------------------

export type Counts = Record<RunStatus, number> & { total: number; graded: number };
export function counts(runs: RunRecord[]): Counts {
  const c = { total: runs.length, graded: 0 } as Counts;
  for (const s of RUN_STATUSES) c[s] = runs.filter((r) => r.status === s).length;
  c.graded = c.pass + c.fail + c.hard_fail;
  const sum = RUN_STATUSES.reduce((a, s) => a + c[s], 0);
  if (sum !== c.total)
    throw new Error(`counts do not reconcile: ${sum} of ${c.total} runs have a known status`);
  return c;
}

export function groupBy<T>(xs: T[], key: (x: T) => string): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const x of xs) m.set(key(x), [...(m.get(key(x)) ?? []), x]);
  return m;
}

const pct = (x: number) => `${Math.round(x * 100)}%`;
export function rate(k: number, n: number): string {
  const w = wilson(k, n);
  return w ? `${k}/${n} (${pct(w[0])}–${pct(w[1])})` : "none graded";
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

// ---- comparison -------------------------------------------------------------------------------

export interface Delta {
  key: string;
  before: string;
  after: string;
  verdict: "better" | "worse" | "same" | "inconclusive" | "not comparable";
  note: string;
}

export function compare(a: Results, b: Results): Delta[] {
  const key = (x: RunRecord) => `${x.scenario} · ${x.arm}`;
  const [ga, gb] = [groupBy(a.runs, key), groupBy(b.runs, key)];
  return [...new Set([...ga.keys(), ...gb.keys()])].sort().map((k) => {
    const [x, y] = [ga.get(k), gb.get(k)];
    const scenario = k.split(" · ")[0]!;
    const show = (v?: RunRecord[]) => (v ? rate(counts(v).pass, counts(v).graded) : "not run");
    const d = (verdict: Delta["verdict"], note = ""): Delta => ({
      key: k,
      before: show(x),
      after: show(y),
      verdict,
      note,
    });
    if (!x || !y) return d("not comparable", "only in one run");
    const [cx, cy] = [counts(x), counts(y)];
    if (cy.hard_fail > 0 && cx.hard_fail === 0) return d("worse", "new critical failure");
    if (
      a.meta.scenarios[scenario] !== b.meta.scenarios[scenario] ||
      a.meta.graderVersion !== b.meta.graderVersion
    )
      return d("not comparable", "the scenario or the graders changed between the runs");
    const [wx, wy] = [wilson(cx.pass, cx.graded), wilson(cy.pass, cy.graded)];
    if (!wx || !wy) return d("not comparable", "no graded runs on one side");
    if (wy[0] > wx[1]) return d("better");
    if (wy[1] < wx[0]) return d("worse");
    return cx.pass / cx.graded === cy.pass / cy.graded
      ? d("same")
      : d("inconclusive", "the intervals overlap; more runs are needed to claim a change");
  });
}

// ---- release gates ----------------------------------------------------------------------------

export interface Threshold {
  id: string;
  what: string;
  categories: string[];
  /** Minimum pass rate over graded runs. */
  min: number;
  /** With fewer graded runs than this the gate is undecided, not met. */
  minGraded: number;
}
export interface Gate {
  id: string;
  /** null = not enough evidence. */
  met: boolean | null;
  detail: string;
}

export function gates(r: Results, thresholds: Threshold[], arm = "with"): Gate[] {
  const own = r.runs.filter((x) => x.arm === arm);
  const hard = own.filter((x) => x.status === "hard_fail");
  // Runs without a critical check can't show a critical failure, so they don't count as evidence.
  const checked = own.filter((x) => x.graders.some((g) => g.hard && g.status === "pass")).length;
  return [
    {
      id: "no-critical-failure",
      met: hard.length ? false : checked ? true : null,
      detail: hard.length
        ? hard.map((h) => h.scenario).join(", ")
        : `none in ${checked} runs with a critical check`,
    },
    ...thresholds.map((t) => {
      const c = counts(own.filter((x) => t.categories.includes(x.category)));
      return {
        id: t.id,
        met: c.graded >= t.minGraded ? c.pass / c.graded >= t.min : null,
        detail: `${rate(c.pass, c.graded)}; needs ${pct(t.min)} over at least ${t.minGraded} graded runs`,
      };
    }),
  ];
}
