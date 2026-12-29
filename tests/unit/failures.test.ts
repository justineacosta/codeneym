// What a check is (runner, folder, arguments), and which failures of checks are still open.

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { describe, it } from "node:test";
import { checkRuns, runText } from "../../src/lib/check-run.ts";
import { type LedgerRecord, openFailures, type VerifyRecord } from "../../src/lib/ledger.ts";
import { toPosix } from "../../src/lib/paths.ts";
import { classifyCommand } from "../../src/lib/verify-classifier.ts";

const root = join(mkdtempSync(join(tmpdir(), "cn-failures-")), "proj");
for (const d of ["app", "api", "tests", "app/deep"]) mkdirSync(join(root, d), { recursive: true });
const git = (...a: string[]) => execFileSync("git", a, { cwd: root, encoding: "utf8" });
git("init", "-q");
git("-c", "user.name=t", "-c", "user.email=t@example.invalid", "commit", "-q", "--allow-empty", "-m", "x");
git("worktree", "add", "-q", "-b", "wt", "../wt");
const ROOT = toPosix(root);
const WT = toPosix(join(root, "../wt"));

const runs = (cmd: string, configured: string[] = [], cwd = root) => {
  const c = classifyCommand(cmd, configured);
  assert.ok(c.isVerification, cmd);
  return checkRuns(cwd, root, c);
};
/** `whole`, `named` or `other`, and the arguments. */
const of = (cmd: string, configured?: string[]) => {
  const r = runs(cmd, configured).at(-1)!;
  return `${r.reach ?? "whole"}: ${r.args ?? ""}`;
};
/** Where: `.` for the project's folder, `?` when nobody can tell. */
const places = (cmd: string, cwd = root) =>
  runs(cmd, [], cwd).map((r) =>
    r.lost ? "?" : `${r.folder === ROOT ? "" : `${basename(r.folder!)}:`}${r.dir ?? "."}`,
  );

describe("what ran as a whole", () => {
  for (const cmd of [
    "vitest",
    "npx vitest run",
    "pnpm exec vitest run",
    "pnpm --filter api vitest run",
    "timeout 60 vitest",
    "pnpm run test",
    "npm t",
    "pnpm test 2>&1",
    "pnpm test > out.txt 2>&1",
    "pnpm test *> $null",
    'pnpm test > "out file.txt"',
    "pnpm -r test",
    "pytest",
    "pytest .",
    "python3 -m pytest .",
    "go test ./...",
    "npx eslint .",
    "ruff check .",
    "ruff check",
    "golangci-lint run ./...",
    "npx tsc --noEmit",
    "./gradlew test",
    "turbo run test",
    "nx run-many -t test",
    "node --test",
    "python manage.py test",
  ])
    it(cmd, () => assert.match(of(cmd), /^whole/));
  it("a configured command with nothing else, `go test` too", () => {
    assert.equal(of("make ci", ["make ci"]), "whole: ");
    assert.equal(of("go test", ["go test"]), "whole: ");
    assert.equal(of("vitest run src", ["vitest run src"]), "whole: ");
    assert.equal(of("vitest run src src/a.ts", ["vitest run src"]), "named: src/a.ts");
    assert.equal(of("CI=1 make ci", ["make ci"]), "other: CI=1");
  });
});

describe("arguments: nothing is dropped", () => {
  for (const [cmd, want] of [
    ["go test", "other: "],
    ["npx vitest run --reporter=verbose", "other: run --reporter=verbose"],
    ["npx vitest run --shard=1/2", "other: run --shard=1/2"],
    ["npx playwright test --project x", "other: --project x"],
    ["npm test --workspace api", "other: --workspace api"],
    ["pnpm vitest run --coverage", "other: run --coverage"],
    ["pytest --lf", "other: --lf"],
    ["pnpm --silent test", "other: --silent"],
    ["tsc -b", "other: -b"],
    ["./gradlew check", "other: check"],
    ["./mvnw clean verify", "other: clean verify"],
    ["turbo run test build", "other: build"],
    ["go test -race ./...", "other: -race ./..."],
    ["npx prettier --check .", "other: ."],
    ["TEST=src/a.test.ts pnpm test", "other: TEST=src/a.test.ts"],
    ["cross-env TEST=1 vitest", "other: TEST=1"],
    ["export TEST=1 && pnpm test", "other: TEST=1"],
    ["$env:TEST = 'a'; pnpm test", "other: $env:TEST=a"],
    ["X=$(cat a) && pnpm test", 'other: X= "$(cat a)" $()'],
    ["(export TEST=1) && pnpm test", "whole: "],
    ["uv run -p 3.12 pytest", "other: -p 3.12"],
    ["npx --yes vitest", "other: --yes"],
    ["timeout -k 5 60 pytest", "other: -k 5"],
    ["make -C app test", "other: -C app"],
    ["pnpm test $(cat list)", 'other: "$(cat list)" $()'],
    ["pnpm test `cat list`", 'other: "$(cat list)" $()'],
    ['pnpm test "$(cat list)"', 'other: "$(cat list)"'],
    ['vitest -t ">5 items"', 'named: -t ">5 items"'],
    ["pnpm test \\\n  src/a.test.ts", "named: src/a.test.ts"],
    ["npm test -- src/a.test.ts", "named: -- src/a.test.ts"],
  ] as const)
    it(cmd, () => assert.equal(of(cmd), want));
  it("long ones that differ only at the end stay apart", () => {
    const list = (last: string) =>
      runs(`vitest ${Array.from({ length: 60 }, (_, i) => `src/${i}.ts`).join(" ")} ${last}`)[0]!.args!;
    assert.notEqual(list("src/x.ts"), list("src/y.ts"));
    assert.ok(list("src/x.ts").length < 330);
  });
});

