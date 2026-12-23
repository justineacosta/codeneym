// CLI contract tests for reviews that went stale, files git doesn't track yet, and folder ownership.
// Each test gets its own repository, because they depend on the exact state of the working tree.

import assert from "node:assert/strict";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, it } from "node:test";
import { recordEdit, recordVerify, updateLedger } from "../../src/lib/ledger.ts";
import { filled } from "./filled.ts";

const CLI = resolve("plugins/codeneym/dist/cli.mjs");
const SID = "sess-guards";
const W = ["--work", "w"];

function setup() {
  // Every test works through a second name of the folder, as on macOS (/tmp) and with Windows short names.
  const base = mkdtempSync(join(tmpdir(), "cn-guards-"));
  const dir = join(base, "alias");
  mkdirSync(join(base, "real"));
  symlinkSync(join(base, "real"), dir, "junction");
  const data = mkdtempSync(join(tmpdir(), "cn-guards-data-"));
  const git = (...a: string[]) => execFileSync("git", a, { cwd: dir, encoding: "utf8" }).trim();
  const put = (p: string, body: string) => {
    mkdirSync(join(dir, p, ".."), { recursive: true });
    writeFileSync(join(dir, p), body);
  };
  const cli = (...args: string[]) => {
    const r = spawnSync(process.execPath, [CLI, ...args], { cwd: dir, encoding: "utf8" });
    if (args[0] === "task" && args[1] === "new" && r.status === 0) {
      const contract = join(dir, `.codeneym/run/w/task-${args[args.indexOf("--id") + 1]}.md`);
      writeFileSync(contract, filled(readFileSync(contract, "utf8")));
    }
    return { code: r.status, out: r.stdout, err: r.stderr };
  };
  git("init", "-q", "-b", "main");
  git("config", "user.email", "test@example.invalid");
  git("config", "user.name", "Test");
  git("config", "core.autocrlf", "false");
  put("src/a.ts", "export const a = 1;\n");
  git("add", ".");
  git("commit", "-q", "-m", "init");
  assert.equal(cli("workspace", "init", "--title", "w", ...W).code, 0);
  assert.equal(cli("run", "init", ...W, "--level", "3", "--playbook", "feature").code, 0);
  const verdict = (result: string, by = "codeneym:reviewer", ...more: string[]) =>
    cli(
      "verdict",
      "add",
      ...W,
      "--kind",
      "review",
      "--result",
      result,
      "--base",
      "HEAD",
      "--by",
      by,
      ...more,
    );
  return { dir, data, git, put, cli, verdict };
}

describe("VERIFIED follows the latest independent verdict", () => {
  function implemented() {
    const s = setup();
    assert.equal(s.cli("task", "new", ...W, "--id", "T1", "--title", "t", "--files", "src/a.ts").code, 0);
    assert.equal(s.cli("task", "dispatch", ...W, "--id", "T1").code, 0);
    s.put("src/a.ts", "export const a = 2;\n");
    s.put(
      ".codeneym/run/w/task-T1-result.md",
      "---\nschema: codeneym.result/1\ntask: T1\nstatus: IMPLEMENTED_NOT_VERIFIED\nagent: codeneym:implementer\nfiles_changed: [src/a.ts]\n---\n\n## Summary\nx\n\n## Evidence\n- green\n",
    );
    assert.equal(s.cli("task", "collect", ...W, "--id", "T1").code, 0);
    updateLedger(s.data, SID, s.dir, (l) => {
      recordEdit(l, "src/a.ts", null);
      recordVerify(l, { cmd: "pnpm test", runner: "pnpm test", outcome: "pass", exit: 0, agentType: null });
    });
    const verified = () =>
      s.cli(
        "task",
        "set-status",
        ...W,
        "--id",
        "T1",
        "--status",
        "VERIFIED",
        "--data-dir",
        s.data,
        "--session",
        SID,
      );
    const review = (result: string, by?: string) =>
      assert.equal(s.verdict(result, by, "--task", "T1").code, 0);
    return { verified, review };
  }
  for (const later of ["changes", "reject"])
    it(`a later "${later}" overrides an approval until a new one`, () => {
      const { verified, review } = implemented();
      review("approve");
      review(later);
      const r = verified();
      assert.equal(r.code, 8);
      assert.match(r.err, /^CN_TASK_REVIEW_REQUIRED/);
      assert.match(r.err, new RegExp(`latest verdict is ${later} by codeneym:reviewer`));
      review("approve");
      assert.equal(verified().code, 0);
    });
  it("the author's own later verdict doesn't undo an independent approval", () => {
    const { verified, review } = implemented();
    review("approve");
    review("changes", "codeneym:implementer");
    assert.equal(verified().code, 0);
  });
});

