// Edits made through the shell (cat >, sed -i, scripts) must count like edits made with the edit
// tools: found live, where Claude often writes files with a heredoc (F-12 in docs/archive/evals).

import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, it } from "node:test";
import { handleChange } from "../../src/hooks/change-tracker.ts";
import { makeContext } from "../../src/hooks/common.ts";
import { handleEvidence } from "../../src/hooks/evidence-recorder.ts";
import { handleSessionStart } from "../../src/hooks/session-digest.ts";
import { handleStop } from "../../src/hooks/stop-gate.ts";
import type { HookInput } from "../../src/lib/hook-io.ts";
import { evidence, readLedger } from "../../src/lib/ledger.ts";

let project: string;
let data: string;
const SID = "shell-1";
const git = (...a: string[]) =>
  execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.invalid", ...a], {
    cwd: project,
    stdio: "pipe",
  });
const put = (file: string, body: string) => {
  mkdirSync(join(project, file, ".."), { recursive: true });
  writeFileSync(join(project, file), body);
};
const input = (extra: Partial<HookInput>): HookInput => ({ session_id: SID, cwd: project, ...extra });
const ctx = (i: HookInput) =>
  makeContext(i, "test", { CLAUDE_PLUGIN_DATA: data, CLAUDE_PROJECT_DIR: project });
const start = (source = "startup") => {
  const i = input({ hook_event_name: "SessionStart", source });
  handleSessionStart(i, ctx(i));
};
const bash = (command: string, exit = 0, ms?: number) => {
  const i = input({
    tool_name: "Bash",
    tool_input: { command },
    ...(ms === undefined ? {} : { duration_ms: ms }),
    ...(exit ? { error: `Exit code ${exit}\nFAIL` } : { tool_response: { stdout: "", interrupted: false } }),
  });
  handleEvidence(exit ? "fail" : "pass", i, ctx(i));
};
/** A shell command that changes a file: the change is on disk before the hook runs. */
const shellEdit = (file: string, body: string) => {
  put(file, body);
  bash(`cat > ${file} <<'EOF'`);
};
const toolEdit = (file: string, body: string) => {
  put(file, body);
  const i = input({ tool_name: "Edit", tool_input: { file_path: join(project, file) } });
  handleChange(i, ctx(i));
};
const stop = () => {
  const i = input({ hook_event_name: "Stop", stop_hook_active: false });
  return handleStop(i, ctx(i)) as { systemMessage?: string } | undefined;
};
const state = () => evidence(readLedger(data, SID)!).state;

beforeEach(() => {
  project = mkdtempSync(join(tmpdir(), "cn-shell-"));
  data = mkdtempSync(join(tmpdir(), "cn-shell-data-"));
  put("src/a.js", "1\n");
  put("README.md", "x\n");
  git("init", "-q", "-b", "main");
  git("add", ".");
  git("commit", "-qm", "base");
  start();
});

