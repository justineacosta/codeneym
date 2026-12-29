---
name: multi-phase
summary: Deliver work that spans phases, pull requests or sessions, with a phase plan and checkpoints.
triggers: [in several phases, multiple pull requests, across sessions, large migration]
anti_triggers: [quick fix, one small change]
min_level: 4
default_track: full
skills: [define, plan, verify]
agents: [plan-critic]
modules: [decompose, approvals, recover, report]
parallel: optional
next: [ship]
---

# Multi-phase

## Use when

The work needs several phases, pull requests or sessions.

## Inputs and preconditions

A goal big enough to phase; the user available for approvals between phases.

## Steps

1. `define` the goal and acceptance criteria; get approval.
2. `plan` the phases: goal, dependency graph, landing order and files per phase; have
   `codeneym:plan-critic` critique it.
3. `cli run init --work <id> --level 4 --playbook multi-phase` (before the approval, which is recorded in the run).
4. Approval of the phase plan (`orchestration/approvals.md`, with `cli run approve`). For each phase, run the matching
   playbook (`feature`, `refactor`, …) and record the hand-off with `cli run handoff --work <id> --playbook <name> <ledger>`.
   When `run check` passes and the phase is committed (with the user's yes), the next phase's review starts there.
5. After each phase: `verify`, then `cli run checkpoint --work <id> --note "phase <n> done" --next "<phase>"`.
6. Final integration verification across phases.
7. Report.

## Parallelism

Phases with no dependency between them may run in parallel worktrees under the L3 rules.

## Checkpoints

Each phase VERIFIED, then a checkpoint. Between sessions, the `pickup` command resumes.

## Verification

Each phase's evidence plus a final run of the whole project's checks.

## Done when

All phases are VERIFIED or explicitly DEFERRED with the user's agreement.

## Failure and recovery

A phase fails → `orchestration/recover.md`; replan the remaining phases and re-approve.

## Reply

Phase table with statuses. Evidence per phase. Deferred items. Next phase. ROUTE line.
