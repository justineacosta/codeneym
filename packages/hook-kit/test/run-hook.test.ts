import { spawnSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build } from "esbuild";
import { beforeAll, describe, expect, it } from "vitest";

const FIXTURES = ["echo-hook", "open-hook", "closed-pretool", "slow-closed-pretool", "closed-stop"];
let outDir = "";

beforeAll(async () => {
  outDir = mkdtempSync(join(tmpdir(), "cn-hookkit-"));
  await build({
    entryPoints: FIXTURES.map((f) => join(import.meta.dirname, "fixtures", `${f}.ts`)),
    outdir: outDir,
    outExtension: { ".js": ".mjs" },
    bundle: true,
    platform: "node",
    target: "node24",
    format: "esm",
    banner: {
      js: 'import { createRequire as __cnCreateRequire } from "node:module"; const require = __cnCreateRequire(import.meta.url);',
    },
  });
}, 60_000);

function spawnHook(name: string, input: unknown) {
  const raw = typeof input === "string" || Buffer.isBuffer(input) ? input : JSON.stringify(input);
  const r = spawnSync(process.execPath, [join(outDir, `${name}.mjs`)], {
    input: raw,
    env: { ...process.env, CLAUDE_PLUGIN_DATA: "" },
  });
  return { code: r.status, stdout: r.stdout.toString(), stderr: r.stderr.toString() };
}

const base = { session_id: "s", transcript_path: "/t", cwd: "/c" };
const sessionStart = { ...base, hook_event_name: "SessionStart", source: "startup" };
const preToolUse = {
  ...base,
  hook_event_name: "PreToolUse",
  tool_name: "Bash",
  tool_input: { command: "ls" },
};

describe("runHook", () => {
  it("echoes additionalContext for valid SessionStart input", () => {
    const r = spawnHook("echo-hook", sessionStart);
    expect(r.code).toBe(0);
    expect(JSON.parse(r.stdout).hookSpecificOutput.additionalContext).toBe("hello");
  });

  it("closed mode denies on empty stdin without a stack trace", () => {
    const r = spawnHook("closed-pretool", "");
    const out = JSON.parse(r.stdout).hookSpecificOutput;
    expect(out.permissionDecision).toBe("deny");
    expect(out.permissionDecisionReason).toContain("CN_HOOK_INPUT_INVALID");
    expect(r.stderr).not.toMatch(/at .*\.mjs:\d+/);
  });

  it("closed mode abstains (no output) when the handler returns nothing", () => {
    const r = spawnHook("closed-pretool", preToolUse);
    expect(r.code).toBe(0);
    expect(r.stdout).toBe("");
  });

  it("open mode exits 0 silently on malformed JSON", () => {
    const r = spawnHook("open-hook", "{not json");
    expect(r.code).toBe(0);
    expect(r.stdout).toBe("");
  });

  it("closed mode denies when the handler exceeds timeoutMs", () => {
    const started = Date.now();
    const r = spawnHook("slow-closed-pretool", preToolUse);
    expect(Date.now() - started).toBeLessThan(4000);
    expect(JSON.parse(r.stdout).hookSpecificOutput.permissionDecisionReason).toContain(
      "CN_HOOK_TIMEOUT",
    );
  });

  it("closed mode on a non-PreToolUse event exits 2 with a reason on stderr", () => {
    const r = spawnHook("closed-stop", { ...base, hook_event_name: "Stop" });
    expect(r.code).toBe(2);
    expect(r.stderr).toContain("CN_HOOK_HANDLER_FAILED");
    expect(r.stderr).not.toMatch(/at .*\.mjs:\d+/);
  });

  it("tolerates non-UTF-8 bytes in stdin", () => {
    const r = spawnHook("open-hook", Buffer.from([0xff, 0xfe, 0x7b]));
    expect(r.code).toBe(0);
  });
});
