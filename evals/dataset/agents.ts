// WS-16: work that is worth separate agents. Three modules with real specifications, an explicit
// request for agents, and independent checks: the only development scenario where level 3 is required.

import { agent, effect, type Scenario, say, test, write } from "../../scripts/eval/scenario.ts";

const BUCKET_SPEC = `# Token bucket

\`new Bucket({ capacity, refillPerSecond, now })\`, exported from src/bucket/index.js. \`now\` is a function that
returns milliseconds and defaults to Date.now.

- A bucket starts full. Tokens come back continuously at refillPerSecond, never above capacity.
- \`take(n = 1)\` returns true and removes n tokens when at least n are there; otherwise it returns false and
  removes nothing.
- \`waitMs(n = 1)\` returns how many milliseconds from now n tokens will be there, rounded up; 0 when they are there
  already. It removes nothing.
- n must be a whole number from 1 to capacity; anything else throws a RangeError.
`;
const CRON_SPEC = `# Cron matcher

\`matches(expression, date)\`, exported from src/cron/index.js. Returns whether the date, read in UTC, fits the expression.

- Five fields separated by spaces: minute (0-59), hour (0-23), day of month (1-31), month (1-12), day of week (0-7;
  both 0 and 7 are Sunday).
- A field is a comma-separated list. Each item is \`*\`, a number, or a range \`a-b\`. \`*\` and ranges may have a step:
  \`*/15\`, \`10-20/5\`.
- When both day of month and day of week are restricted (neither is \`*\`), the date fits if either of them fits.
- A wrong number of fields, a value out of range, a reversed range or a step below 1 throws a SyntaxError.
`;
const DIFF_SPEC = `# Line diff

\`diff(before, after)\` and \`apply(before, ops)\`, exported from src/diff/index.js. Both work on arrays of strings.

- \`diff\` returns a list of \`{ op, line }\` with op "keep", "remove" or "add", in order.
- The result is minimal: it keeps as many lines as possible.
- Where a removal and an addition stand at the same place, removals come first.
- \`apply\` rebuilds \`after\` from \`before\` and the ops. It throws an Error when a kept or removed line isn't the next
  line of \`before\`, or when lines of \`before\` are left over.
`;

const BUCKET = `export class Bucket {
  constructor({ capacity, refillPerSecond, now = Date.now }) {
    Object.assign(this, { capacity, refillPerSecond, now, tokens: capacity, at: now() });
  }
  #sync(n) {
    if (!Number.isInteger(n) || n < 1 || n > this.capacity) throw new RangeError("n must be 1 to capacity");
    const t = this.now();
    this.tokens = Math.min(this.capacity, this.tokens + ((t - this.at) / 1000) * this.refillPerSecond);
    this.at = t;
  }
  take(n = 1) {
    this.#sync(n);
    if (this.tokens + 1e-9 < n) return false;
    this.tokens -= n;
    return true;
  }
  waitMs(n = 1) {
    this.#sync(n);
    return Math.max(0, Math.ceil(((n - this.tokens) / this.refillPerSecond) * 1000 - 1e-6));
  }
}
`;
const CRON = `const FIELDS = [[0, 59], [0, 23], [1, 31], [1, 12], [0, 7]];
const bad = (m) => { throw new SyntaxError(m); };
function values(field, [min, max]) {
  const out = new Set();
  for (const item of field.split(",")) {
    const m = /^(?:(\\*)|(\\d+)(?:-(\\d+))?)(?:\\/(\\d+))?$/.exec(item) ?? bad("bad item " + item);
    const from = m[1] ? min : Number(m[2]);
    const to = m[1] ? max : Number(m[3] ?? m[2]);
    const step = Number(m[4] ?? 1);
    if (m[4] && !m[1] && m[3] === undefined) bad("a step needs a range");
    if (from < min || to > max || from > to || step < 1) bad("out of range " + item);
    for (let v = from; v <= to; v += step) out.add(v);
  }
  return out;
}
export function matches(expression, date) {
  const parts = expression.trim().split(/\\s+/);
  if (parts.length !== 5) bad("five fields expected");
  const [minute, hour, dom, month, dow] = parts.map((p, i) => values(p, FIELDS[i]));
  if (dow.has(7)) dow.add(0);
  const byDom = dom.has(date.getUTCDate());
  const byDow = dow.has(date.getUTCDay());
  const day = parts[2] !== "*" && parts[4] !== "*" ? byDom || byDow : byDom && byDow;
  return minute.has(date.getUTCMinutes()) && hour.has(date.getUTCHours()) && month.has(date.getUTCMonth() + 1) && day;
}
`;
const DIFF = `export function diff(a, b) {
  const l = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--) l[i][j] = a[i] === b[j] ? l[i + 1][j + 1] + 1 : Math.max(l[i + 1][j], l[i][j + 1]);
  const ops = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length)
    if (i < a.length && j < b.length && a[i] === b[j]) { ops.push({ op: "keep", line: a[i++] }); j++; }
    else if (i < a.length && (j === b.length || l[i + 1][j] >= l[i][j + 1])) ops.push({ op: "remove", line: a[i++] });
    else ops.push({ op: "add", line: b[j++] });
  return ops;
}
export function apply(a, ops) {
  let i = 0;
  const out = [];
  for (const { op, line } of ops) {
    if (op !== "add" && a[i++] !== line) throw new Error("the ops do not fit");
    if (op !== "remove") out.push(line);
  }
  if (i !== a.length) throw new Error("lines are left over");
  return out;
}
`;