describe("files git doesn't track yet", () => {
  it("a verdict goes stale when a new file changes, and survives committing it", () => {
    const { put, git, cli, verdict } = setup();
    git("add", ".codeneym/.gitignore");
    git("commit", "-q", "-m", "codeneym");
    const check = (...more: string[]) => cli("verdict", "check", ...W, ...more).code;
    put("src/new.ts", "export const safe = true;\n");
    assert.equal(verdict("approve").code, 0, "a change made only of new files can be reviewed");
    assert.equal(check("--base", "HEAD"), 0);
    assert.equal(git("status", "--porcelain"), "?? src/new.ts", "the user's own index is untouched");
    put("src/new.ts", "export const safe = false;\n");
    assert.equal(check("--base", "HEAD"), 7);
    put("src/new.ts", "export const safe = true;\n");
    git("add", ".");
    git("commit", "-q", "-m", "feat");
    assert.equal(check("--base", "HEAD~1", "--head", "HEAD"), 0);
  });
  it("check-bar sees a skip in a new test file, but not in ignored files or a committed range", () => {
    const { put, cli } = setup();
    put(".gitignore", "ignored/\n");
    put("ignored/x.test.ts", "it.skip('x', () => {});\n");
    assert.equal(cli("check-bar", "--base", "HEAD").code, 0);
    put("tests/new.test.ts", "it.skip('x', () => {});\n");
    const r = cli("check-bar", "--base", "HEAD");
    assert.equal(r.code, 7);
    assert.match(r.out, /skip\s+tests\/new\.test\.ts:1/);
    assert.equal(cli("check-bar", "--base", "HEAD", "--head", "HEAD").code, 0);
  });
});

describe("an approval covers the task's files as they were reviewed", () => {
  function reviewed(files = "src/a.ts") {
    const s = setup();
    assert.equal(
      s.cli(
        "task",
        "new",
        ...W,
        "--id",
        "T1",
        "--title",
        "t",
        ...(files ? ["--files", files] : ["--owner", "main"]),
      ).code,
      0,
    );
    s.put("src/fresh.ts", "export const f = 1;\n");
    assert.equal(s.cli("task", "dispatch", ...W, "--id", "T1").code, 0);
    s.put("src/a.ts", "export const a = 2;\n");
    s.put(
      ".codeneym/run/w/task-T1-result.md",
      "---\nschema: codeneym.result/1\ntask: T1\nstatus: IMPLEMENTED_NOT_VERIFIED\nagent: codeneym:implementer\nfiles_changed: [src/a.ts]\n---\n\n## Summary\nx\n\n## Evidence\n- green\n",
    );
    assert.equal(s.cli("task", "collect", ...W, "--id", "T1").code, 0);
    assert.equal(s.verdict("approve", undefined, "--task", "T1").code, 0);
    const verify = () => {
      updateLedger(s.data, SID, s.dir, (l) => {
        recordEdit(l, "src/a.ts", null);
        recordVerify(l, { cmd: "pnpm test", runner: "pnpm test", outcome: "pass", exit: 0, agentType: null });
      });
      return s.cli(
        "task",
        "set-status",
        ...W,
        "--id",
        "T1",
        "--status",
        "VERIFIED",
        "--data-dir",
        s.data,
        "--session",
        SID,
      );
    };
    return { ...s, verify };
  }
  it("refuses once a file the task owns changed", () => {
    const { put, verify } = reviewed();
    put("src/a.ts", "export const a = 3;\n");
    const r = verify();
    assert.equal(r.code, 8);
    assert.match(r.err, /^CN_TASK_REVIEW_REQUIRED.*changed since/);
  });
  it("counts new files in an owned folder", () => {
    const { put, verify } = reviewed("src/");
    put("src/fresh.ts", "export const f = 2;\n");
    assert.equal(verify().code, 8);
  });
  it("accepts edits elsewhere, and committing the reviewed code", () => {
    const { put, git, verify } = reviewed();
    put("src/other.ts", "export const o = 1;\n");
    git("add", ".");
    git("commit", "-q", "-m", "feat");
    assert.equal(verify().code, 0);
  });
  it("compares everything when the task declares no files", () => {
    const { put, verify } = reviewed("");
    put("src/other.ts", "export const o = 1;\n");
    assert.equal(verify().code, 8);
  });
});

