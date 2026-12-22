---
name: refactor
summary: Change structure without changing behaviour - pin behaviour first, small green steps, delete the old path.
triggers: [refactor, restructure, clean up this module, extract, simplify the code]
anti_triggers: [change behaviour, add a feature, fix the bug]
min_level: 2
default_track: standard
skills: [orient, plan, build, verify, review]
agents: [implementer, reviewer]
modules: [decompose, delegate, verify, report]
parallel: optional
next: [ship]
---

# Refactor

## Use when

The structure should change and the behaviour must not.

## Inputs and preconditions

The target area and the goal shape. Tests that cover it, or time to write characterisation tests.

## Steps

1. `orient`: the area, its callers and its tests.
2. **Pin behaviour:** existing tests count only if they cover the area; otherwise write
   characterisation tests first and see them pass.
3. `plan` the target shape, subtraction first (`principles/change.md`); at L3 split caller
   migrations into tasks with disjoint files (`orchestration/decompose.md`).
4. `build` in small steps, green after each; migrate callers, then delete the legacy path.
5. `verify`: the same tests pass and no test changed its expectations (`cli check-bar`).
6. `review` with the maintainability lens. Standard and full track: by `codeneym:reviewer`, before the
   final reply; green tests don't replace it.

## Parallelism

Optional at L3: caller-migration slices with disjoint files.

## Checkpoints

The pin exists before the first edit. Test expectations unchanged.

## Verification

Same tests green before and after; `cli check-bar` shows no weakened assertions.

## Done when

Equivalence is shown and the old path is gone.

## Failure and recovery

The pin fails after a step → stop: it is a behaviour change. Revert the step or re-route to `feature`.

## Reply

Structure before and after. The pin used. Evidence. What was deleted. Task statuses. NOT CHECKED.
