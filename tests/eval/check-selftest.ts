import assert from "node:assert/strict";
import type { Scenario } from "../../scripts/eval/scenario.ts";
import { selftest } from "../../scripts/eval/selftest.ts";

export function checkSelftest(pool: Scenario[]): void {
  const r = selftest(pool);
  assert.deepEqual(r.problems, []);
  assert.ok(pool.length > 0);
  assert.equal(r.good, pool.length);
  assert.equal(r.empty, pool.length * 2);
}
