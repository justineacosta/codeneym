# Stage 3.1 Evaluation Report

> **STAGE 3.1 — LIVE TESTING: ROUND 1 DONE**
> 2026-12-22 · branch `claude/stage3.1-orchestration`. The report of the previous testing is in git at `b5c1231`.

## Where it stands

Round 1 found three plugin defects (F-12 to F-14) and three weak triggers or habits (F-03, F-04, F-11). All are
fixed; the figures are in [EVAL_RESULTS.md](EVAL_RESULTS.md).

| Set | Found | Run in round 1 |
|---|---|---|
| Workspace scenarios | 37 (29 development, 8 held out) | 17 development |
| Plugin-eval cases | 102, of which 18 need a sandboxed shell | 28 |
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

**Not ready.** Security and approval were met on one version; the other behaviour gates are undecided.
