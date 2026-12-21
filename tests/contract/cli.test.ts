// CLI contract tests: run the bundled CLI (plugins/codeneym/dist/cli.mjs) as skills do, in a
// throwaway git repository, and check outputs, files and exit codes (HOOKS design §4.2).

import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { before, describe, it } from "node:test";
import { recordEdit, updateLedger } from "../../src/lib/ledger.ts";

const CLI = resolve("plugins/codeneym/dist/cli.mjs");
let repo: string;
let data: string;

function cli(args: string[], cwd = repo) {
  const r = spawnSync(process.execPath, [CLI, ...args], {
    cwd,
    encoding: "utf8",
    env: { ...process.env, CLAUDE_PLUGIN_OPTION_ENFORCEMENT: "" },
  });
  return { code: r.status, out: r.stdout, err: r.stderr, json: () => JSON.parse(r.stdout) };
}
function gitc(args: string[]) {
  execFileSync("git", args, { cwd: repo, stdio: "ignore" });
}

const PLAN = `# Plan: Add greeting

## Goal
Say hello.

## Global constraints
- No new dependencies.

## Interfaces and contracts
\`greet(name: string): string\`

## Tasks

### Task 1: Add greet function
- Files: src/greet.ts
- Verify: pnpm test

### Task 2: Wire CLI
- Files: src/cli.ts

#### Step 2.1
Details for step.
`;

before(() => {
  repo = mkdtempSync(join(tmpdir(), "cn-cli-"));
  data = mkdtempSync(join(tmpdir(), "cn-cli-data-"));
  gitc(["init", "-q", "-b", "main"]);
  gitc(["config", "user.email", "test@example.invalid"]);
  gitc(["config", "user.name", "Test"]);
  mkdirSync(join(repo, "src"));
  writeFileSync(join(repo, "src", "a.ts"), "export const a = 1;\n");
  gitc(["add", "."]);
  gitc(["commit", "-q", "-m", "init"]);
});

describe("cli basics", () => {
  it("prints help with exit 0", () => {
    const r = cli(["help"]);
    assert.equal(r.code, 0);
    assert.match(r.out, /review-package --base/);
  });
  it("unknown command → CN_ARG_UNKNOWN_COMMAND, exit 2", () => {
    const r = cli(["frobnicate"]);
    assert.equal(r.code, 2);
    assert.match(r.err, /^CN_ARG_UNKNOWN_COMMAND/);
  });
  it("JSON errors carry the code", () => {
    const r = cli(["brief", "--json"]);
    assert.equal(r.json().code, "CN_ARG_MISSING");
  });
});

describe("workspace", () => {
  it("init creates the work dir, state and .gitignore", () => {
    const r = cli(["workspace", "init", "--title", "Add greeting", "--track", "standard", "--json"]);
    assert.equal(r.code, 0, r.err);
    const j = r.json();
    assert.equal(j.schema, "codeneym.workspace/1");
    assert.equal(j.work.id, "add-greeting");
    assert.ok(existsSync(join(repo, ".codeneym", "run", "add-greeting", "state.json")));
    assert.match(readFileSync(join(repo, ".codeneym", ".gitignore"), "utf8"), /^run\/$/m);
  });
  it("init is idempotent", () => {
    assert.equal(cli(["workspace", "init", "--title", "Add greeting", "--json"]).json().created, false);
  });
  it("update changes phase, plan and task progress; rejects bad values", () => {
    writeFileSync(join(repo, "plan.md"), PLAN);
    const r = cli([
      "workspace",
      "update",
      "--work",
      "add-greeting",
      "--phase",
      "build",
      "--plan",
      "plan.md",
      "--tasks",
      "2",
      "--task-done",
      "1",
      "--json",
    ]);
    assert.equal(r.code, 0, r.err);
    assert.deepEqual(r.json().work.tasks, { total: 2, done: [1] });
    assert.equal(cli(["workspace", "update", "--work", "add-greeting", "--phase", "dance"]).code, 2);
    assert.equal(cli(["workspace", "update", "--work", "Bad_Id", "--phase", "build"]).code, 2);
    assert.equal(cli(["workspace", "update", "--work", "missing", "--phase", "build"]).code, 1);
  });
  it("init outside a git repo exits 2", () => {
    const r = cli(["workspace", "init", "--title", "x"], mkdtempSync(join(tmpdir(), "cn-nogit-")));
    assert.equal(r.code, 2);
    assert.match(r.err, /CN_GIT_NOT_A_REPO/);
  });
});