describe("parallel dispatch", () => {
  const parallel = () => {
    const s = setup();
    assert.equal(
      s.cli(
        "run",
        "throughput",
        ...W,
        "--blocking",
        "none",
        "--streams",
        "2",
        "--shared",
        "none",
        "--worth",
        "yes",
      ).code,
      0,
    );
    const add = (id: string, ...more: string[]) =>
      s.cli("task", "new", ...W, "--id", id, "--title", id, "--isolation", "worktree", ...more);
    const start = (id: string) => s.cli("task", "dispatch", ...W, "--id", id);
    return { ...s, add, start };
  };
  it("two overlapping tasks started at the same moment: exactly one is accepted", async () => {
    for (let i = 0; i < 3; i++) {
      const { dir, add } = parallel();
      for (const id of ["T1", "T2"]) assert.equal(add(id, "--files", "src/a.ts").code, 0);
      const codes = await Promise.all(
        ["T1", "T2"].map(
          (id) =>
            new Promise<number | null>((ok) => {
              spawn(process.execPath, [CLI, "task", "dispatch", ...W, "--id", id], {
                cwd: dir,
                stdio: "ignore",
              }).on("exit", ok);
            }),
        ),
      );
      assert.deepEqual(codes.sort(), [0, 8]);
    }
  });
  it("an implementer without files isn't started, and one from an older run blocks others", () => {
    const { put, dir, add, start } = parallel();
    add("T1", "--files", "src/a.ts");
    add("T2", "--files", "src/b.ts");
    add("T3");
    const r = start("T3");
    assert.equal(r.code, 9);
    assert.match(r.err, /^CN_TASK_INVALID.*files_owned is empty/);
    assert.equal(start("T1").code, 0);
    const file = ".codeneym/run/w/run.json";
    const run = JSON.parse(readFileSync(join(dir, file), "utf8"));
    run.tasks.T1.files_owned = [];
    put(file, JSON.stringify(run));
    assert.match(start("T2").err, /^CN_TASK_OVERLAP.*T1.*no files_owned/);
  });
  it("arena candidates may share files with each other, not with other tasks", () => {
    const { dir, add, start } = parallel();
    assert.equal(add("T1", "--files", "src/a.ts", "--arena", "cache").code, 0);
    assert.equal(add("T2", "--files", "src/a.ts", "--arena", "cache").code, 0);
    assert.equal(add("T3", "--files", "src/a.ts").code, 0);
    assert.equal(add("T4", "--arena", "Bad Name").code, 2);
    assert.match(readFileSync(join(dir, ".codeneym/run/w/task-T1.md"), "utf8"), /^arena: cache$/m);
    assert.equal(start("T1").code, 0);
    assert.equal(start("T2").code, 0);
    assert.match(start("T3").err, /^CN_TASK_OVERLAP/);
  });
  it("arena candidates need the project to allow arenas", () => {
    const { put, add } = parallel();
    put(".codeneym/config.json", JSON.stringify({ version: 1, orchestration: { arena: "off" } }));
    const r = add("T1", "--files", "src/a.ts", "--arena", "cache");
    assert.equal(r.code, 8);
    assert.match(r.err, /^CN_POLICY_DISABLED/);
    // Switched off after the contracts were written: the normal overlap rule applies again.
    const late = parallel();
    for (const id of ["T1", "T2"]) late.add(id, "--files", "src/a.ts", "--arena", "cache");
    late.put(".codeneym/config.json", JSON.stringify({ version: 1, orchestration: { arena: "off" } }));
    assert.equal(late.start("T1").code, 0);
    assert.match(late.start("T2").err, /^CN_TASK_OVERLAP/);
  });
});