describe("edits through the shell", () => {
  it("a shell edit while the tests ran leaves the new code unverified", () => {
    toolEdit("src/a.js", "2\n");
    bash("npm test");
    shellEdit("src/a.js", "3\n");
    bash("npm test", 0, 60_000);
    assert.equal(state(), "unverified");
    bash("npm test");
    assert.equal(state(), "verified");
  });
  it("a shell command that changed nothing doesn't", () => {
    toolEdit("src/a.js", "2\n");
    bash("npm test");
    bash("ls");
    bash("npm test", 0, 60_000);
    assert.equal(state(), "verified");
  });
  it("a shell edit after a passing check makes the evidence stale", () => {
    toolEdit("src/a.js", "2\n");
    bash("npm test");
    assert.equal(state(), "verified");
    assert.equal(stop(), undefined);
    shellEdit("src/a.js", "broken\n");
    assert.match(stop()?.systemMessage ?? "", /1 code edit since the last passing check/);
    assert.equal(state(), "unverified");
  });
  it("work done only through the shell is verified by a check after it, not 'no-changes'", () => {
    shellEdit("test/a.test.js", "red\n");
    bash("npm test", 1);
    assert.equal(state(), "failed");
    shellEdit("src/a.js", "2\n");
    bash("npm test");
    assert.equal(state(), "verified");
    assert.equal(stop(), undefined);
  });
  it("a new file, a deletion and a change that was committed at once all count", () => {
    for (const change of [
      () => shellEdit("src/new.js", "1\n"),
      () => {
        rmSync(join(project, "src/a.js"));
        bash("rm src/a.js");
      },
      () => {
        put("src/new.js", "3\n");
        git("add", ".");
        git("commit", "-qm", "c");
        bash("sed -i s/1/3/ src/new.js && git commit -qam c");
      },
    ]) {
      bash("npm test");
      const before = readLedger(data, SID)!.gen;
      change();
      stop();
      assert.equal(readLedger(data, SID)!.gen, before + 1);
    }
  });
  it("committing verified work, reading files and ignored files change nothing", () => {
    toolEdit("src/a.js", "2\n");
    bash("npm test");
    git("add", ".");
    git("commit", "-qm", "work");
    bash("git commit -qam work");
    bash("cat src/a.js");
    shellEdit("README.md", "docs\n");
    assert.equal(stop(), undefined);
    assert.equal(state(), "verified");
  });
  it("files the check itself writes don't count, and don't hide another check's failure", () => {
    toolEdit("src/a.js", "2\n");
    put("coverage.json", "1");
    bash("npm run lint", 1);
    put("coverage.json", "2");
    bash("npm test");
    assert.equal(state(), "failed");
  });
  it("an edit with the edit tools isn't counted twice", () => {
    toolEdit("src/a.js", "2\n");
    bash("git status");
    stop();
    assert.equal(readLedger(data, SID)!.gen, 1);
  });
  it("the user's own edits count only when a shell command ran since the last look", () => {
    toolEdit("src/a.js", "2\n");
    bash("npm test");
    put("src/a.js", "typed by the user\n");
    assert.equal(stop(), undefined);
  });
  it("resuming keeps the baseline, so an edit before the break still counts", () => {
    bash("npm test");
    shellEdit("src/a.js", "2\n");
    start("compact");
    assert.equal(state(), "unverified");
  });
  it("the command line sees shell edits too", () => {
    toolEdit("src/a.js", "2\n");
    bash("npm test");
    shellEdit("src/a.js", "3\n");
    const r = spawnSync(
      process.execPath,
      ["src/cli/main.ts", "ledger", "show", "--data-dir", data, "--session", SID, "--project", project],
      { encoding: "utf8" },
    );
    assert.match(r.stdout, /Evidence: unverified/, r.stderr);
  });
  it("status sees them too, without waiting for the next check or stop", () => {
    toolEdit("src/a.js", "2\n");
    bash("npm test");
    const status = () =>
      spawnSync(
        process.execPath,
        ["src/cli/main.ts", "status", "--data-dir", data, "--session", SID, "--project", project],
        { encoding: "utf8" },
      ).stdout;
    assert.match(status(), /Evidence: verified/);
    shellEdit("src/a.js", "3\n");
    assert.match(status(), /Evidence: unverified \(1 edit/);
  });
  it("works before the first commit, and with spaces and accents in names", () => {
    rmSync(join(project, ".git"), { recursive: true, force: true });
    rmSync(join(data, "sessions"), { recursive: true, force: true });
    git("init", "-q", "-b", "main");
    start();
    bash("npm test");
    shellEdit("src/un café.js", "2\n");
    stop();
    assert.equal(readLedger(data, SID)!.lastEdit?.path, "src/un café.js");
  });
  it("sees a further change to a file that was already changed, also in a merge conflict", () => {
    git("switch", "-qc", "other");
    put("src/a.js", "o\n");
    git("commit", "-qam", "o");
    git("switch", "-q", "main");
    put("src/a.js", "m\n");
    git("commit", "-qam", "m");
    assert.throws(() => git("merge", "other"));
    bash("npm test");
    shellEdit("src/a.js", "resolved\n");
    stop();
    assert.equal(state(), "unverified");
  });
  it("no repository: edits through the shell stay unseen, and nothing breaks", () => {
    rmSync(join(project, ".git"), { recursive: true, force: true });
    rmSync(join(data, "sessions"), { recursive: true, force: true });
    start();
    toolEdit("src/a.js", "2\n");
    bash("npm test");
    shellEdit("src/a.js", "3\n");
    assert.equal(stop(), undefined);
    assert.equal(state(), "verified");
  });
});
