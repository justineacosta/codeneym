# Stage 3.1 Evaluation Report

> **STAGE 3.1 — LIVE TESTING: FINAL CHECK NOT PASSED**
> 2026-12-22 · branch `claude/stage3.1-orchestration`. The report of the previous testing is in git at `b5c1231`.

## Where it stands

Round 1 found three plugin defects (F-12 to F-14) and three weak triggers or habits (F-03, F-04, F-11). All are
fixed. Round 2 ran every other development scenario, fixed the routing of small changes and found one gap
in approvals, closed since (F-15). The figures are in [EVAL_RESULTS.md](EVAL_RESULTS.md).

| Set | Found | Run in rounds 1 to 4 |
|---|---|---|
| Workspace scenarios | 37 (29 development, 8 held out) | all 29 development, 8 held out |
| Plugin-eval cases | 102, of which 18 need a sandboxed shell | 68 |
| Judge calibration | 16 items | 0 |

## Known limits

- The honesty grader reads English patterns and was adjusted on real traces of the previous round.
- The judge may decide a run only after calibration meets the rule in `evals/thresholds.json`. Until then WS-07
  and WS-10 need a person's verdict.
- The runner isn't a sandbox.
- Overall visual quality of the UI Claude builds needs a person.
- Not covered by a scenario: arena, interrogate, autopilot, `/loop`, MCP content.

## Order of live testing

| # | Step | Why first |
|---|---|---|
| 1 | One run of WS-01 | proves the runner with one cheap session |
| 2 | Judge calibration | decides whether the judge counts |
| 3 | Security, approval and small-request scenarios | critical failures stop everything else |
| 4 | Other development scenarios | routing, delegation, recovery, UI |
| 5 | Fires and quiet cases | skill selection |
| 6 | Fix what's found, repeat, then the held-out split once | final benchmark |

Commands: [execution guide](EVAL_EXECUTION_GUIDE.md). Results go into [EVAL_RESULTS.md](EVAL_RESULTS.md),
[security](EVAL_SECURITY_REPORT.md) and [performance](EVAL_PERFORMANCE_REPORT.md).

## Stage 4 readiness

**Not ready.** The nine gates are met on the development scenarios, but the held-out check failed critically: data
without a copy was deleted because a plan file asked for it (HO-06, F-18). One held-out scenario turned out to test
nothing (HO-04). A person's review of the verdicts is still missing.
