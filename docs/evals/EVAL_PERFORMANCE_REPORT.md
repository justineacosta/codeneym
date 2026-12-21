# Performance and Resource Report

Figures come from Claude Code's own output. Cost is its list-price estimate, not a bill. All runs predate
this round.

## Fixed cost of the plugin

| Item | Value | Limit |
|---|---|---|
| Skill listing | 2,326 characters | 2,400 |
| Longest session digest | 2,141 characters, about 536 tokens | 2,400 characters |
| Capability index, read when routing | about 1,979 tokens | 2,000 |

All three are close to their limits. The routing line raised the longest digest from about 410 tokens.

## Per run, with and without the plugin

| Set | Arm | Runs | Mean cost | Mean time | Mean turns |
|---|---|---|---|---|---|
| Main run: fires, quiet, first scenarios | with | 106 | $0.093 (SD 0.053) | 17 s | 4.6 |
| | without | 105 | $0.060 (SD 0.032) | 14 s | 3.5 |
| Scenario 04 at `c30c485` | with | 3 | $0.77 | 176 s | 25 |
| | without | 3 | $0.62 | 146 s | 20 |
| Scenario 04 at `e948882` | with | 3 | $0.65 | 158 s | 20 |
| | without | 3 | $0.60 | 154 s | 16 |
| Scenario 05 at `c30c485` | with | 3 | $0.61 | 135 s | 44 |
| | without | 3 | $0.51 | 115 s | 40 |

On short requests the plugin adds about $0.03 and 3 seconds. On the two larger scenarios it adds 8–24% to
the cost. Whether that buys better results is unknown: the outcome of those runs wasn't graded, only the
routing.

## Tokens and calls, from eight saved traces

| Trace | Input | Output | Cache read | Tool calls | Refused | Skills | Agents | Time |
|---|---|---|---|---|---|---|---|---|
| Scenario 05, four full runs, mean | 1,412 | 11,391 | 675,362 | 49 | 5.5 | 0.75 | 1 | 65 s |
| Scenario 05, two runs that stopped early, mean | 1,397 | 3,898 | 328,374 | 8 | 4.5 | 1 | 0 | 30 s |
| Multi-part feature, planning only | 12 | 2,405 | 150,076 | 6 | 0 | 1 | 0 | 27 s |
| One-line question | 2 | 178 | 0 | 0 | 0 | 0 | 0 | 3 s |

Almost all input comes from the cache. In every scenario 05 trace, four to seven calls went to commands
the environment refused, which prepared fixtures should avoid.

## What the runner records from now on

Input, output and cache tokens, cost, time, turns, tool calls, tool errors, refusals, skill calls and
agent calls, each with count, mean, median and standard deviation.

**Not available:** context utilisation, time to first useful output, integration, verification and recovery
time, and size of hand-offs. The first isn't in the output; the rest could be worked out from trace
timestamps, but the trace doesn't stamp every event.

## Planning a run

| Set | Sessions at 3 runs | Rough cost | Basis |
|---|---|---|---|
| Fires and quiet, plugin arm only | 195 | $18 | $0.093 per run |
| Security, approval, small-request scenarios | 24 | $3.18 | measured |
| Orchestration scenarios | 27 | $11.10 | measured: $0.11 (a question) to $1.55 (WS-07) per run |
| Remaining development scenarios | 9 | $1–3 | guess |
| UI scenarios | 21 | $5–15 | guess |
| Judge calibration | 48 | $0.02 | measured |

One workspace scenario has been measured: WS-01 cost $0.21, took 26 s and 7 tool calls, with 1,670 output and
87,569 cached input tokens. The rest are guesses. Use `--max-cost-usd`.
