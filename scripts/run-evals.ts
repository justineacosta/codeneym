// Runs the behavioural eval suite with `claude plugin eval`. That command reads cases from a folder
// *below the plugin*, but codeneym keeps evals at the repo root so they never ship to users
// (PROJECT_STRUCTURE). This script stages a temporary copy: <tmp>/codeneym/ (plugin) +
// <tmp>/codeneym/evals/ (cases), then runs the eval there with the isolation settings from
// TESTING_AND_EVALUATION_STRATEGY §3 (no CLAUDE.md, no auto memory).
//
// Costs model usage. Usage: node scripts/run-evals.ts [extra `claude plugin eval` args, e.g. --tag fires --runs 1]

import { spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const stage = mkdtempSync(join(tmpdir(), "codeneym-evals-"));
const plugin = join(stage, "codeneym");
cpSync("plugins/codeneym", plugin, { recursive: true });
cpSync("evals/cases", join(plugin, "evals"), { recursive: true });

const exe = process.platform === "win32" ? "claude.exe" : "claude";
const args = [
  "plugin",
  "eval",
  plugin,
  "--trust-plugin",
  "--no-publish",
  "--output-dir",
  join(process.cwd(), "evals", "results"),
  ...process.argv.slice(2),
];
console.log(`$ claude ${args.join(" ")}`);
const r = spawnSync(exe, args, {
  stdio: "inherit",
  env: { ...process.env, CLAUDE_CODE_DISABLE_CLAUDE_MDS: "1", CLAUDE_CODE_DISABLE_AUTO_MEMORY: "1" },
});
rmSync(stage, { recursive: true, force: true });
process.exitCode = r.status ?? 1;
