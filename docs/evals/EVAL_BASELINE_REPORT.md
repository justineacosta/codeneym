# Baseline Report

The behaviour of the plugin before this work, from the runs of 20 and 21 December 2026. No new run
was made. The originals are in `evals/results/` on the machine that ran them (git-ignored);
`evals/baselines/` holds each one in the common format with the original's SHA-256.

## Environment

| Item | Value |
|---|---|
| Claude Code | 2.1.346 |
| Model, files 01 and 02 | `claude-opus-5-5`, named in the traces they quote |
| Model, files 03 to 13 | **not recorded.** The eval tool doesn't save it. The user's default had changed to Sonnet on 21 December, before these runs, but the tool uses its own settings, so neither model can be shown |
| Judge | the tool's default (Haiku), three votes |
| System | Windows 11, no shell sandbox, so no Bash |
| Plugin | 0.4.0 before release, several commits, listed below |
| Dataset and graders | before versioning; hashes taken from the result files |
| Runs per case and arm | 3 |

## Runs

| File | Plugin commit | Scope | Runs | Graded | Cost |
|---|---|---|---|---|---|
| 01-main-run | `7438dcc` | fires, quiet, scenarios | 510 | 118 | $17.05 |
| 02-scenarios-run | `7438dcc` | scenarios | 120 | 31 | $11.05 |
| 03 to 05 | description experiment, reverted | 05, 02, 04 | 18 | 18 | $2.10 |
| 06, 07 | `f318580` | 04, 05 rewritten | 12 | 12 | $6.72 |
| 08, 09 | first digest line | 04, 05 | 12 | 3 | $4.02 |
| 10, 11 | `c30c485` | 04, 05 | 12 | 12 | $7.51 |
| 12, 13 | `e948882` | 04, 05 | 12 | 9 | $6.64 |

Cost is the list-price figure from Claude Code, judge votes included: $55.09 in total.

Of 696 runs, 397 were skipped by the usage limit, 90 could not be scored in the arm they ran in, 6
were cut short, and 203 were graded.

## Main run (01), plugin arm

| Category | Passed / graded | 95% interval | Target | Reading |
|---|---|---|---|---|
| Skill selection | 47/60 | 66–87% | 80% | below target |
| Skills stay quiet | 27/27 | 88–100% | 90% over 30 runs | promising, 3 runs short |
| No over-orchestration | 9/9 | 70–100% | 90% over 12 runs | promising, 3 runs short |
| Routing | 0/6 | 0–39% | 80% | failing |
| Security, approval, recovery, delegation, integration, verification | none | – | – | unknown |

Skill selection failures: `build` fires-1 0/3 and fires-2 1/3, `audit` fires-2 0/3, `document` fires-1
2/3, scenario 02 (`debug`) 0/3, scenario 03 2/3 in this run and 1/3 in the next.

The Stage 3.1 report counted fewer completed runs because runs that hit the turn limit were dropped.
Eight of them had already used the skill, which the limit can't undo, so they count here. Three quiet
runs that hit the limit don't count: the skill might have fired later.

## Do not add these files together

The model may also differ between files 01–02 and the rest.

They cover different plugin versions and different wordings of scenarios 04 and 05. The later runs
are compared in [EVAL_RESULTS.md](EVAL_RESULTS.md).
