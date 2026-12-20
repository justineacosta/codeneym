---
name: performance
summary: Improve a measured metric - baseline, locate, one change at a time with before/after numbers.
triggers: [too slow, speed up, reduce latency, memory usage, takes too long]
anti_triggers: [wrong output, crash]
min_level: 2
default_track: standard
skills: [orient, debug, build, verify]
agents: [verifier, implementer]
modules: [parallel, verify, report]
parallel: optional
next: [ship]
---

# Performance

## Use when

Slowness or resource use that can be measured, or a metric target.

## Inputs and preconditions

The metric, the target (if any), a repeatable workload.

## Steps

1. `orient` the hot path. Baseline: same input, at least 5 runs, median and range; record the
   command (`codeneym:verifier` for long or noisy runs).
2. Locate with `debug` techniques (profile, bisect, instrument).
3. List hypotheses cheapest first: don't do it → do it less → do it cheaper.
4. `build` one change at a time; re-measure; keep it only if the gain is outside the noise,
   otherwise revert.
5. `verify` that functional checks still pass.
6. Report numbers (`principles/verification.md`: explain the number).

## Parallelism

Optional at L3: independent hypotheses in separate worktrees, only when each is measurable alone.

## Checkpoints

Baseline recorded. Every kept change has before and after numbers.

## Verification

Measurements with method and variance; functional checks pass.

## Done when

The target is met, or you stopped with the best result and the reason.

## Failure and recovery

Noisy numbers → more runs or a quieter machine. No improvement → report what was tried.

## Reply

Baseline → final (Δ%). Kept vs reverted changes. Method. Status against the target. NOT CHECKED.
