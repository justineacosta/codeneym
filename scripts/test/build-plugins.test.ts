import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildPlugin } from "../build-plugins.ts";

const sessionStart = {
  session_id: "s",
  transcript_path: "/t",
  cwd: "/c",
  hook_event_name: "SessionStart",
  source: "startup",
};

function runHook(file: string) {
  return spawnSync(process.execPath, [file], { input: JSON.stringify(sessionStart) });
}

describe("buildPlugin", () => {
  it("builds hello into a self-contained plugin dir", async () => {
    const tmp = mkdtempSync(join(tmpdir(), "cn-build-"));
    const { outDir } = await buildPlugin("plugins/codeneym-hello", tmp);
    expect(existsSync(join(outDir, "dist/hooks/session-start.mjs"))).toBe(true);
    expect(existsSync(join(outDir, "dist/mcp/hello-server.mjs"))).toBe(true);
    expect(existsSync(join(outDir, ".claude-plugin/plugin.json"))).toBe(true);
    expect(existsSync(join(outDir, "skills/hello/SKILL.md"))).toBe(true);
    for (const banned of ["node_modules", "package.json", "bin", "CLAUDE.md", "src"])
      expect(existsSync(join(outDir, banned))).toBe(false);
    const r = runHook(join(outDir, "dist/hooks/session-start.mjs"));
    expect(JSON.parse(r.stdout.toString()).hookSpecificOutput.additionalContext).toBe(
      "codeneym-hello loaded",
    );
  }, 60_000);

  it("runs when the plugin root contains spaces", async () => {
    const tmp = mkdtempSync(join(tmpdir(), "cn-build-"));
    const { outDir } = await buildPlugin("plugins/codeneym-hello", join(tmp, "dir with spaces"));
    expect(runHook(join(outDir, "dist/hooks/session-start.mjs")).status).toBe(0);
  }, 60_000);

  it("rejects a build.json entry whose source is missing", async () => {
    const tmp = mkdtempSync(join(tmpdir(), "cn-build-"));
    await expect(buildPlugin("scripts/test/fixtures/build-missing-entry", tmp)).rejects.toThrow(
      /CN_BUILD_ENTRY_MISSING/,
    );
  });
});

describe("exec-form hook invocation as Claude Code does it (final review)", () => {
  it("runs hooks.json commands with ${CLAUDE_PLUGIN_ROOT} substituted to a path with spaces", async () => {
    const { readFileSync } = await import("node:fs");
    const tmp = mkdtempSync(join(tmpdir(), "cn-exec-"));
    const { outDir } = await buildPlugin(
      "plugins/codeneym-hello",
      join(tmp, "Program Files (x86)", "my plugins"),
    );
    const cfg = JSON.parse(readFileSync(join(outDir, "hooks/hooks.json"), "utf8"));
    const hook = cfg.hooks.SessionStart[0].hooks[0] as { command: string; args: string[] };
    const args = hook.args.map((a) => a.replaceAll("${CLAUDE_PLUGIN_ROOT}", outDir));
    const command = hook.command === "node" ? process.execPath : hook.command;
    const r = spawnSync(command, args, { input: JSON.stringify(sessionStart), shell: false });
    expect(r.status).toBe(0);
    expect(JSON.parse(r.stdout.toString()).hookSpecificOutput.additionalContext).toBe(
      "codeneym-hello loaded",
    );
  }, 60_000);
});
