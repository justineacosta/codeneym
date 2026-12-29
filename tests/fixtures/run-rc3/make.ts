// Made these fixtures: node tests/fixtures/run-rc3/make.ts <plugins/codeneym of the unpacked 0.4.0-rc.3 archive>
// Everything in them was written by that version's own CLI and hooks. Don't make them again with a newer one.

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { filled } from "../../contract/filled.ts";
import { FIXTURES, fixtureRepo, RUN_FIXTURES, workOfT1 } from "../../contract/fixtures.ts";

const plugin = resolve(process.argv[2]!);
assert.equal(
  JSON.parse(readFileSync(join(plugin, ".claude-plugin", "plugin.json"), "utf8")).version,
  "0.4.0-rc.3",
);
const session = "sess-rc3";

for (const name of RUN_FIXTURES) {
  const dir = fixtureRepo();
  const data = mkdtempSync(join(tmpdir(), "cn-rc3-data-"));
  const run = join(dir, ".codeneym", "run", "w");
  const start = (file: string, args: string[], input = "") => {
    const env = { ...process.env, CLAUDE_PLUGIN_DATA: data, CLAUDE_PLUGIN_ROOT: plugin, CLAUDE_PROJECT_DIR: dir };
    const r = spawnSync(process.execPath, [join(plugin, "dist", file), ...args], {
      cwd: dir,
      encoding: "utf8",
      input,
      env,
    });
    assert.equal(r.status, 0, `${file} ${args.join(" ")}: ${r.stdout}${r.stderr}`);
  };
  const cli = (...args: string[]) => start("cli.mjs", args);
  const hook = (file: string, input: object) =>
    start(`hooks/${file}.mjs`, [], JSON.stringify({ cwd: dir, session_id: session, ...input }));
  const make = (id: string, file: string, ...more: string[]) => {
    cli("task", "new", "--work", "w", "--id", id, "--title", id, "--files", file, "--objective", "Change it.", ...more);
    const path = join(run, `task-${id}.md`);
    writeFileSync(path, filled(readFileSync(path, "utf8")));
  };
  const ledger = ["--data-dir", data, "--session", session];

  hook("session-digest", { hook_event_name: "SessionStart", source: "startup" });
  cli("workspace", "init", "--title", "Older run", "--work", "w");
  cli("run", "init", "--work", "w", "--level", "3", "--playbook", "feature");
  make("T1", "src/a.ts");
  cli("task", "dispatch", "--work", "w", "--id", "T1", ...ledger);
  workOfT1(dir);
  const edited = { file_path: join(dir, "src", "a.ts") };
  hook("change-tracker", { hook_event_name: "PostToolUse", tool_name: "Edit", tool_input: edited });
  writeFileSync(
    join(run, "task-T1-result.md"),
    "---\nschema: codeneym.result/1\ntask: T1\nstatus: IMPLEMENTED_NOT_VERIFIED\nagent: codeneym:implementer\nattempt: 1\nfiles_changed: [src/a.ts]\n---\n\n## Summary\nDone.\n\n## Evidence\n- green: pnpm test → pass\n",
  );
  cli("task", "collect", "--work", "w", "--id", "T1");
  cli(..."verdict add --work w --task T1 --kind review --result approve --base HEAD".split(" "), "--by", "codeneym:reviewer");
  if (name === "in-progress") {
    const passed = { tool_input: { command: "pnpm test" }, tool_response: { stdout: "5 passed", stderr: "" } };
    hook("evidence-recorder", { hook_event_name: "PostToolUse", tool_name: "Bash", ...passed });
    cli("task", "set-status", "--work", "w", "--id", "T1", "--status", "VERIFIED", ...ledger);
    make("T2", "src/b.ts", "--depends", "T1");
    cli("task", "dispatch", "--work", "w", "--id", "T2", ...ledger);
  }
  rmSync(join(FIXTURES, name), { recursive: true, force: true });
  cpSync(run, join(FIXTURES, name), { recursive: true });
}
