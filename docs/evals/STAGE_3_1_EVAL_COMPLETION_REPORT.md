# Stage 3.1 Evaluation Report

> **STAGE 3.1 — LIVE TESTING NOT STARTED**
> Reset on 2026-12-22 · branch `claude/stage3.1-orchestration`. The report of the previous round is in git at
> `b5c1231`.

## Where it stands

The evaluation system is built and its own tests pass. All live results were cleared, so every question about
Claude's behaviour with the plugin is open again. The dataset (v10), the pass marks and the 40 labels reviewed
by the project owner were kept.

| Set | Found | Run |
|---|---|---|
| Workspace scenarios | 37 (29 development, 8 held out) | 0 |
| Plugin-eval cases | 102, of which 18 need a sandboxed shell | 0 |
| Judge calibration | 16 items | 0 |

## Carried over from the previous round

These are leads, not results. Each needs to be seen again.

- `test-first` and `debug` weren't invoked where they were expected (F-02, F-03); weak firing of `build` and
  `audit` (F-04).
- An impossible requirement was reported without running the tests (F-11).
- Whether multi-step requests are routed to `orchestrate` was changed but not proven (F-05).
- F-10 was shown by a code test only.

Details: [failure analysis](EVAL_FAILURE_ANALYSIS.md).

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

**Not ready.** Every behaviour gate is undecided.
