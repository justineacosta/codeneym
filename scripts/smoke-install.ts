// Installation smoke test. Uses a throwaway CLAUDE_CONFIG_DIR so the user's own Claude Code
// settings are never touched, and makes no model calls:
//   1. claude plugin validate .            (marketplace + both plugins)
//   2. claude plugin marketplace add ./    (local marketplace, isolated config)
//   3. claude plugin install codeneym@codeneym and codeneym-guard@codeneym
//   4. claude plugin list / details        (installed, enabled, components discovered)
// Usage: node scripts/smoke-install.ts [--keep]

import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const keep = process.argv.includes("--keep");
const config = mkdtempSync(join(tmpdir(), "codeneym-smoke-config-"));
const env = { ...process.env, CLAUDE_CONFIG_DIR: config };
const repo = resolve(".");
const exe = process.platform === "win32" ? "claude.exe" : "claude";
let failures = 0;

function step(title: string, args: string[], expect?: RegExp): string {
  process.stdout.write(`\n▶ ${title}\n  $ claude ${args.join(" ")}\n`);
  try {
    const out = execFileSync(exe, args, {
      env,
      cwd: repo,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      timeout: 180_000,
    });
    const tail = out.trim().split("\n").slice(-12).join("\n  ");
    process.stdout.write(`  ${tail}\n`);
    if (expect && !expect.test(out)) {
      failures++;
      process.stdout.write(`  ✖ expected output to match ${expect}\n`);
    } else process.stdout.write("  ✔ ok\n");
    return out;
  } catch (e) {
    failures++;
    const x = e as { stdout?: string; stderr?: string; message: string };
    process.stdout.write(
      `  ✖ failed: ${(x.stderr || x.stdout || x.message).toString().trim().split("\n").slice(-8).join("\n  ")}\n`,
    );
    return "";
  }
}

step("claude version", ["--version"]);
step("validate marketplace", ["plugin", "validate", "."], /Validation passed/);
step("validate core plugin", ["plugin", "validate", "plugins/codeneym"], /Validation passed/);
step("validate guard plugin", ["plugin", "validate", "plugins/codeneym-guard"], /Validation passed/);
step("add local marketplace (isolated config dir)", ["plugin", "marketplace", "add", repo]);
step("install core", ["plugin", "install", "codeneym@codeneym"]);
step("install guard", ["plugin", "install", "codeneym-guard@codeneym"]);
step("list installed plugins", ["plugin", "list"], /codeneym-guard/);
step(
  "core component inventory",
  ["plugin", "details", "codeneym@codeneym"],
  /Skills \(17\)[\s\S]*Agents \(6\)/,
);
step("guard component inventory", ["plugin", "details", "codeneym-guard@codeneym"]);

if (!keep) rmSync(config, { recursive: true, force: true });
else process.stdout.write(`\nConfig dir kept at ${config}\n`);
process.stdout.write(`\n${failures === 0 ? "SMOKE PASS" : `SMOKE FAIL (${failures} step(s))`}\n`);
process.exitCode = failures === 0 ? 0 : 1;
