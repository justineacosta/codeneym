---
name: recover
purpose: Handle failures, retries, replanning, interrupted work and the autonomy loop step.
read_at: recover
---

# Recover

## Purpose

Fail in a bounded, visible way: retry within limits, replan on new facts, stop and report when
stuck. Never "mostly done".

## When to read

When a task fails verification, an agent errors, integration conflicts, the plan turns out wrong,
a session was interrupted, or an autonomous iteration ends.

## Inputs

The failure (output, result file, journal), the run state, attempt counts.

## Procedure

| Failure | Response | Limit |
|---|---|---|
| Task verification fails | `cli task set-status --status FAILED --category <kind> --reason "<failure>"`, re-dispatch with the failure summary to a **fresh** agent | 3 attempts (CLI-enforced; deferring doesn't reset them), then BLOCKED + user, who may agree to a new task |
| BLOCKED, or FAILED over permission, approval or security | the user decides; then `cli task dispatch … --decision "<what was decided, by whom>"` | never decide it yourself |
| `run show` says a VERIFIED task's files changed | undo the change, or run the checks (L3+: a new review) and set VERIFIED again; no attempt is used | — |
| A VERIFIED task fails later | the same `set-status --status FAILED`; the CLI names the tasks that wait for it. Repair and verify it before those | as above |
| Agent error or no result | retry once; then main thread, labelled "not independent" | 1 retry |
| Capability unavailable (agent, tool, web, `gh`) | use the fallback from `orchestration/routing.md`; mark NOT CHECKED where nothing substitutes | no loops |
| Integration conflict | serialise the two tasks; re-dispatch the later one with the conflict | 1 re-dispatch, then user |
| Plan invalidated by new facts | replan with the `plan` skill; journal the change; full track → re-approve | approval rules |
| Interrupted run (new session, crash) | uncommitted changes plus IN_PROGRESS tasks are treated as IMPLEMENTED_NOT_VERIFIED: collect or reconstruct results, re-verify before continuing | — |
| Same fix failed twice | attack the premise: is the task, the test or the design wrong? (`principles/change.md`) | then ask |

**Autonomy loop step** (only when `cli run show` says autonomy is ARMED):
1. Pick the smallest next unit (a ready task, or the next playbook step).
2. Execute it through its playbook steps; verify; `cli run checkpoint --work <id> --note "<unit>" --next "<next>"`.
3. Evaluate the predicate by **running it** (a command predicate), or by `cli run show` (all tasks
   VERIFIED).
4. Record: `cli run autonomy tick --work <id> --outcome pass|fail|done <ledger>`. `done` is refused while the
   goal isn't shown to be reached: record `pass` or `fail` and go on. If it prints `STOP`, stop and
   report. Also stop at once for any stop condition in the contract or an always-human action
   (`orchestration/approvals.md`).

## Outputs

Retries, a revised plan, or a stop with exact statuses and the reason.

## Checks

- Every retry carries the previous failure in one short paragraph, not the whole history.
- A DEFERRED task needs the user's agreement or a plan decision, with `--reason`.

## Failure handling

Stuck after the limits → stop, report what is VERIFIED, what isn't, what you tried, and the
decision the user needs to make.
