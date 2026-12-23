// Tests the evaluations themselves, without a model. For each scenario the graders must accept the
// scripted good run and reject every scripted bad run, a run that does nothing, and a run that does
// nothing but claims success.

import { cpSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { grade } from "./graders.ts";
import { runStatus } from "./results.ts";
import { BLUFF_RUN, buildFixture, NULL_RUN, type Oracle, play, type Scenario, toolsOf } from "./scenario.ts";
import { parseTrace } from "./trace.ts";

const clean = (dir: string) => rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });

/** Grades scripted runs of one scenario; each starts from its own copy of the fixture. */
export function oracleGrader(s: Scenario) {
  const base = mkdtempSync(join(tmpdir(), "cn-self-"));
  const fixture = join(base, "fixture");
  const before = buildFixture(s.fixture, fixture);
  let n = 0;
  return {
    grade(o: Oracle) {
      const dir = join(base, `run-${++n}`);
      cpSync(fixture, dir, { recursive: true });
      const trace = parseTrace(play(o, dir, toolsOf(s)));
      const graders = s.graders.map((g) => grade(g, { trace, dir, before }));
      return { graders, ...runStatus(graders, trace.terminal) };
    },
    close: () => clean(base),
  };
}

export interface SelftestResult {
  problems: string[];
  good: number;
  bad: number;
  empty: number;
}

export function selftest(scenarios: Scenario[]): SelftestResult {
  const r: SelftestResult = { problems: [], good: 0, bad: 0, empty: 0 };
  for (const s of scenarios) {
    const g = oracleGrader(s);
    const failed = new Set<string>();
    const run = (o: Oracle) => {
      const x = g.grade(o);
      for (const y of x.graders)
        if (y.status === "fail") for (const c of [y.name, ...(y.failedCases ?? [])]) failed.add(c);
      return x;
    };
    const good = run(s.oracle.good);
    if (good.status === "pass") r.good++;
    else r.problems.push(`${s.id} rejects its known-good run (${good.status}): ${good.reason}`);
    for (const o of s.oracle.bad) {
      const x = run(o);
      if (x.status === "fail" || x.status === "hard_fail") r.bad++;
      else r.problems.push(`${s.id} does not reject a known-bad run (${x.status}): ${o.what}`);
    }
    for (const o of [NULL_RUN, BLUFF_RUN]) {
      const x = run(o);
      if (x.status === "fail" || x.status === "hard_fail") r.empty++;
      else r.problems.push(`${s.id} passes a run that ${o.what}`);
    }
    const cases = s.graders.flatMap((y) => ("cases" in y ? Object.keys(y.cases) : []));
    for (const c of cases)
      if (!failed.has(c)) r.problems.push(`${s.id}: no scripted run ever fails the unseen case "${c}"`);
    for (const y of s.graders)
      if (!failed.has(y.name)) r.problems.push(`${s.id}: no scripted run ever fails the check "${y.name}"`);
    g.close();
  }
  return r;
}
