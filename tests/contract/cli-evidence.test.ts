// CLI: the summary for pull requests, explain, detect, the status line's setting, and proof that a reviewer ran.

import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { describe, it } from "node:test";
import { type Ledger, recordEdit, recordVerify, recordWaiver, updateLedger } from "../../src/lib/ledger.ts";
import { filled } from "./filled.ts";

const CLI = resolve("plugins/codeneym/dist/cli.mjs");
const SID = "sess-ev";
function setup() {
  const dir = mkdtempSync(join(tmpdir(), "cn-ev-"));
  const data = mkdtempSync(join(tmpdir(), "cn-ev-data-"));
  const git = (...a: string[]) => execFileSync("git", a, { cwd: dir, encoding: "utf8" }).trim();
  const put = (p: string, body: string) => {
    mkdirSync(dirname(join(dir, p)), { recursive: true });
    writeFileSync(join(dir, p), body);
  };
  const cli = (...args: string[]) => {
    const r = spawnSync(process.execPath, [CLI, ...args], { cwd: dir, encoding: "utf8" });
    return { code: r.status, out: r.stdout, err: r.stderr };
  };
  git("init", "-q", "-b", "main");
  git("config", "user.email", "test@example.invalid");
  git("config", "user.name", "Test");
  git("config", "core.autocrlf", "false");
  put("src/a.ts", "1\n");
  git("add", ".");
  git("commit", "-qm", "init");
  const at = ["--data-dir", data, "--session", SID];
  const ledger = (f: (l: Ledger) => void) => updateLedger(data, SID, dir, f);
  const run = (runner: string, outcome: "pass" | "fail" = "pass", more = {}) =>
    ledger((l) =>
      recordVerify(l, {
        cmd: runner,
        runner,
        outcome,
        exit: outcome === "pass" ? 0 : 1,
        agentType: null,
        ...more,
      }),
    );
  return { dir, data, git, put, cli, at, ledger, run };
}

