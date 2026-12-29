---
name: autonomous-run
summary: Run a long task unattended within an armed contract - checkable predicate, limits, stop conditions.
triggers: [keep going until, run autonomously, autopilot]
anti_triggers: [just do it once, quick fix]
min_level: 4
default_track: standard
skills: [autopilot, orchestrate, verify]
agents: [implementer, verifier]
modules: [recover, approvals, report]
parallel: optional
next: []
---

# Autonomous run

## Use when

Only after the user armed it with `/codeneym:autopilot`. "Just do it" is not arming.

## Inputs and preconditions

An autonomy contract (goal, predicate, scope, limits, ceiling, stop conditions) validated by the
CLI and armed after the user's clear yes.

## Steps

1. `autopilot`: show the contract, get one clear yes, `cli run autonomy arm`.
2. Each iteration (`orchestrate continue`, or the `/loop` line that `autopilot` printed if the user
   started a loop): the autonomy loop step in `orchestration/recover.md` (smallest next unit →
   its playbook steps → `verify` → checkpoint → evaluate the predicate by running it → tick).
3. Stop when the predicate passes, a limit or stop condition fires, or an always-human action is
   needed (`orchestration/approvals.md`).
4. Before calling the goal reached: an independent review of the whole change (`orchestration/verify.md`), then
   `cli run check --work <id> <ledger>`.
5. Report.

## Parallelism

Optional, per iteration, under the normal L3 rules.

## Checkpoints

Every iteration: checkpoint and journal line.

## Verification

The predicate is shown passing by running it; each unit has its own evidence.

## Done when

The predicate passes, or the run stopped with the reason.

## Failure and recovery

Failed iteration → revert or fix within limits; the CLI stops the run at the consecutive-failure
limit.

## Reply

Predicate state. Iterations. Units kept and discarded. Evidence. What needs the user. Status.
