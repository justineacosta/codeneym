---
name: investigate
summary: Answer a read-only question about the code or system with cited evidence; no changes.
triggers: [how does this work, why does it behave like this, where is this handled, is this safe]
anti_triggers: [fix it, implement, change the code]
min_level: 1
default_track: quick
skills: [orient, research]
agents: [Explore, researcher]
modules: [parallel, report]
parallel: optional
next: [bug-fix, feature, decision]
---

# Investigate

## Use when

The user wants to understand behaviour, locate code or assess a claim, and asked for no change.

## Inputs and preconditions

A question and its scope (repo area, feature, failure). A readable repository.

## Steps

1. Restate the question and what evidence would answer it.
2. `orient` for the layout; for a wide question use Explore agents, one area each
   (read-only fan-out, `orchestration/parallel.md`).
3. External facts needed (library behaviour, standards)? `research`, or `codeneym:researcher` for
   several questions at once.
4. Trace the code path and cite `file:line` for each claim; run a command when reading isn't enough.
5. Label confidence for each claim: measured, read, or inferred.
6. If a change is implied, name the next playbook (`bug-fix`, `feature`, `decision`) and stop.
   Don't start it.

## Parallelism

Read-only fan-out for broad questions; no writers.

## Checkpoints

None.

## Verification

Every claim cites code or a command run in this session.

## Done when

The question is answered, or the unknowns are named with where you looked.

## Failure and recovery

Can't find it → say exactly where you looked and what would settle it.

## Reply

Answer first. Evidence (file:line, commands). Confidence per claim. Unknowns. Suggested next step
(not started). Status: answered | partly answered.
