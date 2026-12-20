---
name: prototype
summary: Settle a design or empirical question with cheap throwaway variants before building.
triggers: [try a few approaches, spike this, which approach works, prototype]
anti_triggers: [production-ready, ship it]
min_level: 2
default_track: standard
skills: [research, build, arena]
agents: [implementer, reviewer]
modules: [parallel, approvals, report]
parallel: typical
next: [feature, decision]
---

# Prototype

## Use when

A design or empirical fork is worth settling before real work starts.

## Inputs and preconditions

The decision to settle and the evidence that would settle it. No decision named → no prototype.

## Steps

1. State the decision and the evidence that would settle it (a benchmark, a demo, an API shape).
2. `research` if facts are missing.
3. `build` 2–3 throwaway variants in a scratch folder or worktrees, clearly marked as throwaway.
4. Compare the variants against the stated evidence.
5. Recommend. For a one-way door, offer `arena` (the `/codeneym:arena` command) with its cost
   (3–4×); run it only after the user's yes (`orchestration/approvals.md`).
6. Hand off to `feature` (or `decision`) with the recommendation.

## Parallelism

Typical: variants are independent; each in its own worktree or scratch folder.

## Checkpoints

The decision is named before any variant is built.

## Verification

Each variant is measured against the same stated evidence.

## Done when

A recommendation backed by that evidence.

## Failure and recovery

No variant meets the evidence → say so and reframe the decision with the user.

## Reply

The decision. Variants and their evidence. Recommendation. Where the throwaway code lives. Status.