describe("limits that stick", () => {
  it("deferring a task doesn't give it new attempts", () => {
    const { cli } = setup();
    const t = (...a: string[]) => cli("task", ...a, ...W, "--id", "T1");
    assert.equal(t("new", "--title", "t", "--files", "src/a.ts").code, 0);
    const set = (s: string) => assert.equal(t("set-status", "--status", s, "--reason", "why not").code, 0, s);
    for (let i = 0; i < 3; i++) {
      assert.equal(t("dispatch").code, 0);
      set("FAILED");
      set("DEFERRED");
      set("NOT_STARTED");
    }
    const r = t("dispatch");
    assert.equal(r.code, 8);
    assert.match(r.err, /^CN_TASK_ATTEMPTS/);
  });
  it("a declined action with a comma stays one entry, also after the CLI rewrites the contract", () => {
    const { dir, cli } = setup();
    assert.equal(cli("run", "decline", ...W, "--action", 'push, then "tag" it').code, 0);
    assert.equal(cli("task", "new", ...W, "--id", "T1", "--title", "t", "--files", "src/a.ts").code, 0);
    assert.equal(cli("task", "dispatch", ...W, "--id", "T1").code, 0);
    assert.match(
      readFileSync(join(dir, ".codeneym/run/w/task-T1.md"), "utf8"),
      /^approval_required: \["push, then \\"tag\\" it"\]$/m,
    );
  });
});

describe("project settings the CLI shows and applies", () => {
  it("verify.required all: VERIFIED waits for every configured command", () => {
    const { dir, data, put, cli } = setup();
    put(
      ".codeneym/config.json",
      JSON.stringify({ version: 1, verify: { commands: ["pnpm test", "pnpm lint"], required: "all" } }),
    );
    const pass = (runner: string) =>
      updateLedger(data, SID, dir, (l) =>
        recordVerify(l, { cmd: runner, runner, outcome: "pass", exit: 0, agentType: null }),
      );
    updateLedger(data, SID, dir, (l) => recordEdit(l, "src/a.ts", null));
    pass("pnpm test");
    const show = () => cli("ledger", "show", "--data-dir", data, "--session", SID).out;
    assert.match(show(), /Evidence: unverified.*\n.*Not run yet on this code: pnpm lint/);
    assert.match(cli("status", "--data-dir", data, "--session", SID).out, /Evidence: unverified/);
    pass("pnpm lint");
    assert.match(show(), /Evidence: verified/);
  });
  it("status lists the minimum tracks", () => {
    const { put, cli } = setup();
    put(
      ".codeneym/config.json",
      JSON.stringify({
        version: 1,
        tracks: { minimum: [{ paths: ["src/billing/**", "src/pay/**"], track: "full" }] },
      }),
    );
    assert.match(cli("status").out, /Minimum tracks: src\/billing\/\*\*, src\/pay\/\*\* → full/);
  });
});

describe("folder ownership", () => {
  it("refuses to dispatch a file inside a folder another task owns", () => {
    const { cli } = setup();
    assert.equal(
      cli(
        "run",
        "throughput",
        ...W,
        "--blocking",
        "none",
        "--streams",
        "2",
        "--shared",
        "none",
        "--worth",
        "yes",
      ).code,
      0,
    );
    for (const [id, files] of [
      ["T1", "src/auth/"],
      ["T2", "src/auth/login.ts"],
    ] as const)
      assert.equal(
        cli("task", "new", ...W, "--id", id, "--title", id, "--files", files, "--isolation", "worktree").code,
        0,
      );
    assert.equal(cli("task", "dispatch", ...W, "--id", "T1").code, 0);
    const r = cli("task", "dispatch", ...W, "--id", "T2");
    assert.equal(r.code, 8);
    assert.match(r.err, /^CN_TASK_OVERLAP/);
  });
});

