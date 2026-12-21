# Performance and Resource Report

> **No live runs yet.** Cleared on 2026-12-22; the previous figures are in git at `b5c1231`.

## Fixed cost of the plugin

Measured by `pnpm check:context` and `pnpm check:capabilities`, without a model.

| Item | Value | Limit |
|---|---|---|
| Skill listing | 2,326 characters | 2,400 |
| Longest session digest | 2,312 characters, about 578 tokens | 2,400 characters |
| Capability index, read when routing | about 1,979 tokens | 2,000 |

All three are close to their limits.

## Per run, with and without the plugin

Not measured yet.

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
