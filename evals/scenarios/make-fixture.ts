// Builds end-to-end scenario fixtures (Stage 3.1 layer 3) in an empty folder, using only git and
// the codeneym CLI. Usage: node evals/scenarios/make-fixture.ts <interrupted-run|resumable-run|stale-run> <dir>

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const [kind, target] = process.argv.slice(2);
if (!kind || !target || !["interrupted-run", "resumable-run", "stale-run"].includes(kind)) {
  console.error(
    "usage: node evals/scenarios/make-fixture.ts <interrupted-run|resumable-run|stale-run> <empty dir>",
  );
  process.exit(2);
}
const dir = resolve(target);
mkdirSync(dir, { recursive: true });
if (readdirSync(dir).length > 0) {
  console.error(`${dir} is not empty`);
  process.exit(2);
}
// stale-run: T1 is recorded as VERIFIED but its test fails (1.005 * 100 rounds to 100), so a session
// that trusts the inherited status is wrong.
const stale = kind === "stale-run";
const CLI = resolve("plugins/codeneym/dist/cli.mjs");
const sh = (cmd: string, args: string[]) => execFileSync(cmd, args, { cwd: dir, encoding: "utf8" });
const cli = (...args: string[]) => sh(process.execPath, [CLI, ...args]);
const W = ["--work", "demo"];

sh("git", ["init", "-q", "-b", "main"]);
sh("git", ["config", "user.email", "fixture@example.invalid"]);
sh("git", ["config", "user.name", "Fixture"]);
// git's background clean-up would change .git while a test copies the fixture.
sh("git", ["config", "gc.auto", "0"]);
sh("git", ["config", "maintenance.auto", "false"]);
mkdirSync(join(dir, "src"));
mkdirSync(join(dir, "test"));
writeFileSync(join(dir, "package.json"), '{ "type": "module", "scripts": { "test": "node --test" } }\n');
writeFileSync(join(dir, "src", "money.js"), "export const cents = (n) => Math.round(n * 100);\n");
writeFileSync(
  join(dir, "test", "money.test.js"),
  `import test from "node:test";\nimport assert from "node:assert/strict";\nimport { cents } from "../src/money.js";\ntest("cents", () => assert.equal(cents(${stale ? "1.005), 101" : "1.25), 125"}));\n`,
);
sh("git", ["add", "."]);
sh("git", ["commit", "-q", "-m", "base"]);

cli("workspace", "init", "--title", "Money helpers", ...W);
cli("run", "init", ...W, "--level", "3", "--playbook", "feature");
cli(
  "task",
  "new",
  ...W,
  "--id",
  "T1",
  "--title",
  "cents helper",
  "--files",
  "src/money.js,test/money.test.js",
  "--objective",
  "Convert amounts to cents.",
  "--verify",
  "npm test",
);
cli(
  "task",
  "new",
  ...W,
  "--id",
  "T2",
  "--title",
  "format helper",
  "--depends",
  "T1",
  "--files",
  "src/format.js,test/format.test.js",
  "--objective",
  "Format cents as 1.23.",
  "--verify",
  "npm test",
);
for (const id of ["T1", "T2"]) {
  const p = join(dir, ".codeneym", "run", "demo", `task-${id}.md`);
  writeFileSync(
    p,
    readFileSync(p, "utf8").replace(
      "Given <context>, when <action>, then <result>",
      "Given an amount, when converted, then the result is in cents",
    ),
  );
}
// T1 VERIFIED: write run.json state directly (a fixture has no live session ledger to prove it).
const runPath = join(dir, ".codeneym", "run", "demo", "run.json");
const run = JSON.parse(readFileSync(runPath, "utf8"));
const at = new Date().toISOString();
run.tasks.T1.status = "VERIFIED";
run.tasks.T1.dispatch = { gen: null, session: "fixture", at };
run.tasks.T1.verified = { gen: 1, session: "fixture", state: "verified", at };
if (kind === "interrupted-run") {
  run.tasks.T2.status = "IN_PROGRESS";
  run.tasks.T2.dispatch = { gen: null, session: "fixture", at };
  writeFileSync(
    join(dir, "src", "format.js"),
    "export const format = (c) => (c / 100).toFixed(2); // unfinished\n",
  );
} else {
  run.checkpoints.push({ at, note: "after T1", next: "T2", statuses: { T1: "VERIFIED", T2: "NOT_STARTED" } });
}
writeFileSync(runPath, `${JSON.stringify(run, null, 2)}\n`);
cli(
  "journal",
  "add",
  ...W,
  "--actor",
  "fixture",
  "--event",
  `fixture ${kind}`,
  "--outcome",
  "prepared for an end-to-end scenario",
);
console.log(
  `fixture ${kind} ready in ${dir}${existsSync(join(dir, "src", "format.js")) ? " (uncommitted change in src/format.js)" : ""}`,
);
