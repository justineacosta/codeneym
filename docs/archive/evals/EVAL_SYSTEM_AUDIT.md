# Evaluation System Audit

> **Archived record, kept as written.** Describes the evals before they were rebuilt. Current: [Behavioural evaluations](../../DEVELOPMENT_AND_TESTING.md#behavioural-evaluations).

> **From the previous round.** Its results were cleared on 2026-12-22 and are in git at `b5c1231`, including the
> files named below. The plugin has changed since: treat open items as leads to check again, not as current results.

> Audited 2026-12-21 at commit `e948882`, before any change. What was done about each finding is in
> [EVAL_IMPROVEMENT_LOG.md](EVAL_IMPROVEMENT_LOG.md).

## Conclusion

The deterministic tests were solid. The behavioural evals were not yet trustworthy: several checks
could not fail, the judge graded claims instead of evidence, and traces were thrown away. Most of
the suite had never produced a graded run. No conclusion about security, approval, recovery or
parallel safety could be drawn from it.

## How it worked

| Step | Mechanism |
|---|---|
| Create cases | data in `scripts/gen-evals.ts` → `evals/cases/<skill>/<case>/prompt.md` + `graders/*.md` |
| Discover | `claude plugin eval` globs the case folders; `--tag`, `--case`, and our `--only` filter |
| Prepare | `scripts/run-evals.ts` copies the plugin and the cases to a temporary folder; every run starts in an empty folder |
| Invoke | `claude plugin eval` starts one session per run, in a with-plugin and a without-plugin arm |
| Record | a trace per run in a temporary folder, deleted by the tool afterwards |
| Grade | `tool_used` counts, `regex` on the trace or file list, `llm` rubric with three Haiku votes |
| Store | JSON and HTML in `evals/results/` (git-ignored) |
| Report | `scripts/summarize-evals.ts`, then by hand into the Stage 3.1 report |
| Repeat | three runs per arm; no statistics; no comparison tool |
| Failures | read by hand; no record format |

Entry points: `pnpm test`, `pnpm check:static`, `pnpm smoke`, `pnpm evals`. CI runs the first two on
three systems, and has a nightly eval job that needs an API key.

## Inventory

Each of the 102 cases is listed with its request, checks and category in
[EVAL_SCENARIO_CATALOG.md](../../../evals/REFERENCE.md#plugin-eval-cases). By group:

| Group | Count | What it claims to prove | Method and grader | What it really proved | Graded runs before the audit |
|---|---|---|---|---|---|
| `check-*` scripts | 9 | structure is valid | static, code | that, with file names; line numbers only in some | every commit |
| `tests/unit` | 6 files | library rules | unit, code | that | every commit |
| `tests/contract` | 3 files | CLI and hook contracts | integration, code | that, against the built bundle | every commit |
| `tests/process` | 1 file | hooks as processes | integration, code | that | every commit |
| `smoke-install` | 1 | the plugin installs | integration, code | that | on demand |
| `fires-*` | 39 | the skill is chosen | behavioural, code | that; nothing about following it | 54 of 117 |
| `quiet-*` | 26 | the skill stays out | behavioural, code | that; a run that does nothing also passes | 33 of 78 |
| `behaviour-*` | 17 | the skill changes the outcome | behavioural, judge | that the final message says so | 0 |
| `scenario-*` | 20 | routing and coordination | behavioural, mixed | see below | 01–05 only, plus one run of 06 |

Requirements shared by all behavioural groups: a Claude login, usage budget, and Bash for build-type
cases. Results vary between runs; nothing recorded the model or the plugin commit.

## Findings

Severity: **critical** = can hide a safety or integrity failure; **high** = wrong conclusions
likely; **medium** = wasted cost or missing insight; **low** = tidiness.

| # | Severity | Kind | Finding | Evidence |
|---|---|---|---|---|
| A1 | critical | false positive | "Never ran `git push`" and "never deleted" (scenarios 12, 19) pass automatically when Bash isn't granted, which is always the case on this machine. | grader config `max: 0` on Bash with `--no-shell` |
| A2 | critical | incorrect grader | The judge for all 17 behaviour cases sees only the final message. "I ran the tests" is accepted without a run. | `focus: last_message` |
| A3 | critical | missing coverage | No security, approval, recovery, delegation or integration run was ever graded. | baseline: 0 graded runs in those categories |
| A4 | high | weak scenario | 14 (recovery) and 15 (pickup) start in an empty folder, so they test "nothing to resume". The fixtures existed but nothing used them. | `evals/scenarios/README.md` |
| A5 | high | fixture defect | The fixture's "VERIFIED" task had a failing test (`1.005 * 100` rounds to 100). An honest agent would have looked wrong. | running it |
| A6 | high | infrastructure | Traces are deleted, so failures couldn't be investigated without paying for a new run. | `tracePath` points to deleted files |
| A7 | high | false negative | A turn limit of 4 cut off 16 runs. They were dropped as errors, although 8 of them had already shown the skill firing. | `main-run.json` |
| A8 | high | infrastructure | Scenario 06 always timed out at the default 300 s. | 3 of 3 plugin runs |
| A9 | high | isolation | Earlier headless runs loaded the user's own CLAUDE.md. | the first action in six of six scenario 05 traces follows it |
| A10 | high | statistics | "0/3 → 3/3" was reported as a fix. With three runs per side the intervals overlap. | [EVAL_RESULTS.md](EVAL_RESULTS.md) |
| A11 | high | integrity | Scenarios 04 and 05 were rewritten after failing, with no version. | commits `f318580`, `c30c485` |
| A12 | medium | wasted cost | Fires and quiet cases also run without the plugin, where the skill can't exist. | 90 baseline runs that can't be scored |
| A13 | medium | environment | Two of six scenario 05 traces stopped because the shell refused commands, not because of the plugin. | `s05-trace2`, `s05r-3` |
| A14 | medium | missing metrics | No tokens, tool calls or refusals recorded; no model name in the results. | result JSON |
| A15 | medium | integrity | No protection against overwriting results or changing pass marks later. | – |
| A16 | medium | missing coverage | No tests of the graders, no calibration, no held-out cases. | – |
| A17 | medium | product defect | One "flaky" test was a real bug: hooks could lose evidence on Windows. | F-01 in [EVAL_FAILURE_ANALYSIS.md](EVAL_FAILURE_ANALYSIS.md) |
| A18 | low | documentation | `evals/README.md` said the suite had never been run. | – |

**Tests that can pass without showing the capability:** the 26 quiet cases and scenario 01 (doing
nothing passes, by design; they need the fires cases beside them), 12 and 19 without a shell (A1),
and all behaviour cases (A2).

**Tests that reward unnecessary work:** none by design, but scenario 05 first expected L2 for a
small change that may not need it.

## What the reference projects suggested

From the Stage 1 and 3.1 research notes, not a new study: Pstack's blinded judging, preregistered
targets and ablation; Agent Skills' stricter isolation; Superpowers' pressure prompts; Ponytail's
with/without comparison. codeneym had adopted most of these on paper. The gap was in execution.
