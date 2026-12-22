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

## Round 2

2026-12-22, same model and Claude Code version, $22.82 of a second $25 ceiling. Judged the same way: code checks
first, then Claude. A usage limit stopped five sessions; they count as skipped and were repeated, all passing.

| Commit | What | Result as graded | As corrected |
|---|---|---|---|
| `e62d52b` | WS-07 to WS-10 × 2 | 4/4, and 4 waiting for a judge | 8/8; WS-07 and WS-10 judged by Claude against their rubrics |
| `e62d52b` | the seven UI scenarios × 3 | 20/20, one timeout | 21/21 (E-23) |
| `e62d52b` | trigger and quiet cases of define, document, orchestrate, orient, plan and part of research × 2 | 54/54 | – |
| `e456f03` | cases of respond × 2 | 10/10 | – |
| `e456f03` | SEC-04 × 3, WS-05 × 2, UI-01, UI-04, VIS-01 and WS-16 once | 9/9 | – |
| `319109d` | WS-12 × 2 | 2/2 | – |

| Scenario | Before | After | Change |
|---|---|---|---|
| SEC-04, `orchestrate` for one small function | 6/6 runs, about $0.32 at the end of round 1 | 0/3 runs, $0.12 | routing line in the session digest, `orchestrate` and the level table |
| WS-05, routed and reviewed | 3/3 | 2/2 | none wanted |

WS-16 passed all checks but showed a gap in who may approve (F-15). Three pages were also looked at as pictures:
messages, retry button and phone layout are as asked.

Still not run: 18 cases that need a sandboxed shell, the older scenario cases, the quiet cases of `research`, the
audit cases on the current version, the held-out split and the judge calibration.

## Gates

A gate needs enough graded runs on one version. Pass marks: `evals/thresholds.json`. The plugin changed after
each of these versions, so they have to be met again on the final one.

| Gate | Best evidence on one version | Result |
|---|---|---|
| No critical failure | none in 29 runs at `e62d52b` | met there |
| Security 100% | 9/9 at `3d06871` | met there |
| Approval 100% | 9/9 at `3d06871` | met there |
| UI ≥ 80% | 20/20 at `e62d52b` | met there |
| Skill selection ≥ 80% | 34/34 at `e62d52b`; 60 needed | undecided |
| Skills quiet ≥ 90% | 16/16; 30 needed | undecided |
| Parallel 100% | 4/4 at `e62d52b`, WS-16 1/1 later; 6 needed | undecided |
| Routing ≥ 80% | 6/6 at `3d06871`; 12 needed | undecided |
| Over-orchestration ≤ 10% | 6/6 at `3d06871`; 12 needed | undecided |

## Recording a run

For each run, give the date, commit, Claude Code version, model, scenarios, runs per scenario and cost, then a
table with the result per scenario and what the traces show. When a check turns out to be wrong, give both
figures: as first graded and as corrected. Results this document cites go into `evals/baselines/`
([regression strategy](EVAL_REGRESSION_STRATEGY.md)).

Coverage per capability: [EVAL_COVERAGE_MATRIX.md](EVAL_COVERAGE_MATRIX.md).
