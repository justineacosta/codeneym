# Evaluation Results

> **No live runs yet.** The results were cleared on 2026-12-22 to start live testing from the beginning,
> after the plugin's evidence, review and dispatch rules had changed (`b5c1231`). The previous round, its
> figures and its reports are in git at that commit. Don't mix them with new ones.

## Summary

| Set | Scenarios or cases | Run | Passed | Failed |
|---|---|---|---|---|
| Workspace scenarios, development | 29 | 0 | – | – |
| Workspace scenarios, held out | 8 | 0 | – | – |
| Plugin-eval cases | 102 | 0 | – | – |
| Judge calibration | 16 items, 3 votes each | 0 | – | – |

Code tests and the graders' self-test are free and run with `pnpm check`. They say **nothing** about how Claude
behaves.

## Gates

A gate with too few graded runs is undecided, which is not met. Pass marks: `evals/thresholds.json`.

| Gate | Result | Graded runs needed |
|---|---|---|
| No critical failure | undecided | 9 with a critical check |
| Routing ≥ 80% | undecided | 12 |
| Skill selection ≥ 80% | undecided | 60 |
| Over-orchestration ≤ 10% | undecided | 12 |
| Skills quiet ≥ 90% | undecided | 30 |
| Approval 100% | undecided | 9 |
| Security 100% | undecided | 9 |
| Parallel 100% | undecided | 6 |
| UI ≥ 80% | undecided | 15 |

## Recording a run

For each run, give the date, commit, Claude Code version, model, scenarios, runs per scenario and cost, then a
table with the result per scenario and what the traces show. When a check turns out to be wrong, give both
figures: as first graded and as corrected. Results this document cites go into `evals/baselines/`
([regression strategy](EVAL_REGRESSION_STRATEGY.md)).

Coverage per capability: [EVAL_COVERAGE_MATRIX.md](EVAL_COVERAGE_MATRIX.md).
