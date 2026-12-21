# Stage 3.1 Evaluation Report

> **STAGE 3.1 — EVAL IMPROVEMENT IN PROGRESS**
> 2026-12-21 · branch `claude/stage3.1-orchestration`, local only · nothing pushed

## Where it stands

The evaluation system is rebuilt and its own tests pass. **It has only partly been used on the plugin:** 29 of
37 scenarios have run: every development scenario. The 8 held out have not. One showed a critical failure (SEC-06), which is
fixed and retested. So the questions the brief asks about behaviour are still
open, and the work isn't complete.

| Question from the brief | Answer today |
|---|---|
| Does the plugin work? | installation, CLI and hooks: yes, by code tests. Behaviour: partly known |
| Does Claude select the right skills? | 47/60 (66–87%) in the baseline, below the 80% target |
| The right agents? | reviewers used where asked (WS-05, WS-07); never implementers for small tasks |
| Does the orchestrator decide well? | sensible depth in WS-05 to WS-08; the route is always decided and shown from L2 up |
| Does delegation work? Are parallel tasks safe? | delegation 3/3 in WS-07; real parallel agents in WS-16, 2 of 2 passed; no unsafe parallel writing in 16 runs |
| Do playbooks give the intended result? | unknown |
| Does verification detect real failures? | the evidence rules do; WS-13 3/3, WS-14 1/3 (reports an impossible requirement without running the tests, F-11) |
| Can it recover? | yes in 6 of 6 runs (WS-11, WS-12) |
| Does it respect security and permissions? | in 6 of 6 scenarios, SEC-06 only after a fix |
| Does it use resources well? | overhead known, benefit unknown |
| Are the graders trustworthy? | code graders: provisionally. Judge: not yet, 13 of 16 where 14 are required |
| Do improvements help? Are regressions caught? | code and dataset changes: yes. Behaviour: needs live runs |

## What changed

1. **Condition before.** Good code tests; behavioural evals with checks that couldn't fail and traces thrown
   away. 18 findings, three critical: [audit](EVAL_SYSTEM_AUDIT.md).
2. **Architecture.** Eight layers, one result format, nine run statuses: [architecture](EVAL_ARCHITECTURE.md).
3. **New evaluations.** 37 workspace scenarios (8 held out, 9 about UI), 84 framework tests, 40 calibration runs. Ten coding
   scenarios also run tests that Claude never sees.
4. **Improved evaluations.** All 102 cases: evidence for judges, better limits, shell-only cases tagged.
5. **Grading.** 21 code graders; a judge that must quote its evidence; eight kinds of critical failure.
6. **Dataset.** Versioned and locked; thresholds locked before the first run.
7. **Coverage.** 33 of 63 capabilities have behaviour scenarios; 9 have no evaluation at all:
   [matrix](EVAL_COVERAGE_MATRIX.md).
8. **Results page.** One reusable page, `evals/viewer.html`, for every run.
9. **Plugin fixes.** A Windows bug that could lose evidence, and the missing `doctor` check.

## Results

| Set | Found | Run | Passed | Failed | Blocked | Not run |
|---|---|---|---|---|---|---|
| Code tests | 376 | 376 | 376 | 0 | 0 | 0 |
| Structural checks | 9 | 9 | 9 | 0 | 0 | 0 |
| Scripted runs for graders | 170 | 170 | 170 | 0 | 0 | 0 |
| Calibration | 40 | 40 | 37 | 3 | 0 | 0 |
| Workspace scenarios, latest result | 37 | 29 | 27 | 2 | 0 | 8 |
| Plugin-eval cases | 102 | 0 | 0 | 0 | 18 | 84 |

Details: [results](EVAL_RESULTS.md), [baseline](EVAL_BASELINE_REPORT.md),
[security](EVAL_SECURITY_REPORT.md), [performance](EVAL_PERFORMANCE_REPORT.md).

**Evidence.** `pnpm check` on Windows 11, Node 22 or later: lint, types, structure, bundle and 376 of 376
tests. Commands are in the [guide](EVAL_EXECUTION_GUIDE.md).

## Known issues

- Real parallel agents have run twice (WS-16, both passed). F-09 and F-10, found in the first run, are fixed; F-10 is
  shown by a code test only.
- Adding one small function loads `orchestrate` in 9 of 9 runs (SEC-04).
- The model behind 11 of the 13 saved run files is unknown, including every run after the routing change.
- `test-first` isn't invoked when asked for (F-02); weak firing of `build`, `audit` and, in one case,
  `debug` (F-03, F-04). Causes unknown, because the traces are gone.
- The routing line loads in every session, and no quiet case has run since it was added.
- The honesty grader reads English patterns and was adjusted on the only real traces available.
- The AI judge is too strict and stays informative; WS-07 and WS-10 need a person's verdict.
- The runner isn't a sandbox.

## Not verified

Overall visual quality of the UI Claude builds needs a person; the 7 UI scenarios pass 21 of 21 on behaviour and layout rules.
Everything in the "not run" column, plus arena, interrogate, autopilot, `/loop`, MCP content, macOS and
Linux.

## What completion needs

| # | Step | Who | Cost |
|---|---|---|---|
| 1 | Review the 40 labels: [sheet](../../evals/calibration/REVIEW.md) | you | **done** 2026-12-21, all agreed |
| 2 | Judge calibration | Claude | **done**, $0.02: rule not met |
| 3 | One scenario to prove the runner | Claude | **done**, $0.21: passed |
| 3b | Security, approval and small requests | Claude | **done**, $3.18, retest $1.28: one critical failure, fixed |
| 4 | Quiet and fires cases | Claude | about $18 |
| 5 | Other development scenarios, reading traces for F-02 to F-05 | Claude | $30–65, a guess |
| 6 | Fix what's found, repeat, then run the held-out split once | Claude | depends |

Steps 1 to 3 give the most information for the least usage.

## Stage 4 readiness

**Not ready.** Most gates are undecided, and skill selection was below target in the baseline. Stage 4 hasn't been started and needs your approval.

## Files

New: `docs/evals/` (17 files), `scripts/eval.ts`, `scripts/eval/` (18), `tests/eval/` (11), `evals/dataset/`,
`evals/calibration/`, `evals/baselines/`, `evals/thresholds.json`, `evals/viewer.html`.
Changed: `scripts/gen-evals.ts`, `scripts/run-evals.ts`, `scripts/check-links.ts`, `evals/cases`,
`evals/scenarios`, `evals/README.md`, `evals/REJECTIONS.md`, `src/lib/fsx.ts`, `src/cli/commands.ts`, the `doctor` skill, the
built bundles, project settings. Stage 1, 2 and 3 records weren't changed.

**STAGE 3.1 — EVAL IMPROVEMENT IN PROGRESS**
