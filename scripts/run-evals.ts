// Runs the behavioural eval suite with `claude plugin eval`. That command reads cases from a folder
// *below the plugin*, but codeneym keeps evals at the repo root so they never ship to users
// (PROJECT_STRUCTURE). This script stages a temporary copy: <tmp>/codeneym/ (plugin) +
// <tmp>/codeneym/evals/ (cases), then runs the eval there with the isolation settings from
// TESTING_AND_EVALUATION_STRATEGY §3 (no CLAUDE.md, no auto memory).
//
// Costs model usage. Usage:
//   node scripts/run-evals.ts [extra `claude plugin eval` args, e.g. --tag fires --runs 1 -j 4]
//   node scripts/run-evals.ts --no-shell [args]   grant Write/Edit only (no sandbox backend for Bash);
//     cases tagged needs-shell are listed as blocked and left out
//   node scripts/run-evals.ts --without-orchestrate [args]   Stage 3.1 ablation arm: the plugin minus
//     the orchestrate skill, single arm, on cases tagged `ablation` (compare with the full run).
//
// Without --model the account's default model (or ANTHROPIC_MODEL) runs. The eval tool doesn't save
// which one that was, so the results name it only when a judged trace does.
//
// Cases that build code need Bash/Write/Edit; `claude plugin eval` gates those behind an operator
// grant, which this script passes (--allow-tools) because the suite is authored in this repository.

import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { importPluginEval } from "./eval/import.ts";
import { evalArgs } from "./eval/plugin-eval-args.ts";
import { conclusion, writeResults } from "./eval/results.ts";
import { claimFolder, commit } from "./eval/runner.ts";
import { writeData } from "./eval/viewer.ts";

// --no-shell: grant only Write/Edit. Needed where Claude Code has no sandbox backend for shell tools
// (it refuses a run that grants Bash unconfined, e.g. Windows without the sandbox feature).
// --only a,b: stage only these skills' case folders (rerun a subset without touching the rest).
const { passThrough, model, only, noShell, ablate } = evalArgs(process.argv.slice(2));

const stage = mkdtempSync(join(tmpdir(), "codeneym-evals-"));
const plugin = join(stage, "codeneym");
cpSync("plugins/codeneym", plugin, { recursive: true });
if (only) for (const k of only) cpSync(join("evals/cases", k), join(plugin, "evals", k), { recursive: true });
else cpSync("evals/cases", join(plugin, "evals"), { recursive: true });
// Cases that need a shell can't be tested without one. They are left out and named, never counted.
if (noShell) {
  const blocked: string[] = [];
  const cases = join(plugin, "evals");
  for (const s of readdirSync(cases))
    for (const c of readdirSync(join(cases, s)))
      if (/^tags: .*needs-shell/m.test(readFileSync(join(cases, s, c, "prompt.md"), "utf8"))) {
        rmSync(join(cases, s, c), { recursive: true, force: true });
        blocked.push(`${s}/${c}`);
      }
  if (blocked.length) console.log(`BLOCKED without a shell (not run): ${blocked.join(", ")}`);
}
if (ablate) rmSync(join(plugin, "skills", "orchestrate"), { recursive: true, force: true });

const exe = process.platform === "win32" ? "claude.exe" : "claude";
const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
const results = resolve(process.env.CODENEYM_EVAL_OUT ?? join("evals", "results"));
// A folder of its own: the eval tool overwrites what another batch of the same second saved.
const out = claimFolder(results, `${stamp}${ablate ? "-without-orchestrate" : ""}`);
const args = [
  "plugin",
  "eval",
  plugin,
  "--trust-plugin",
  "--no-publish",
  "--allow-tools",
  ...(noShell ? [] : ["Bash"]),
  "Write",
  "Edit",
  "--output-dir",
  out,
  // The tool always writes an HTML report. Keep it to one file; evals/viewer.html shows every run.
  ...(passThrough.includes("--report")
    ? []
    : ["--report", join("evals", "results", "plugin-eval-report.html")]),
  ...(ablate ? ["--ablation", "none", ...(passThrough.includes("--tag") ? [] : ["--tag", "ablation"])] : []),
  ...passThrough,
];
console.log(`$ claude ${args.join(" ")}`);
// Tests put a stand-in here, so that they never start a paid run.
const standIn = process.env.CODENEYM_EVAL_CLAUDE;
const r = spawnSync(standIn ? process.execPath : exe, standIn ? [standIn, ...args] : args, {
  stdio: "inherit",
  env: { ...process.env, CLAUDE_CODE_DISABLE_CLAUDE_MDS: "1", CLAUDE_CODE_DISABLE_AUTO_MEMORY: "1" },
});
rmSync(stage, { recursive: true, force: true });
process.exitCode = r.status ?? 1;

/** Only a label: without git the results of a paid run must still be saved. */
function commitOrNothing(): string | undefined {
  try {
    return commit();
  } catch {
    return undefined;
  }
}

// Add the run to the results page.
const raw = join(out, "aggregate-result.json");
if (existsSync(raw)) {
  const res = importPluginEval(raw, { noShell, commit: commitOrNothing(), model });
  res.meta.id = basename(out);
  writeResults(join(out, "results.json"), res);
  if (!process.env.CODENEYM_EVAL_OUT) writeData();
  const { text, exit } = conclusion(res.runs, r.status ?? 1);
  console.log(`Added to evals/viewer.html\n${text}`);
  process.exitCode = exit;
} else {
  console.log("NOTHING WAS TESTED: the eval tool saved no results");
  // The tool's own code if it names a failure; no results are never a success.
  if (r.status === 0) process.exitCode = 2;
  if (!readdirSync(out).length) rmdirSync(out);
}