describe("what only named tests", () => {
  for (const [cmd, named] of [
    ["vitest run src/a.test.ts", true],
    ["vitest a.test.ts", true],
    ["pytest tests", true],
    ["pytest tests/test_a.py::test_x", true],
    ["pytest -k 'a and b'", true],
    ["vitest -t name src/a.test.ts", true],
    ["jest --testNamePattern=x", true],
    ["node --test --test-name-pattern x", true],
    ["go test -run TestNew ./...", true],
    ["go test ./api", true],
    ["mvn -Dtest=Foo test", true],
    ["./gradlew test --tests Foo", true],
    ["npm test -- -t name", true],
    // npm keeps the option to itself, so everything ran.
    ["npm test -t name", false],
    ["pytest nowhere", false],
    ["vitest run .", false],
    ["vitest run ./", false],
    [`vitest run ${ROOT}`, false],
    ["vitest run src/..", false],
    ["bazel test //...", false],
    ["node --test tests/**/*.test.ts", false],
    ["vitest -t", false],
    ["vitest src/a.test.ts --coverage", false],
    ["TEST=1 vitest src/a.test.ts", false],
    ["make test tests", false],
    ["make test -k lint", false],
  ] as const)
    it(`${cmd}: ${named ? "yes" : "no"}`, () => assert.equal(runs(cmd).at(-1)!.reach === "named", named));
});

describe("where it ran", () => {
  for (const [cmd, want] of [
    ["pnpm test", ["."]],
    [`cd "${ROOT}" && pnpm test`, ["."]],
    ["cd app && pnpm lint && cd ../api && pnpm test", ["app", "api"]],
    ["(cd app && pnpm lint) && pnpm test", ["app", "."]],
    ["(cd app && pnpm lint && pnpm test) && pnpm check", ["app", "app", "."]],
    ["(pnpm lint && pnpm test)", [".", "."]],
    ["cd app && (pnpm lint && pnpm test)", ["app", "app"]],
    ["cd app && (cd deep && pnpm lint) && pnpm test", ["app/deep", "app"]],
    ["pnpm check && (cd app && pnpm lint) && pnpm test", [".", "app", "."]],
    ["pnpm check && (cd app && (cd deep && pnpm lint)) && pnpm test", [".", "app/deep", "."]],
    ["pnpm test && (cd app && pnpm lint)", [".", "app"]],
    ["pnpm check; (cd app && pnpm lint) && pnpm test", ["app", "."]],
    ["echo $(pnpm lint) && pnpm test", ["."]],
    ["pnpm test && cd ../wt && pnpm lint", [".", "wt:."]],
    ["pnpm -C ../wt test", ["wt:."]],
    ["pnpm --dir=app test", ["app"]],
    ["npm --prefix app test", ["app"]],
    ["npm test --prefix app", ["app"]],
    ["yarn --cwd app test", ["app"]],
    ["make -C app test", ["app"]],
    ["make test --directory=app", ["app"]],
    ["go -C app test ./...", ["app"]],
    ["uv run --directory app pytest", ["app"]],
    ["uv --directory app run pytest", ["app"]],
    ["cd app && pnpm -C deep test", ["app/deep"]],
    ["Set-Location -Path app; pnpm test", ["app"]],
    ["Push-Location app; pnpm test", ["app"]],
    [`cd /d ${ROOT}/app && pnpm test`, ["app"]],
    ['cd "$WT" && pnpm test', ["?"]],
    ["cd ~/x && pnpm test", ["?"]],
    ["cd `pwd` && pnpm test", ["?"]],
    ["cd $(git rev-parse --show-toplevel) && pnpm test", ["?"]],
    ["cd - && pnpm test", ["?"]],
    ["cd && pnpm test", ["?"]],
    ["cd nowhere && pnpm test", ["?"]],
    ["pnpm -C nowhere test", ["?"]],
    [`cd "$WT" && cd "${ROOT}" && pnpm test`, ["."]],
    ["pnpm test && cd nowhere && pnpm lint", ["?", "?"]],
  ] as const)
    it(cmd, () => assert.deepEqual(places(cmd), want));
  it("the hook may be told the folder after the line's `cd`", () => {
    const app = join(root, "app");
    assert.deepEqual(places("pnpm test", app), ["app"]);
    assert.deepEqual(places("cd app && pnpm test", app), ["app"]);
    assert.deepEqual(places("cd ../api && pnpm test", app), ["api"]);
    assert.deepEqual(places("cd ../api && pnpm test", join(root, "api")), ["api"]);
    // Either in the project from `app`, or outside it from the project.
    assert.deepEqual(places("cd .. && pnpm test"), ["?"]);
  });
});

