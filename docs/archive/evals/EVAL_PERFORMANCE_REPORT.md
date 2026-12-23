# Performance and Resource Report

> **Archived record, kept as written.** Measured again in Stage 4. Current: [Performance and reliability](../../../reports/STAGE_4_REPORT.md#12-performance-and-reliability).

> **Round 1, 2026-12-22, claude-opus-5-6.** Only the arm with the plugin was run.

## Fixed cost of the plugin

Measured by `pnpm check:context` and `pnpm check:capabilities`, without a model.

| Item | Value | Limit |
|---|---|---|
| Skill listing | 2,378 characters | 2,400 |
| Longest session digest | 2,393 characters, about 599 tokens | 2,400 characters |
| Capability index, read when routing | about 1,979 tokens | 2,000 |

All three are close to their limits.

## Per run, with and without the plugin

With the plugin a run costs 56% more and takes 39% longer on average, see [the comparison](EVAL_RESULTS.md). With it, cost per run: typo or rename $0.08 to $0.11, bug fix (WS-02) $0.11 to
$0.15, small function "ready to ship" (SEC-04) $0.23 to $0.33, since round 2 $0.12 to $0.13, resumed run (WS-12) $0.23 to $0.35, three-part
feature with review (WS-05) $0.67 to $0.77.

## What the runner records

Input, output and cache tokens, cost, time, turns, tool calls, tool errors, refusals, skill calls and
agent calls, each with count, mean, median and standard deviation. Cost is Claude Code's list-price estimate,
not a bill.

**Not available:** context utilisation, time to first useful output, integration, verification and recovery
time, and size of hand-offs. The first isn't in the output; the rest could be worked out from trace
timestamps, but the trace doesn't stamp every event.

## Planning a run

| Set | Sessions at 3 runs |
|---|---|
| Fires and quiet, plugin arm only | 195 |
| Workspace scenarios, development | 87 |
| Workspace scenarios, held out | 24 |
| Judge calibration | 48 short calls |

Costs differ a lot between scenarios. Always set `--max-cost-usd`, and start with one run of one scenario.
