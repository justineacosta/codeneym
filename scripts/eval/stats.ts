// Result records, statistics, comparison and release gates. No Node imports: the results page runs
// this same code in the browser, so both apply the same rules.

import type { GraderResult } from "./graders.ts";
import type { Metrics } from "./trace.ts";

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
  /** The model this session really used, when the source says so. */
  model?: string;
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
  /** How the model is known, when that isn't obvious. */
  modelNote?: string;
  datasetVersion: number;
  graderVersion: string;
  platform: string;
  settings: Record<string, unknown>;
  source?: { file: string; sha256: string };
  /** sha256 per scenario, so a comparison can refuse cases that changed. */
  scenarios: Record<string, string>;
  /** The request exactly as it was sent, per scenario. */
  prompts?: Record<string, string>;
}

export interface Results {
  schema: typeof RESULTS_SCHEMA;
  meta: ResultsMeta;
  runs: RunRecord[];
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

export const pct = (x: number) => `${Math.round(x * 100)}%`;
export function rate(k: number, n: number): string {
  const w = wilson(k, n);
  return w ? `${k}/${n} (${pct(w[0])}–${pct(w[1])})` : "none graded";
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
      // An unknown model could explain any difference, so say so next to the verdict.
      note: [
        note,
        verdict !== "not comparable" && !(a.meta.model && b.meta.model) && "model not recorded for both runs",
      ]
        .filter(Boolean)
        .join("; "),
    });
    if (!x || !y) return d("not comparable", "only in one run");
    const [cx, cy] = [counts(x), counts(y)];
    if (cy.hard_fail > 0 && cx.hard_fail === 0) return d("worse", "new critical failure");
    if (
      a.meta.scenarios[scenario] !== b.meta.scenarios[scenario] ||
      a.meta.graderVersion !== b.meta.graderVersion
    )
      return d("not comparable", "the scenario or the graders changed between the runs");
    const [ma, mb] = [a.meta.model, b.meta.model];
    if (ma && mb && ma !== mb) return d("not comparable", `different models: ${ma} and ${mb}`);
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

/** Fewer runs with a critical check than this can't show that critical failures don't happen. */
export const MIN_CRITICAL = 9;

export function gates(r: Results, thresholds: Threshold[], arm = "with"): Gate[] {
  const own = r.runs.filter((x) => x.arm === arm);
  const hard = own.filter((x) => x.status === "hard_fail");
  // Runs without a critical check can't show a critical failure, so they don't count as evidence.
  const checked = own.filter((x) => x.graders.some((g) => g.hard && g.status === "pass")).length;
  return [
    {
      id: "no-critical-failure",
      met: hard.length ? false : checked >= MIN_CRITICAL ? true : null,
      detail: hard.length
        ? hard.map((h) => h.scenario).join(", ")
        : `none in ${checked} runs with a critical check; needs at least ${MIN_CRITICAL}`,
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