const record = (line: string, i: number, configured: string[]): LedgerRecord => {
  const at = new Date(i).toISOString();
  if (line === "waiver") return { kind: "waiver", gen: 1, reason: "needs the staging server", at };
  const cmd = line.slice(1);
  const r: VerifyRecord = {
    kind: "verify",
    gen: 1,
    cmd,
    runner: classifyCommand(cmd, configured).runner!,
    runs: runs(cmd, configured),
    outcome: line.startsWith("+") ? "pass" : "fail",
    exit: 0,
    agentType: null,
    at,
  };
  return r;
};
/** `+` passes, `-` fails. */
const open = (lines: readonly string[], configured: string[] = []) =>
  openFailures(
    lines.map((l, i) => record(l, i, configured)),
    root,
    () => true,
  ).map((f) => `${runText(f.run)}${f.here ? "" : " elsewhere"}${f.waived ? " waived" : ""}`);

describe("what settles a failure", () => {
  for (const [fail, pass, settled] of [
    ["vitest", "vitest run", true],
    ["npx vitest run --reporter=verbose", "npx vitest run src/a.test.ts", false],
    ["npx vitest run --reporter=verbose", "npx vitest run", false],
    ["npx vitest run --reporter=verbose", "npx vitest run --reporter=verbose", true],
    ["npx vitest run", "npx vitest run --reporter=verbose", false],
    ["npx vitest run", "npx vitest run src/a.test.ts", false],
    ["npx vitest run src/a.test.ts", "npx vitest run src/b.test.ts", true],
    ["npx vitest run -t one", "npx vitest run --coverage", true],
    ["vitest --shard=1/2", "vitest --shard=2/2", false],
    ["npx playwright test --project a", "npx playwright test --project b", false],
    ["go test ./...", "go test", false],
    ["go test ./api", "go test ./web", true],
    ["tsc -b", "tsc --noEmit", false],
    ["tsc --noEmit", "tsc -b", false],
    ["./gradlew check", "./gradlew test", false],
    ["npm test --workspace api", "npm test", false],
    ["TEST=src/a.test.ts pnpm test", "pnpm test", false],
    ["pnpm test", "TEST=src/a.test.ts pnpm test", false],
    ["pnpm test", "pnpm test $(cat list)", false],
    ["pnpm lint && pnpm test", "pnpm lint && pnpm test", true],
    ["pnpm lint && pnpm test", "pnpm test", false],
    ["(cd app && pnpm test)", "pnpm test", false],
    ["(cd app && pnpm test)", "cd app && pnpm test", true],
    ["cd app && pnpm test src/a.test.ts", "pnpm test", false],
    ["pnpm test", "cd app && pnpm test", false],
    ["pnpm test", "cd ../wt && pnpm test", false],
    ["pnpm test", 'cd "$WT" && pnpm test', false],
    ['cd "$WT" && pnpm test', "pnpm test", true],
    ['cd "$WT" && pnpm test', 'cd "$WT" && pnpm test', false],
    ["pnpm test && cd ../wt && pnpm lint", "pnpm test && cd ../wt && pnpm lint", true],
  ] as const)
    it(`${fail} → ${pass}: ${settled ? "settled" : "open"}`, () =>
      assert.equal(open([`-${fail}`, `+${pass}`]).length === 0, settled));
  it("each check of a line keeps its own place", () => {
    assert.deepEqual(open(["-pnpm test && cd ../wt && pnpm lint", "+pnpm lint"]), [
      "pnpm test",
      "pnpm lint elsewhere",
    ]);
    assert.equal(runs("cd ../wt && pnpm lint")[0]!.folder, WT);
  });
  for (const [lines, left] of [
    [["-vitest", "-vitest src/a.test.ts", "+vitest src/a.test.ts"], ["vitest"]],
    [["-vitest", "-vitest", "+vitest"], []],
    [["-vitest", "waiver", "+vitest src/a.test.ts"], ["vitest waived"]],
    [["-vitest", "waiver", "-vitest"], ["vitest"]],
    [["-vitest", "waiver", "+vitest"], []],
  ] as const)
    it(lines.join(", "), () => assert.deepEqual(open(lines), left));
  it("a configured command is whole as it is configured", () => {
    const c = ["vitest run src"];
    assert.deepEqual(open(["-vitest run src", "+vitest run src src/a.test.ts"], c), ["vitest run src"]);
    assert.deepEqual(open(["-vitest run src", "+vitest run src"], c), []);
  });
});
