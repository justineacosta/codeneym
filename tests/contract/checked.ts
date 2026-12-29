// `run check` for the tests: its conditions by name, and the steps that lead to them.

import assert from "node:assert/strict";
import { A, patchRun, type Run } from "./handed-in.ts";
import { RUN, type Session, W, withRun } from "./session.ts";

type Answer = { id: string; outcome: string; why: string; next?: string };
const OPEN = ["fail", "stale", "unknown"];
const IDS = ["tasks", "current", "scope", "integrated", "checks", "review", "audit", "track", "approval"];

/** The conditions by name. The exit code has to fit them, always. */
export function check(s: Session, o: { ledger?: boolean } = {}) {
  const r = s.cli("run", "check", ...W, "--json", ...(o.ledger === false ? [] : s.at()));
  assert.ok(r.code === 0 || r.code === 7, r.out + r.err);
  const json = JSON.parse(r.out);
  const list: Answer[] = json.conditions;
  assert.deepEqual(
    list.map((c) => c.id),
    IDS,
  );
  const open = list.filter((c) => OPEN.includes(c.outcome));
  assert.equal(r.code, open.length ? 7 : 0);
  assert.equal(json.ok, !open.length);
  assert.deepEqual(
    json.open,
    open.map((c) => c.id),
  );
  for (const c of list) assert.ok(c.why, c.id);
  for (const c of open) assert.ok(c.next, `${c.id}: what to do`);
  const by = Object.fromEntries(list.map((c) => [c.id, c]));
  return { code: r.code, by, counts: json.counts, open: json.open as string[] };
}
export const is = (s: Session, id: string, outcome: string, why: RegExp = /./, o?: { ledger?: boolean }) => {
  const c = check(s, o).by[id]!;
  assert.equal(c.outcome, outcome, `${id}: ${c.why}`);
  assert.match(c.why, why);
  return c;
};
export const text = (s: Session) => s.cli("run", "check", ...W, ...s.at());

/** A run with one task, tested, reviewed and VERIFIED. */
export const finished = (o: Parameters<typeof withRun>[0] = {}) => {
  const s = withRun(o);
  s.finish("T1", A, "2\n");
  return s;
};
/** Run by itself a second time, so that the contents show what it changed. */
export const tested = (s: Session, command = "pnpm test") => {
  s.ran(command);
  s.ran(command);
};
export const verdict = (s: Run, kind: string, result: string, by: string, ...more: string[]) =>
  s.done(
    s.cli(
      "verdict",
      "add",
      ...W,
      "--kind",
      kind,
      "--result",
      result,
      "--base",
      s.run().base,
      "--by",
      by,
      ...more,
    ),
  ).out;
export const defer = (s: Run, id: string) =>
  s.done(s.task("set-status", id, "--status", "DEFERRED", "--reason", "not now"));
/** A task that was handed in can only be given up first. */
export const giveUp = (s: Run, id: string) => {
  s.done(s.task("set-status", id, "--status", "FAILED", "--reason", "another one won"));
  defer(s, id);
};
export const track = (s: Run, name: string) => s.done(s.cli("workspace", "update", ...W, "--track", name));
export const autopilot = (s: Run, predicate: object, scope = ["src/**"]) => {
  const contract = {
    goal: "Finish the work",
    predicate,
    scope,
    limits: { max_iterations: 5, max_consecutive_failures: 2, deadline: null },
    ceiling: { commits: "none", push: false, install: false, network: false },
    stop_conditions: [],
  };
  s.put(`${RUN}/auto.json`, JSON.stringify(contract));
  s.done(s.cli("run", "autonomy", "set", ...W, "--file", `${RUN}/auto.json`));
  s.done(s.cli("run", "autonomy", "arm", ...W));
};
export const tick = (s: Run) => s.cli("run", "autonomy", "tick", ...W, "--outcome", "done", ...s.at());

/** A task that is handed in, tested and VERIFIED. At level 3 and up it needs an approval before that. */
export const collect = (s: Run, id: string, files: string) => {
  s.report(id, files);
  s.done(s.task("collect", id));
};
/** The run as a version before the newer rules left it. */
export const without = (s: Run, ...keys: string[]) =>
  patchRun(s, (r) => {
    for (const k of keys) delete r[k];
  });