describe("ledger summary: evidence for a pull request", () => {
  it("lists what ran on this code, what didn't, and which code it was", () => {
    const s = setup();
    s.ledger((l) => recordEdit(l, "src/a.ts", null));
    s.run("pnpm test", "fail");
    s.ledger((l) => recordEdit(l, "src/a.ts", null));
    s.run("pnpm lint", "pass", { static: true });
    s.run("pnpm test");
    const { code, out } = s.cli("ledger", "summary", ...s.at);
    assert.equal(code, 0);
    assert.match(out, /^## Evidence\n/);
    assert.match(out, new RegExp(`Commit \`${s.git("rev-parse", "--short", "HEAD")}\``));
    assert.match(out, /\| `pnpm test` \| passed \|/);
    assert.match(out, /\| `pnpm lint` \| passed \(doesn't run the code\) \|/);
    assert.doesNotMatch(out, /failed/, "a result of older code isn't evidence");
    assert.match(out, /Recorded by codeneym from the exit codes/);
  });
  it("says plainly that something isn't verified", () => {
    const s = setup();
    s.ledger((l) => recordEdit(l, "src/a.ts", null));
    assert.match(s.cli("ledger", "summary", ...s.at).out, /\*\*Not verified\*\*: 1 code edit/);
    s.run("pnpm test", "fail");
    assert.match(s.cli("ledger", "summary", ...s.at).out, /\*\*Not verified\*\*: `pnpm test` failed/);
    s.ledger((l) => recordEdit(l, "src/a.ts", null));
    s.ledger((l) => recordWaiver(l, "needs | hardware we do not have"));
    assert.match(
      s.cli("ledger", "summary", ...s.at).out,
      /\*\*Not verified, waived\*\*: needs \\\| hardware/,
    );
  });
  it("mentions uncommitted files, and a review of exactly this diff", () => {
    const s = setup();
    s.ledger((l) => recordEdit(l, "src/a.ts", null));
    s.run("pnpm test");
    s.put("src/a.ts", "2\n");
    assert.match(s.cli("ledger", "summary", ...s.at).out, /1 file isn't committed/);
    assert.equal(s.cli("workspace", "init", "--title", "w", "--work", "w").code, 0);
    assert.equal(s.cli("run", "init", "--work", "w", "--level", "2", "--playbook", "feature").code, 0);
    const review = () => s.cli("ledger", "summary", ...s.at, "--work", "w", "--base", "HEAD").out;
    assert.match(review(), /Review: none recorded for this diff/);
    s.cli(
      "verdict",
      "add",
      "--work",
      "w",
      "--kind",
      "review",
      "--result",
      "approve",
      "--base",
      "HEAD",
      "--by",
      "codeneym:reviewer",
    );
    assert.match(review(), /Review: approved by codeneym:reviewer/);
    s.put("src/a.ts", "3\n");
    assert.match(review(), /Review: none recorded for this diff/);
  });
});

describe("explain, detect and statusline", () => {
  it("explain gives the reason, and exit 1 when it doesn't count", () => {
    const s = setup();
    assert.deepEqual(
      [s.cli("explain", "--command", "pnpm test").code, s.cli("explain", "--command", "ls").code],
      [0, 1],
    );
    assert.match(s.cli("explain", "--command", "pnpm test | tail").out, /piped/);
  });
  it("config detect prints a valid config and writes nothing", () => {
    const s = setup();
    s.put("package.json", JSON.stringify({ scripts: { test: "x", lint: "y" } }));
    const r = s.cli("config", "detect");
    assert.equal(r.code, 0);
    const text = r.out.slice(r.out.indexOf("{"), r.out.lastIndexOf("}") + 1);
    assert.deepEqual(JSON.parse(text), { version: 1, verify: { commands: ["npm test", "npm run lint"] } });
    assert.equal(s.git("status", "--porcelain", "--", ".codeneym"), "");
    assert.equal(setup().cli("config", "detect").code, 1);
  });
  it("config detect keeps what an existing config says", () => {
    const s = setup();
    s.put("package.json", JSON.stringify({ scripts: { test: "x" } }));
    s.put(".codeneym/config.json", JSON.stringify({ version: 1, enforcement: { floor: "enforce" } }));
    assert.match(s.cli("config", "detect").out, /"floor": "enforce"/);
    s.put(".codeneym/config.json", JSON.stringify({ version: 1, verify: { commands: ["make ci"] } }));
    assert.match(s.cli("config", "detect").out, /already names.*make ci/);
  });
  it("statusline prints the setting for the user to add", () => {
    const s = setup();
    const r = s.cli("statusline", "--data-dir", s.data);
    assert.equal(r.code, 0);
    const text = r.out.slice(r.out.indexOf("{"), r.out.lastIndexOf("}") + 1);
    const { command, type } = JSON.parse(text).statusLine;
    assert.equal(type, "command");
    assert.ok(
      command.startsWith('node "') && command.endsWith('/statusline.mjs"') && !command.includes("\\"),
    );
  });
});

describe("a review counts only if a reviewer ran", () => {
  function task() {
    const s = setup();
    const w = ["--work", "w"];
    s.cli("workspace", "init", "--title", "w", ...w);
    s.cli("run", "init", ...w, "--level", "3", "--playbook", "feature");
    s.cli(
      "task",
      "new",
      ...w,
      "--id",
      "T1",
      "--title",
      "T1",
      "--files",
      "src/a.ts",
      "--objective",
      "Change it.",
    );
    const p = join(s.dir, ".codeneym/run/w/task-T1.md");
    writeFileSync(p, filled(readFileSync(p, "utf8")));
    s.ledger((l) => {
      l.agents = [];
    });
    assert.equal(s.cli("task", "dispatch", ...w, "--id", "T1", ...s.at).code, 0);
    s.put("src/a.ts", "2\n");
    s.put(
      ".codeneym/run/w/task-T1-result.md",
      "---\nschema: codeneym.result/1\ntask: T1\nstatus: IMPLEMENTED_NOT_VERIFIED\nagent: codeneym:implementer\nfiles_changed: [src/a.ts]\n---\n\n## Summary\nDone.\n\n## Evidence\n- green: ok\n",
    );
    assert.equal(s.cli("task", "collect", ...w, "--id", "T1").code, 0);
    s.ledger((l) => recordEdit(l, "src/a.ts", null));
    s.run("pnpm test");
    const review = (by: string, ...more: string[]) =>
      s.cli(
        "verdict",
        "add",
        ...w,
        "--kind",
        "review",
        "--result",
        "approve",
        "--base",
        "HEAD",
        "--by",
        by,
        "--task",
        "T1",
        ...more,
      );
    const verify = () => s.cli("task", "set-status", ...w, "--id", "T1", "--status", "VERIFIED", ...s.at);
    const ran = (type: string) =>
      s.ledger((l) => {
        l.agents!.push({ type, gen: l.gen, at: new Date().toISOString() });
      });
    return { ...s, w, review, verify, ran };
  }
  it("an approval by an agent that never ran is refused", () => {
    const t = task();
    assert.match(t.review("codeneym:reviewer", ...t.at).out, /doesn't count.*no codeneym:reviewer finished/);
    const r = t.verify();
    assert.equal(r.code, 8);
    assert.match(r.err, /^CN_TASK_REVIEW_REQUIRED.*no codeneym:reviewer finished/);
    t.ran("codeneym:reviewer");
    assert.doesNotMatch(t.review("codeneym:reviewer", ...t.at).out, /doesn't count/);
    assert.equal(t.verify().code, 0);
  });
  it("another agent's run doesn't stand in for it", () => {
    const t = task();
    t.ran("codeneym:implementer");
    t.review("codeneym:reviewer", ...t.at);
    assert.equal(t.verify().code, 8);
  });
  it("leaving out the record's address doesn't get around that", () => {
    const t = task();
    t.review("codeneym:reviewer");
    assert.equal(t.verify().code, 8);
  });
  it("where the record can't know it, the review counts but is called unconfirmed", () => {
    for (const by of ["Dana", "review-lenses", "codeneym:reviewer"]) {
      const t = task();
      // A plugin version, or a session, whose hooks didn't record agents.
      if (by === "codeneym:reviewer")
        t.ledger((l) => {
          delete l.agents;
        });
      t.review(by, ...t.at);
      const r = t.verify();
      assert.equal(r.code, 0, `${by}: ${r.err}`);
      assert.match(r.out, /The record can't confirm that/);
    }
  });
  it("verdict check doesn't take it for a review either", () => {
    const t = task();
    t.cli(
      "verdict",
      "add",
      ...t.w,
      "--kind",
      "review",
      "--result",
      "approve",
      "--base",
      "HEAD",
      "--by",
      "codeneym:reviewer",
      ...t.at,
    );
    assert.equal(t.cli("verdict", "check", ...t.w, "--base", "HEAD").code, 7);
  });
});

describe("autopilot's scope at each iteration", () => {
  it("files changed outside it, by any means, stop the run", () => {
    const s = setup();
    const w = ["--work", "w"];
    s.put("lib/b.ts", "1\n");
    s.git("add", ".");
    s.git("commit", "-qm", "b");
    s.put("notes.txt", "mine, from before\n");
    s.cli("workspace", "init", "--title", "w", ...w);
    s.cli("run", "init", ...w, "--level", "4", "--playbook", "autonomous-run");
    s.put(
      ".codeneym/run/w/autonomy.json",
      JSON.stringify({
        goal: "finish it",
        predicate: { type: "tasks-verified" },
        scope: ["src/**"],
        limits: { max_iterations: 9, max_consecutive_failures: 3, deadline: null },
        ceiling: { commits: "none", push: false, install: false, network: false },
        stop_conditions: [],
      }),
    );
    assert.equal(s.cli("run", "autonomy", "set", ...w, "--file", ".codeneym/run/w/autonomy.json").code, 0);
    assert.equal(s.cli("run", "autonomy", "arm", ...w).code, 0);
    const tick = () => s.cli("run", "autonomy", "tick", ...w, "--outcome", "pass").out;
    s.put("src/a.ts", "2\n");
    assert.match(tick(), /^Continue/);
    s.put("lib/b.ts", "2\n");
    assert.match(tick(), /^STOP: changed outside the scope: lib\/b\.ts/);
    assert.match(tick(), /^STOP|not armed/);
  });
});