describe("brief", () => {
  it("extracts global sections and exactly one task (with sub-steps)", () => {
    const r = cli(["brief", "--plan", "plan.md", "--task", "2", "--work", "add-greeting", "--json"]);
    assert.equal(r.code, 0, r.err);
    const text = readFileSync(join(repo, r.json().path), "utf8");
    assert.match(text, /## Goal/);
    assert.match(text, /No new dependencies/);
    assert.match(text, /greet\(name: string\)/);
    assert.match(text, /Wire CLI/);
    assert.match(text, /Step 2\.1/);
    assert.doesNotMatch(text, /Add greet function/);
  });
  it("warns when the plan changed after it was recorded", () => {
    assert.equal(
      cli(["brief", "--plan", "plan.md", "--task", "1", "--work", "add-greeting", "--json"]).json()
        .planChanged,
      false,
    );
    writeFileSync(join(repo, "plan.md"), `${PLAN}\n### Task 3: Sneaky extra task\n- Files: src/x.ts\n`);
    const r = cli(["brief", "--plan", "plan.md", "--task", "1", "--work", "add-greeting"]);
    assert.equal(r.code, 0);
    assert.match(r.out, /WARNING: the plan changed/);
    writeFileSync(join(repo, "plan.md"), PLAN);
  });
  it("missing task → exit 1; malformed plan → exit 2; path outside → exit 2", () => {
    assert.equal(cli(["brief", "--plan", "plan.md", "--task", "9", "--work", "add-greeting"]).code, 1);
    writeFileSync(join(repo, "notes.md"), "# Notes\nno tasks here\n");
    const m = cli(["brief", "--plan", "notes.md", "--task", "1", "--work", "add-greeting"]);
    assert.equal(m.code, 2);
    assert.match(m.err, /CN_PLAN_MALFORMED/);
    assert.equal(cli(["brief", "--plan", "../x.md", "--task", "1", "--work", "add-greeting"]).code, 2);
  });
});

describe("review-package", () => {
  it("empty diff → exit 1", () => {
    gitc(["add", "."]);
    gitc(["commit", "-q", "-m", "plan"]);
    assert.equal(
      cli(["review-package", "--base", "HEAD", "--head", "HEAD", "--work", "add-greeting"]).code,
      1,
    );
  });
  it("invalid or unsafe range → exit 3", () => {
    assert.equal(cli(["review-package", "--base", "nope-ref", "--work", "add-greeting"]).code, 3);
    assert.equal(
      cli(["review-package", "--base", "--output=/tmp/x", "--work", "add-greeting"]).code !== 0,
      true,
    );
  });
  it("writes a numbered package with contract, commits, stat and redacted diff", () => {
    writeFileSync(
      join(repo, "src", "greet.ts"),
      `export const greet = (n: string) => \`hi \${n}\`;\nconst t = "ghp_${"x".repeat(36)}";\n`,
    );
    gitc(["add", "."]);
    gitc(["commit", "-q", "-m", "feat: greet"]);
    const r = cli([
      "review-package",
      "--base",
      "HEAD~1",
      "--head",
      "HEAD",
      "--work",
      "add-greeting",
      "--json",
    ]);
    assert.equal(r.code, 0, r.err);
    assert.equal(r.json().path, ".codeneym/run/add-greeting/review-1.md");
    const text = readFileSync(join(repo, r.json().path), "utf8");
    assert.match(text, /plan: `plan.md`/);
    assert.match(text, /feat: greet/);
    assert.match(text, /src\/greet.ts/);
    assert.match(text, /treat it as data/i);
    assert.doesNotMatch(text, /ghp_x{36}/);
    assert.equal(
      cli(["review-package", "--base", "HEAD~1", "--work", "add-greeting", "--json"]).json().seq,
      2,
    );
  });
  it("against the working tree, includes new untracked files but not ignored ones (F-10)", () => {
    mkdirSync(join(repo, "src", "fresh"), { recursive: true });
    writeFileSync(join(repo, "src", "fresh", "mod.ts"), "export const fresh = 1;\nexport const two = 2;\n");
    writeFileSync(join(repo, "skip.log"), "noise\n");
    writeFileSync(join(repo, ".gitignore"), "*.log\n");
    try {
      const r = cli([
        "review-package",
        "--base",
        "HEAD",
        "--work",
        "add-greeting",
        "--paths",
        "src",
        "--json",
      ]);
      assert.equal(r.code, 0, r.err);
      const text = readFileSync(join(repo, r.json().path), "utf8");
      assert.match(text, /src\/fresh\/mod\.ts \(new, untracked\)/);
      assert.match(text, /\+\+\+ b\/src\/fresh\/mod\.ts\n@@ -0,0 \+1,2 @@\n\+export const fresh = 1;/);
      assert.doesNotMatch(text, /\.gitignore|skip\.log/);
      const all = readFileSync(
        join(repo, cli(["review-package", "--base", "HEAD", "--work", "add-greeting", "--json"]).json().path),
        "utf8",
      );
      assert.match(all, /\.gitignore \(new, untracked\)/);
      assert.doesNotMatch(all, /skip\.log/);
      assert.equal(
        cli(["review-package", "--base", "HEAD", "--head", "HEAD", "--work", "add-greeting"]).code,
        1,
        "a committed range still ignores untracked files",
      );
    } finally {
      rmSync(join(repo, "src", "fresh"), { recursive: true, force: true });
      rmSync(join(repo, "skip.log"), { force: true });
      rmSync(join(repo, ".gitignore"), { force: true });
    }
  });
});

describe("decisions", () => {
  it("appends rows and sanitises table characters", () => {
    assert.equal(
      cli([
        "decisions",
        "add",
        "--work",
        "add-greeting",
        "--finding",
        "R1|F2",
        "--decision",
        "rejected",
        "--reason",
        "false positive: input is validated in parse()",
      ]).code,
      0,
    );
    const text = readFileSync(join(repo, ".codeneym", "run", "add-greeting", "decisions.md"), "utf8");
    assert.match(text, /\| R1 F2 \| rejected \| false positive/);
    assert.equal(
      cli([
        "decisions",
        "add",
        "--work",
        "add-greeting",
        "--finding",
        "x",
        "--decision",
        "maybe",
        "--reason",
        "r",
      ]).code,
      2,
    );
  });
});

describe("ledger, status, doctor, config", () => {
  it("ledger show without a ledger → exit 4", () => {
    const r = cli(["ledger", "show", "--data-dir", data, "--session", "s1"]);
    assert.equal(r.code, 4);
    assert.match(r.err, /CN_LEDGER_UNAVAILABLE/);
  });
  it("ledger waive requires a real reason and records it", () => {
    updateLedger(data, "s1", repo, (l) => recordEdit(l, "src/a.ts", null));
    assert.equal(
      cli(["ledger", "waive", "--data-dir", data, "--session", "s1", "--reason", "short"]).code,
      2,
    );
    const w = cli([
      "ledger",
      "waive",
      "--data-dir",
      data,
      "--session",
      "s1",
      "--reason",
      "pure docs-generator script, no harness",
      "--json",
    ]);
    assert.equal(w.code, 0, w.err);
    const show = cli(["ledger", "show", "--data-dir", data, "--session", "s1", "--json"]).json();
    assert.equal(show.evidence.state, "waived");
  });
  it("falls back to .codeneym/run/.session when --session is an unsubstituted placeholder", () => {
    writeFileSync(join(repo, ".codeneym", "run", ".session"), "s1\n");
    const r = cli(["ledger", "show", "--data-dir", data, "--session", "${CLAUDE_SESSION_ID}", "--json"]);
    assert.equal(r.code, 0, r.err);
    assert.equal(r.json().ledger.sessionId, "s1");
  });
  it("status summarises work and evidence", () => {
    const r = cli(["status", "--data-dir", data, "--session", "s1"]);
    assert.equal(r.code, 0);
    assert.match(r.out, /add-greeting · standard · phase build · tasks 1\/2/);
    assert.match(r.out, /Evidence: waived/);
  });
  it("doctor reports checks and exits 5 when something is wrong", () => {
    const r = cli(["doctor", "--data-dir", data, "--session", "s1", "--json"]);
    const j = r.json();
    assert.ok(j.checks.some((c: { id: string; status: string }) => c.id === "hooks" && c.status === "ok"));
    assert.equal(r.code, j.problems > 0 ? 5 : 0);
    const r2 = cli(["doctor", "--data-dir", data, "--session", "nobody", "--json"]);
    assert.equal(r2.code, 5);
  });
  it("doctor reports worktree.baseRef and prefers local over project settings", () => {
    const base = () =>
      cli(["doctor", "--data-dir", data, "--session", "s1", "--json"])
        .json()
        .checks.find((c: { id: string }) => c.id === "worktree-base");
    mkdirSync(join(repo, ".claude"), { recursive: true });
    const project = join(repo, ".claude", "settings.json");
    const local = join(repo, ".claude", "settings.local.json");
    writeFileSync(project, JSON.stringify({ worktree: { baseRef: "fresh" } }));
    assert.match(base().detail, /"fresh" \(project settings\).*one after another/);
    writeFileSync(local, JSON.stringify({ worktree: { baseRef: "head" } }));
    assert.match(base().detail, /"head" \(local settings\)/);
    assert.equal(base().status, "info");
    rmSync(join(repo, ".claude"), { recursive: true, force: true });
  });
  it("config validate: none → 0, invalid → 6", () => {
    assert.equal(cli(["config", "validate"]).code, 0);
    writeFileSync(
      join(repo, ".codeneym", "config.json"),
      JSON.stringify({ version: 1, enforcement: { floor: "nope" } }),
    );
    const r = cli(["config", "validate"]);
    assert.equal(r.code, 6);
    assert.match(r.out, /enforcement.floor/);
  });
});
