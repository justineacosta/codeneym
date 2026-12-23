---
name: bug-fix
summary: Fix a defect - reproduce, find the root cause, regression test, fix, verify.
triggers: [this is broken, fails with, regression, crash when, wrong result]
anti_triggers: [just explain why, add a feature]
min_level: 1
default_track: standard
skills: [debug, test-first, verify, review]
agents: [reviewer, researcher, browser-tester]
modules: [integrations, verify, report]
parallel: none
next: [ship]
---

# Bug fix

## Use when

Something is wrong and should be fixed. Understanding only → `investigate`. Slowness → `performance`.

## Inputs and preconditions

The symptom and how to reproduce it (or what is known).

## Steps

1. `debug`: reproduce, form hypotheses, find the root cause (`principles/change.md`).
2. `test-first`: a regression test that fails for the right reason.
3. Fix the cause with the smallest change.
4. `verify`: the regression test and the project checks pass; a bug seen in a page is gone there too.
5. `review` when the fix isn't trivial or touches a risky area.

## Parallelism

None. Root-cause work is serial.

## Checkpoints

The reproduction is recorded failing. The regression test goes red, then green.

## Verification

Failing-then-passing output for the regression test; project checks pass; `cli check-bar` clean.

## Done when

The reproduction passes, the regression test exists and the checks pass.

## Failure and recovery

Three failed fixes → stop, question the premise, and talk to the user (`debug` skill rule).

## Reply

What was broken. Root cause. Fix. Evidence (failing then passing). NOT CHECKED. Status of the fix.
