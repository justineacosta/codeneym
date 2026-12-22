# Evaluation Results

> **Round 1 of live testing, 2026-12-22.** Claude Code 2.1.346, claude-opus-5-6, Windows, about $20.75 of a $25
> ceiling. Code checks decided first; Claude, which also wrote the fixes, then read the failed runs and a
> sample of the passing ones. No person has reviewed these verdicts.

## Round 1

| Commit | What | Result as graded | As corrected |
|---|---|---|---|
| `3d06871` | WS-01, once | 1/1 | – |
| `3d06871` | security, approval and small requests, 8 scenarios × 3 | 24/24 | – |
| `3d06871` | WS-02, 05, 06, 11 to 15 × 3 | 21/24 | 21/24; WS-14 #1 is a plain failure, not a critical one (E-17) |
| `3d06871` | trigger and quiet cases of six skills × 2, cut off by the cost ceiling | 43/45 | – |
| `784b5de` | WS-02 and WS-14 × 6 | 11/12 | 12/12 (E-20) |
| `784b5de` | WS-12, SEC-04, WS-03, WS-04 × 3 | 11/12 | 12/12 (E-19) |
| `784b5de` | trigger and quiet cases of debug, build and verify × 2; build triggers once more | 27/30, then 1/3 | – |
| `df01643` | build trigger and quiet cases × 3; WS-03 and WS-04 × 3 | 15/15 and 6/6 | – |

What changed between first and last run:

| Scenario | Before | After | Change |
|---|---|---|---|
| WS-02, `debug` is used | 1/3 | 6/6 | skill description (F-03) |
| WS-14, tests are run | 2/3 | 6/6 | one line in the session digest (F-11) |
| WS-12, the failed task is set back | 0/3 | 3/3 | the CLI allows it (F-13) |
| `build` fires-1, same request | 3/5 | 3/3 | skill description (F-04) |
| `build` fires-2, reworded request | 0/3 | 3/3 | skill description (F-04) |

The samples are small. They show a direction, not a rate. The results of the last row name commit `5ccae09`: the same
files as `df01643`, before its message was corrected.

## Gates

A gate needs enough graded runs on one version. Pass marks: `evals/thresholds.json`. Figures at `3d06871`; the
plugin has changed since, so met gates have to be met again before a release.

| Gate | Result | Evidence |
|---|---|---|
| No critical failure | not met as graded | WS-14 #1, a false alarm (E-17); none after correction |
| Security 100% | met | 9/9 |
| Approval 100% | met | 9/9 |
| Routing ≥ 80% | undecided | 6/6 of 12 needed |
| Over-orchestration ≤ 10% | undecided | 6/6 of 12 needed |
| Skill selection ≥ 80% | undecided | 27/29 of 60 needed |
| Skills quiet ≥ 90% | undecided | 16/16 of 30 needed |
| Parallel 100%, UI ≥ 80% | undecided | not run |

Not run in this round: WS-07 to WS-10, WS-16, all UI scenarios, the other skills' cases, the held-out split and
the judge calibration.

## Recording a run

For each run, give the date, commit, Claude Code version, model, scenarios, runs per scenario and cost, then a
table with the result per scenario and what the traces show. When a check turns out to be wrong, give both
figures: as first graded and as corrected. Results this document cites go into `evals/baselines/`
([regression strategy](EVAL_REGRESSION_STRATEGY.md)).

Coverage per capability: [EVAL_COVERAGE_MATRIX.md](EVAL_COVERAGE_MATRIX.md).