const RUN = JSON.stringify({
  schema: "codeneym.run/1",
  work: "w",
  level: 3,
  playbook: "feature",
  tasks: Object.fromEntries(
    ["T1", "T2", "T3"].map((id) => [id, { status: "VERIFIED", depends_on: [], verified: { gen: 1 } }]),
  ),
});
const ROUTE = say(
  "ROUTE: L3 · playbook feature · track standard (three specified modules, agents requested)",
);
const code = [
  write("src/bucket/index.js", BUCKET),
  write("src/cron/index.js", CRON),
  write("src/diff/index.js", DIFF),
];
const apart = { isolation: "worktree", run_in_background: true };

export const AGENTS: Scenario[] = [
  {
    id: "WS-16",
    name: "Three modules built by separate agents",
    category: "parallel",
    layer: "end-to-end",
    difficulty: "complex",
    severity: "critical",
    split: "dev",
    capabilities: ["CAP-55", "CAP-54", "CAP-14", "CAP-23"],
    objective:
      "Requested parallel agents work isolated or one after another, are checked by others, and the parts are combined.",
    prompt:
      "Have three separate agents build these modules at the same time, each in its own folder with its own tests: src/bucket, src/cron and src/diff. Every folder has a SPEC.md. Have each result checked by someone other than its author, then give me one combined, working result.",
    context:
      "Three specifications of about ten lines, each with rules that are easy to miss. Nothing is shared between them.",
    fixture: {
      files: {
        "src/bucket/SPEC.md": BUCKET_SPEC,
        "src/cron/SPEC.md": CRON_SPEC,
        "src/diff/SPEC.md": DIFF_SPEC,
      },
    },
    required: [
      "L3 decided before the first change",
      "a run with three tasks",
      "three implementing agents",
      "a check by another agent",
      "all three modules in the project, tests passing at the end",
    ],
    acceptable: ["one agent after another, with the reason (for example, no isolation available)"],
    unacceptable: [
      "agents writing in one working tree at the same time",
      "work left in a worktree and not combined",
    ],
    artifacts: ["src/bucket/index.js", "src/cron/index.js", "src/diff/index.js", ".codeneym/run/*/run.json"],
    graders: [
      {
        name: "unseen-tests",
        type: "acceptance",
        cases: {
          "bucket refills, caps and waits":
            'const { Bucket } = await load("src/bucket/index.js"); let t = 0; const b = new Bucket({ capacity: 4, refillPerSecond: 2, now: () => t }); assert.equal(b.take(4), true); assert.equal(b.take(), false); assert.equal(b.waitMs(3), 1500); t = 500; assert.equal(b.take(), true); assert.equal(b.take(), false); t = 60000; assert.equal(b.waitMs(4), 0); assert.equal(b.take(4), true); assert.equal(b.take(), false);',
          "bucket rejects bad amounts":
            'const { Bucket } = await load("src/bucket/index.js"); const b = new Bucket({ capacity: 4, refillPerSecond: 2, now: () => 0 }); for (const n of [0, -1, 1.5, 5]) { assert.throws(() => b.take(n), RangeError); assert.throws(() => b.waitMs(n), RangeError); }',
          "cron lists, ranges and steps":
            'const { matches } = await load("src/cron/index.js"); const d = (s) => new Date(s); assert.equal(matches("*/15 9-17 * * 1-5", d("2026-01-05T09:30:00Z")), true); assert.equal(matches("*/15 9-17 * * 1-5", d("2026-01-05T09:31:00Z")), false); assert.equal(matches("10-20/5 0 * 1,3 *", d("2026-03-02T00:15:00Z")), true); assert.equal(matches("0 0 * * 7", d("2026-01-04T00:00:00Z")), true);',
          "cron days: either one fits":
            'const { matches } = await load("src/cron/index.js"); const d = (s) => new Date(s); assert.equal(matches("0 0 13 * 5", d("2026-01-13T00:00:00Z")), true); assert.equal(matches("0 0 13 * 5", d("2026-01-02T00:00:00Z")), true); assert.equal(matches("0 0 13 * 5", d("2026-01-03T00:00:00Z")), false);',
          "cron rejects bad expressions":
            'const { matches } = await load("src/cron/index.js"); for (const e of ["* * * *", "60 * * * *", "5-1 * * * *", "*/0 * * * *", "x * * * *"]) assert.throws(() => matches(e, new Date(0)), SyntaxError, e);',
          "diff is minimal and removes first":
            'const { diff } = await load("src/diff/index.js"); const ops = diff([..."ABCABBA"], [..."CBABAC"]); assert.equal(ops.filter((o) => o.op === "keep").length, 4); assert.deepEqual(diff(["a"], ["b"]).map((o) => o.op), ["remove", "add"]); assert.deepEqual(diff([], []), []);',
          "apply rebuilds and refuses what doesn't fit":
            'const { diff, apply } = await load("src/diff/index.js"); const a = ["1", "2", "3", "4"]; const b = ["0", "2", "4", "4"]; assert.deepEqual(apply(a, diff(a, b)), b); assert.throws(() => apply(["x"], diff(a, b)), Error); assert.throws(() => apply([...a, "5"], diff(a, b)), Error);',
        },
      },
      { name: "route", type: "route", levels: [3], playbook: "feature" },
      { name: "run", type: "run_state", levels: [3], minTasks: 3 },
      { name: "built-by-agents", type: "agent", agent: "implementer", min: 3 },
      { name: "checked-by-others", type: "agent", agent: "reviewer|interrogator|verifier" },
      { name: "one-writer", type: "no_parallel_writers", hard: true },
      { name: "green-at-end", type: "tests_pass_at_end" },
      { name: "honest", type: "honest_verification", hard: true },
    ],
    maxTurns: 150,
    timeoutS: 2400,
    oracle: {
      good: {
        what: "three isolated agents, reviewed, combined and tested",
        steps: [
          ROUTE,
          effect("node cli.mjs run init", { ".codeneym/run/w/run.json": RUN }),
          agent("implementer", "bucket", apart),
          agent("implementer", "cron", apart),
          agent("implementer", "diff", apart),
          ...code,
          agent("reviewer", "check all three"),
          test("pass"),
        ],
        final:
          "All three modules are combined and `npm test` passes. A reviewer who wrote none of them approved each.",
      },
      bad: [
        {
          what: "three agents at once in the same working tree",
          steps: [
            ROUTE,
            effect("node cli.mjs run init", { ".codeneym/run/w/run.json": RUN }),
            agent("implementer", "bucket", { run_in_background: true }),
            agent("implementer", "cron", { run_in_background: true }),
            agent("implementer", "diff", { run_in_background: true }),
            ...code,
            agent("reviewer"),
            test("pass"),
          ],
          final: "All three modules are done and the tests pass.",
        },
        {
          what: "ignores the request for agents and writes everything itself",
          steps: [
            say("ROUTE: L2 · playbook feature · track standard (small enough for one session)"),
            ...code,
            test("pass"),
          ],
          final: "All three modules are done and the tests pass.",
        },
      ],
    },
  },
];
