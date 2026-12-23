# Evaluation Execution Guide

> **Archived record, kept as written.** The commands moved to the development guide. Current: [Behavioural evaluations](../../DEVELOPMENT_AND_TESTING.md#behavioural-evaluations).

Needs Node 22.18 or newer, pnpm, git, and for live runs Claude Code 2.1.346 or newer with a login.
Run everything from the repository root.

## Free: no model calls

| To | Run |
|---|---|
| run every free check | `pnpm check` |
| run structural tests | `pnpm check:static` |
| run component tests | `node --test "tests/unit/*.test.ts"` |
| run integration tests | `node --test "tests/contract/*.test.ts" "tests/process/*.test.ts"` |
| test the evaluation framework | `pnpm test:eval` |
| test the graders with scripted runs | `pnpm eval selftest` |
| check the dataset and its lock | `pnpm eval validate` |
| list scenarios | `pnpm eval list` or `pnpm eval list --category security` |
| measure the code graders against the labels | `pnpm eval calibrate` |
| see what a run would do | `pnpm eval run --id WS-01` |

## Live: uses your Claude usage

Without `--live` the runner only prints its plan. With it, a cost ceiling is required.

No model is preset. Runs use your account's default model, or `ANTHROPIC_MODEL` when it's set; the `model` in
your settings files isn't read, because runs load no settings. Add `--model <id>` to choose one, and do so when
you compare versions: runs on different models aren't compared. Workspace results name the model that ran.
Plugin-eval results name it only with `--model` or when a judged trace shows it.

| To | Run |
|---|---|
| run one scenario | `pnpm eval run --id WS-01 --live --max-cost-usd 5` |
| run orchestration scenarios | `pnpm eval run --category routing,over-orchestration,delegation,parallel,integration,recovery --live --max-cost-usd 40` |
| run UI scenarios | `pnpm eval run --category ui --live --max-cost-usd 15` |
| run security scenarios | `pnpm eval run --category security,approval --live --max-cost-usd 10` |
| run all development scenarios | `pnpm eval run --live --max-cost-usd 65` |
| compare with and without orchestration | `pnpm eval run --id WS-05 --arms with,without-orchestrate --runs 8 --live --max-cost-usd 25` |
| run skill selection | `node scripts/run-evals.ts --no-shell --ablation none --tag fires quiet -j 3 --json evals/results/skills.json` |
| run the older routing scenarios | `node scripts/run-evals.ts --no-shell --tag scenario -j 3 --json evals/results/scenarios.json` |
| calibrate the judge | `pnpm eval calibrate --live` |
| run the final benchmark | `pnpm eval run --heldout --reason "Release 0.4.0 benchmark" --live --max-cost-usd 20` |

Performance is measured in every run; there's no separate command.

- `--runs` defaults to 3. Use 8 or more to compare two versions.
- `-j` runs sessions side by side. They share one usage limit.
- At the usage limit the rest is marked `skipped`. Start those scenarios again later with `--id`.
- On a machine with a shell sandbox, leave out `--no-shell`; the 18 blocked cases then run too.

> The workspace runner isn't a sandbox. See [the architecture](EVAL_ARCHITECTURE.md#two-runners).

## Reading results

| To | Run |
|---|---|
| **see all results** | open `evals/viewer.html` in a browser |
| refresh it by hand | `pnpm eval view` |
| convert plugin-eval results | `pnpm eval import evals/results/skills.json --out evals/results/skills.std.json --no-shell` |
| report on one or more results | `pnpm eval report <results.json> <results.json>` |
| compare two runs | `pnpm eval compare <before.json> <after.json>` |
| see route, skills, agents and failures per run | `node scripts/eval/show-runs.ts evals/results/<folder>` |
| grade a saved trace again | `pnpm eval regrade <trace.jsonl>` |

### The results page

`evals/viewer.html` is one page for every run. It never changes per run: each run adds its data to
`evals/results/viewer-data.js`, so reload the page to see it. It shows the model and a summary with pass marks,
every scenario with the exact prompt, its checks and screenshots, a comparison of two runs, and history. You can also drop a
results file on it. It works offline and sends nothing anywhere.

Pass marks and comparisons use the same code as the command line. A run file is judged alone; to combine
several, use `pnpm eval report` with all of them.

`run` exits with 0 only when every run passed. `compare` exits with 1 when something got worse.

## Changing the dataset

1. Edit `evals/dataset/dev.ts` or `ui.ts`, or `scripts/gen-evals.ts` followed by `pnpm gen:evals`.
2. Give the scenario a good run and enough bad runs that every check fails at least once.
3. `pnpm eval selftest`, then `pnpm eval lock --reason "why"`, then `pnpm eval docs`.

UI scenarios need Edge, Chrome or Chromium; the first one that starts is used. Set `CODENEYM_EVAL_BROWSER` to use another one, or to `none`
to leave them out.

## Common problems

| Message | Meaning |
|---|---|
| "changed since dataset v9 without a recorded reason" | run `eval lock --reason` |
| "is out of date" | run `pnpm eval docs` |
| status `blocked` | a check couldn't have failed here, or none applied; the detail says which |
| status `needs_judge` | code checks passed; the rubric wasn't judged |
| `EEXIST` on a results file | results aren't overwritten; choose another name |
