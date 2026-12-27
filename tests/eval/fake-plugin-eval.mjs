// Stand-in for `claude plugin eval`: writes the result file that the real command writes, with one quiet and
// one firing case. CODENEYM_FAKE_MODE says how the runs went. It calls no model.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const args = process.argv.slice(2);
const mode = process.env.CODENEYM_FAKE_MODE ?? "good";
const out = args[args.indexOf("--output-dir") + 1];
const REFUSED =
  "exit 1: A shell tool (Bash or PowerShell) was granted but this machine cannot confine it (no sandbox backend on this platform, or it is not installed), so the run was refused rather than run unconfined, without limits.";
const run = (passed, error = null) => ({
  turns: error ? 0 : 2,
  costUsd: error ? 0 : 0.1,
  judgeCostUsd: 0,
  durationSeconds: 1,
  error,
  graders: [{ name: "skill", passed, explanation: "" }],
});
/** As in the real command, a check that something did NOT happen passes when the run never started. */
const runs = (quiet) => {
  if (mode === "refused") return [run(quiet, REFUSED), run(quiet, REFUSED)];
  if (mode === "one-refused") return [run(true), run(quiet, REFUSED)];
  if (mode === "failing") return [run(quiet), run(quiet)];
  return [run(true), run(true)];
};
const grader = (quiet) => ({
  name: "skill",
  type: "tool_used",
  config: { tool: "Skill", ...(quiet ? { max: 0 } : { min: 1 }) },
});
const testCase = (name, quiet) => ({
  name,
  dir: `/tmp/x/evals/debug/${name}`,
  promptMarkdown: name,
  graders: [grader(quiet)],
  arms: { with: runs(quiet) },
});
if (mode !== "nothing") {
  mkdirSync(out, { recursive: true });
  writeFileSync(
    join(out, "aggregate-result.json"),
    JSON.stringify({
      claudeVersion: "0.0.0-fake",
      startedAt: "2026-12-28T00:00:00Z",
      costUsd: 0,
      suite: { plugins: [{ version: "0.0.0" }] },
      cases: [testCase("quiet-1", true), testCase("fires-1", false)],
    }),
  );
}
process.exitCode = Number(process.env.CODENEYM_FAKE_EXIT ?? 0);
