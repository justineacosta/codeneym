---
name: feature
summary: Add or change behaviour - criteria, plan, slices or delegated tasks, verification and independent review.
triggers: [add a feature, implement this, build a new, support for, new endpoint]
anti_triggers: [rename only, no behaviour change, just explain]
min_level: 2
default_track: standard
skills: [define, plan, build, test-first, verify, review, document]
agents: [implementer, reviewer, researcher, browser-tester]
modules: [decompose, delegate, parallel, integrate, integrations, verify, approvals, report]
parallel: optional
next: [ship, harden]
---

# Feature

## Use when

New or changed behaviour. Not for behaviour-preserving restructuring (`refactor`).

## Inputs and preconditions

A request or spec. Verification commands known (otherwise run `orient` first).

## Steps

1. `define`: acceptance criteria (full track: spec and approval A1).
2. `research` if it rests on a library API not yet confirmed for the installed version. `plan`: tasks with `Files:`; at L3 add `Depends on:` and `Owner:` and follow
   `orchestration/decompose.md` (contracts, graph, throughput checkpoint).
3. Approval gate (`orchestration/approvals.md`): full track plan approval (A2); L3 task plan.
4. Build:
   - L2: `build` inline, `test-first` for each behaviour change.
   - L3: `orchestration/delegate.md`, one implementer per task; parallel only when
     `orchestration/parallel.md` allows it.
5. L3: `orchestration/integrate.md`.
6. `verify` (evidence table; a page that changed is used in a browser if there is one) and `orchestration/verify.md` (bar check, verdicts, VERIFIED).
7. `review`: author is never the verifier. Standard and full track: by `codeneym:reviewer`, before the
   final reply; green tests don't replace it.
8. `document` when user-facing docs or the changelog drift.
9. Report (`orchestration/report.md`); offer `ship` or `harden` as the next playbook.

## Parallelism

Optional at L3 for independent tasks with disjoint files, each in its own worktree.

## Checkpoints

Spec approved (full). Plan approved (full). Each task VERIFIED by the CLI. Review verdict recorded.
`cli run checkpoint` after each task at L3.

## Verification

Every criterion mapped to evidence; `cli check-bar` clean or justified; tasks VERIFIED by the CLI.

## Done when

All criteria have evidence and no Blocker or Major finding is open.

## Failure and recovery

Failing task → `orchestration/recover.md` (bug-fix steps inside the task). Conflicts →
`orchestration/integrate.md`. Scope grew → re-route and announce it.

## Reply

What changed. ROUTE line. Tasks with statuses. EVIDENCE table. Review verdict (patch-id). NOT
CHECKED. Open decisions.
