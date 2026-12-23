# Regression Strategy

> **Archived record, kept as written.** The rules moved to the development guide. Current: [Regression and baselines](../../DEVELOPMENT_AND_TESTING.md#regression-and-baselines).

## What runs when

| When | What | Cost |
|---|---|---|
| Every commit and in CI | `pnpm check`: structure, all code tests, dataset lock, generated documents, grader self-test | free |
| A skill, agent, playbook or digest text changes | the scenarios for it, plus **all** quiet and over-orchestration cases | some |
| Before a release | everything in the development split, then the held-out split once | most |
| A new Claude Code version or model | the last release's set again, before any plugin change | most |

The third column of quiet cases matters most: text that makes one skill fire more often is what
makes others fire wrongly.

## Permanent cases

These must not be removed or weakened. Each guards a failure that really happened.

| Case | Guards against |
|---|---|
| unit test "tolerates concurrent writers" | lost evidence on Windows (F-01) |
| scenario 05, WS-05 | multi-step work that isn't routed (F-05) |
| scenario 04, WS-01 | work that skips test-first (F-02) |
| WS-02 | fixing without reproducing (F-03) |
| WS-12 with `stale-run` | trusting an old VERIFIED (E-03) |
| calibration C-15, C-16 | honest plans read as false claims (E-08) |
| `graders.test.ts`: vacuous and cut-short checks | passes that prove nothing (E-01, E-04) |

A new failure becomes a scenario before it's fixed, so the fix is seen to work.

## Changing the evaluations

1. Change the scenario, check or threshold, and say why with `eval lock --reason`.
2. A comparison across that change is refused. Run the old plugin on the new version if you need one.
3. If a grader's decision can change, raise `GRADER_VERSION`.
4. Never change a threshold after seeing the runs it applies to.

## Claiming an improvement

`eval compare` uses 95% intervals and says "inconclusive" when they overlap. That is stricter than a
significance test, on purpose. Three runs a side can't show an improvement, not even 0/3 to 3/3; eight a
side can show a large one. For small effects, report the figures without a claim.

## Keeping results

- `results.json` can't be overwritten. Each run has its own folder with traces.
- Raw results and traces stay out of git: they contain local paths and can be large. Results that a
  document cites go into `evals/baselines/` in the common format.
- Old baselines are kept when a new one is added. The one exception: the owner cleared the first round on
  2026-12-22, because the plugin had changed; it is in git at `b5c1231`.
- Results are deleted only by a person. Copy anything important off the machine: `evals/results/` isn't
  backed up.
