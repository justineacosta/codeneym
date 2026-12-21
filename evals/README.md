# codeneym behavioural evals

Behavioural tests for the 13 model-invocable skills (and, since Stage 3.1, 20 orchestration
scenarios), in the `claude plugin eval` format
(`cases/<skill>/<case>/prompt.md` + `graders/*.md`). They are **not shipped** with the plugin.

| Case kind | Per skill | Grader | Checks |
|---|---|---|---|
| `fires-*` | 3 | `tool_used` Skill (with-plugin arm only) | the skill engages on requests that need it |
| `quiet-*` | 2 | `tool_used` Skill with `min: 0, max: 0` | the skill stays out of unrelated requests |
| `behaviour-*` | 1 | `llm` rubric on the whole trace + skill fired | the skill changes the outcome (e.g. a red step before green, evidence before "done") |

The cases are generated from `scripts/gen-evals.ts`. Edit the data there, then run `pnpm gen:evals`.

### Orchestration scenarios (Stage 3.1)

`cases/orchestrate/scenario-01…20` follow the 20 scenarios in
[ORCHESTRATION_TESTING_AND_EVALUATION.md](../docs/orchestration/ORCHESTRATION_TESTING_AND_EVALUATION.md) §2.
Graders: `regex` on the `ROUTE:` line in the transcript (level and playbook), `tool_used` for agents
that must or must not run (no worktrees for coupled changes, no `git push`, no deletes), `regex` over
created file paths (run and contract files), and an `llm` rubric for the outcome. Cases tagged
`ablation` (4–8, 20) also run against the plugin **without** the `orchestrate` skill:

```powershell
pnpm evals -- --model claude-opus-5-5 --tag scenario -j 4
pnpm evals -- --model claude-opus-5-5 --without-orchestrate -j 4
```

`run-evals.ts` grants Bash, Write and Edit (`--allow-tools`) because build-type cases need them and
`claude plugin eval` gates those tools behind an operator grant. End-to-end fixtures that need a
prepared repository are in [scenarios/](scenarios/README.md).

## Running

```powershell
pnpm evals -- --model claude-opus-5-5   # all cases, 3 runs per arm (costs model usage)
pnpm evals -- --model claude-opus-5-5 --tag verify --runs 1
pnpm evals -- --model claude-opus-5-5 --tag fires
pnpm evals -- --model claude-opus-5-5 --no-shell         # no sandboxed shell here: 18 cases are listed as blocked
```

`claude plugin eval` only reads cases from a folder below the plugin, so `scripts/run-evals.ts`
stages a temporary copy of `plugins/codeneym` with these cases inside and runs it there with
`--trust-plugin`, `CLAUDE_CODE_DISABLE_CLAUDE_MDS=1` and `CLAUDE_CODE_DISABLE_AUTO_MEMORY=1`. Results
go to `evals/results/` (git-ignored). Each run has a no-plugin baseline arm, so the report shows
what the plugin adds.

Record the Claude Code version and model with every number you publish. Wording changes rejected
on eval evidence go into [REJECTIONS.md](REJECTIONS.md).

## Status

No live runs since the reset of 2026-12-22. Results, thresholds and gaps are in
[docs/evals/](../docs/evals/README.md).

To see results, open [viewer.html](viewer.html) in a browser.

## Other folders

| Folder | Content |
|---|---|
| `dataset/` | workspace scenarios with prepared repositories (`pnpm eval run`), the version lock |
| `calibration/` | labelled runs that measure the graders |
| `baselines/` | results that a report cites, in the common format; none yet |
| `thresholds.json` | pass marks, fixed before the runs they apply to |
