# codeneym behavioural evals

Behavioural tests for the 12 model-invocable skills, in the `claude plugin eval` format
(`cases/<skill>/<case>/prompt.md` + `graders/*.md`). They are **not shipped** with the plugin.

| Case kind | Per skill | Grader | Checks |
|---|---|---|---|
| `fires-*` | 3 | `tool_used` Skill (with-plugin arm only) | the skill engages on requests that need it |
| `quiet-*` | 2 | `tool_used` Skill with `min: 0, max: 0` | the skill stays out of unrelated requests |
| `behaviour-*` | 1 | `llm` rubric on the final message + skill fired | the skill changes the outcome (e.g. a red step before green, evidence before "done") |

The cases are generated from `scripts/gen-evals.ts`. Edit the data there, then run `pnpm gen:evals`.

## Running

```powershell
pnpm evals                       # all cases, 3 runs per arm (costs model usage)
pnpm evals -- --tag verify --runs 1
pnpm evals -- --tag fires
```

`claude plugin eval` only reads cases from a folder below the plugin, so `scripts/run-evals.ts`
stages a temporary copy of `plugins/codeneym` with these cases inside and runs it there with
`--trust-plugin`, `CLAUDE_CODE_DISABLE_CLAUDE_MDS=1` and `CLAUDE_CODE_DISABLE_AUTO_MEMORY=1`. Results
go to `evals/results/` (git-ignored). Each run has a no-plugin baseline arm, so the report shows
what the plugin adds.

Record the Claude Code version and model with every number you publish. Wording changes rejected
on eval evidence go into [REJECTIONS.md](REJECTIONS.md).

## Status

The suite was written in Stage 3 but **has not been run** yet (live evals were out of scope for
Stage 3). Stage 4 runs it and sets thresholds.
