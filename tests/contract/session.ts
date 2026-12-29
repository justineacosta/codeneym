// A session in a throwaway repository, driven through the bundled hooks as Claude Code starts them.

import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import type { Ledger } from "../../src/lib/ledger.ts";
import { filled } from "./filled.ts";

const PLUGIN = resolve("plugins/codeneym");
export const RUN = ".codeneym/run/w";
export const W = ["--work", "w"];

export function session(opts: { config?: object; dir?: string } = {}) {
  const dir = opts.dir ?? mkdtempSync(join(tmpdir(), "cn-session-"));
  const data = mkdtempSync(join(tmpdir(), "cn-session-data-"));
  let id = "s1";
  const git = (...a: string[]) => execFileSync("git", a, { cwd: dir, encoding: "utf8" }).trim();
  const put = (p: string, text: string, base = dir) => {
    mkdirSync(join(base, p, ".."), { recursive: true });
    writeFileSync(join(base, p), text);
  };
  const get = (p: string) => readFileSync(join(dir, p), "utf8");
  if (!opts.dir) {
    git("init", "-q", "-b", "main");
    for (const [k, v] of [
      ["user.email", "test@example.invalid"],
      ["user.name", "Test"],
      ["core.autocrlf", "false"],
    ])
      git("config", k!, v!);
    put("src/a.ts", "export const a = 1;\n");
    put("src/b.ts", "export const b = 1;\n");
    put(".gitignore", ".codeneym/run/\n");
    if (opts.config) put(".codeneym/config.json", JSON.stringify({ version: 1, ...opts.config }));
    git("add", ".");
    git("commit", "-q", "-m", "init");
  }
  const hook = (name: string, input: object, cwd = dir, ...args: string[]) => {
    const env = {
      ...process.env,
      CLAUDE_PLUGIN_DATA: data,
      CLAUDE_PLUGIN_ROOT: PLUGIN,
      CLAUDE_PROJECT_DIR: dir,
    };
    const r = spawnSync(process.execPath, [join(PLUGIN, "dist/hooks", `${name}.mjs`), ...args], {
      cwd,
      encoding: "utf8",
      input: JSON.stringify({ cwd, session_id: id, ...input }),
      env,
    });
    assert.equal(r.status, 0, r.stderr);
    return r.stdout ? JSON.parse(r.stdout) : undefined;
  };
  const start = () => hook("session-digest", { hook_event_name: "SessionStart", source: "startup" });
  start();
  const ledger = (): Ledger => JSON.parse(readFileSync(join(data, "sessions", `${id}.json`), "utf8"));
  /** An edit with the Edit tool. */
  const edit = (p: string, text: string, cwd = dir) => {
    put(p, text, cwd);
    hook(
      "change-tracker",
      { hook_event_name: "PostToolUse", tool_name: "Edit", tool_input: { file_path: join(cwd, p) } },
      cwd,
    );
  };
  /** A command that Claude ran in the shell; `ms: null` when Claude Code doesn't say how long it took. */
  const ran = (command: string, o: { ok?: boolean; ms?: number | null; cwd?: string } = {}) => {
    const { ok = true, ms = 1, cwd = dir } = o;
    hook(
      "evidence-recorder",
      {
        hook_event_name: ok ? "PostToolUse" : "PostToolUseFailure",
        tool_name: "Bash",
        tool_input: { command },
        ...(ok ? { tool_response: { stdout: "5 passed", stderr: "" } } : { error: "Exit code 1\nfailed" }),
        ...(ms === null ? {} : { duration_ms: ms }),
      },
      cwd,
      ok ? "pass" : "fail",
    );
  };
  const cli = (...args: string[]) => {
    const r = spawnSync(process.execPath, [join(PLUGIN, "dist/cli.mjs"), ...args], {
      cwd: dir,
      encoding: "utf8",
    });
    return { code: r.status, out: r.stdout, err: r.stderr };
  };
  const at = () => ["--data-dir", data, "--session", id];
  const agent = (type: string) =>
    hook("agent-recorder", { hook_event_name: "SubagentStop", agent_type: type });
  return {
    dir,
    data,
    git,
    put,
    get,
    hook,
    ledger,
    edit,
    ran,
    cli,
    at,
    agent,
    /** Go on in a new session: a new ledger, the same files. */
    next: (name: string) => {
      id = name;
      start();
    },
    worktree: () => {
      const wt = join(mkdtempSync(join(tmpdir(), "cn-session-wt-")), "wt");
      git("worktree", "add", "-q", "-b", `wt-${Math.floor(Math.random() * 1e9)}`, wt);
      return wt;
    },
  };
}

export type Session = ReturnType<typeof session>;

/** The same with a run in it, and the usual steps of a task. */
export function withRun(o: Parameters<typeof session>[0] & { level?: string; init?: string[] } = {}) {
  const s = session(o);
  const done = (r: { code: number | null; out: string; err: string }) => {
    assert.equal(r.code, 0, r.out + r.err);
    return r;
  };
  done(s.cli("workspace", "init", "--title", "w", ...W));
  done(s.cli("run", "init", ...W, "--level", o.level ?? "3", "--playbook", "feature", ...(o.init ?? [])));
  const task = (sub: string, id: string, ...more: string[]) => s.cli("task", sub, ...W, "--id", id, ...more);
  const run = () => JSON.parse(s.get(`${RUN}/run.json`));
  /** A contract without gaps. */
  const make = (id: string, files: string, ...more: string[]) => {
    const own = files ? ["--files", files] : [];
    done(task("new", id, "--title", id, "--objective", "Change it.", ...own, ...more));
    s.put(`${RUN}/task-${id}.md`, filled(s.get(`${RUN}/task-${id}.md`)));
  };
  const report = (
    id: string,
    files: string,
    base = s.dir,
    status = "IMPLEMENTED_NOT_VERIFIED",
    header = "",
  ) =>
    s.put(
      `${RUN}/task-${id}-result.md`,
      `---\nschema: codeneym.result/1\ntask: ${id}\nstatus: ${status}\nagent: codeneym:implementer\nfiles_changed: [${files}]\n${header}---\n\n## Summary\nDone.\n\n## Evidence\n- green: ok\n\n## Blockers\nnone\n`,
      base,
    );
  const dispatch = (id: string, ...more: string[]) => task("dispatch", id, ...s.at(), ...more);
  const approve = (id: string | null, by = "codeneym:reviewer", base = "HEAD", ...more: string[]) => {
    s.agent(by);
    const about = id ? ["--task", id] : [];
    return done(
      s.cli(
        ..."verdict add --kind review --result approve".split(" "),
        ...W,
        ...["--base", base, "--by", by],
        ...about,
        ...s.at(),
        ...more,
      ),
    );
  };
  const verified = (id: string, ...more: string[]) =>
    task("set-status", id, "--status", "VERIFIED", ...s.at(), ...more);
  /** Hand out, change the file, hand in. */
  const work = (id: string, file: string, text: string) => {
    done(dispatch(id));
    s.edit(file, text);
    report(id, file);
    done(task("collect", id));
  };
  /** All of a task's life, up to VERIFIED. */
  const finish = (id: string, file: string, text: string, ...more: string[]) => {
    make(id, file, ...more);
    work(id, file, text);
    s.ran("pnpm test");
    s.ran("pnpm test");
    approve(id);
    done(verified(id));
  };
  return { ...s, done, task, run, make, report, dispatch, approve, verified, work, finish };
}

export function refused(
  r: { code: number | null; out: string; err: string },
  pattern: RegExp,
  code = 8,
): void {
  assert.match(r.err, pattern, r.out);
  assert.equal(r.code, code);
}