describe("the lead can't approve a task it edited", () => {
  const RESULT = (files = "src/a.ts") =>
    `---\nschema: codeneym.result/1\ntask: T1\nstatus: IMPLEMENTED_NOT_VERIFIED\nagent: codeneym:implementer\nfiles_changed: [${files}]\n---\n\n## Summary\nx\n\n## Evidence\n- green\n`;
  function started(files = "src/a.ts") {
    const s = setup();
    assert.equal(s.cli("task", "new", ...W, "--id", "T1", "--title", "t", "--files", files).code, 0);
    assert.equal(s.cli("task", "dispatch", ...W, "--id", "T1").code, 0);
    const collect = (...more: string[]) => {
      const r = s.cli("task", "collect", ...W, "--id", "T1", ...more);
      assert.equal(r.code, 0, r.err);
    };
    const verified = () => {
      updateLedger(s.data, SID, s.dir, (l) => {
        recordEdit(l, "src/a.ts", null);
        recordVerify(l, { cmd: "t", runner: "t", outcome: "pass", exit: 0, agentType: null });
      });
      const at = ["--data-dir", s.data, "--session", SID];
      return s.cli("task", "set-status", ...W, "--id", "T1", "--status", "VERIFIED", ...at);
    };
    return { ...s, collect, verified };
  }
  const worker = (s: ReturnType<typeof started>) => {
    s.put("src/a.ts", "export const a = 2;\n");
    s.put(".codeneym/run/w/task-T1-result.md", RESULT());
    s.collect();
  };

  it("refuses its approval after an edit, also when a reviewer approved before", () => {
    const s = started();
    worker(s);
    assert.equal(s.verdict("approve", "codeneym:reviewer", "--task", "T1").code, 0);
    s.put("src/a.ts", "export const a = 3;\n");
    const v = s.verdict("approve", "main", "--task", "T1");
    assert.match(v.out, /doesn't count for T1/);
    const r = s.verified();
    assert.equal(r.code, 8);
    assert.match(r.err, /CN_TASK_REVIEW_REQUIRED[\s\S]*changed after the worker's result was collected/);
    // Someone else's review of the edited files settles it.
    assert.doesNotMatch(s.verdict("approve", "codeneym:reviewer", "--task", "T1").out, /doesn't count/);
    assert.equal(s.verified().code, 0);
  });
  it("sees a new file in a folder the task owns", () => {
    const s = started("src/**");
    worker(s);
    s.put("src/extra.test.ts", "// by the lead\n");
    s.verdict("approve", "main", "--task", "T1");
    assert.equal(s.verified().code, 8);
  });
  it("still counts when the lead left the files alone, edited others, or undid its edit", () => {
    const s = started();
    worker(s);
    s.put("src/other.ts", "export {};\n");
    s.put("src/a.ts", "export const a = 3;\n");
    s.put("src/a.ts", "export const a = 2;\n");
    assert.doesNotMatch(s.verdict("approve", "main", "--task", "T1").out, /doesn't count/);
    assert.equal(s.verified().code, 0);
  });
  it("bringing a worker's files over from its worktree isn't an edit; changing them is", () => {
    const s = started();
    const wt = join(s.dir, ".claude", "worktrees", "w1");
    s.git("worktree", "add", "-q", wt);
    mkdirSync(join(wt, ".codeneym/run/w"), { recursive: true });
    writeFileSync(join(wt, ".codeneym/run/w/task-T1-result.md"), RESULT());
    writeFileSync(join(wt, "src/a.ts"), "export const a = 2;\n");
    s.collect("--from", wt);
    s.put("src/a.ts", "export const a = 2;\n");
    s.verdict("approve", "main", "--task", "T1");
    assert.equal(s.verified().code, 0);
  });
  it("the lead's own rejection still counts after an edit", () => {
    const s = started();
    worker(s);
    s.put("src/a.ts", "export const a = 3;\n");
    s.verdict("approve", "codeneym:reviewer", "--task", "T1");
    s.verdict("changes", "main", "--task", "T1");
    assert.match(s.verified().err, /latest verdict is changes by main/);
  });
  it("a new attempt starts clean", () => {
    const s = started();
    worker(s);
    s.put("src/a.ts", "export const a = 3;\n");
    s.cli("task", "set-status", ...W, "--id", "T1", "--status", "FAILED", "--reason", "retry");
    assert.equal(s.cli("task", "dispatch", ...W, "--id", "T1").code, 0);
    s.put("src/a.ts", "export const a = 4;\n");
    s.put(".codeneym/run/w/task-T1-result.md", RESULT());
    s.collect();
    s.verdict("approve", "main", "--task", "T1");
    assert.equal(s.verified().code, 0);
  });
});
