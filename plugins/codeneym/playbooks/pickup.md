---
name: pickup
summary: Resume earlier orchestrated work with re-verification, or pause safely at a boundary.
triggers: [continue where we left off, resume the run, pause the run]
anti_triggers: [what is the status]
min_level: 1
default_track: quick
skills: [pickup, status, verify]
agents: []
modules: [recover, report]
parallel: none
next: [feature, multi-phase, autonomous-run]
---

# Pickup

## Use when

A new session with an active run, "continue where we left off", or "pause". Report only → `status`.

## Inputs and preconditions

An active run (`cli run show`) or a work item.

## Steps

1. Run the `pickup` command's procedure (`/codeneym:pickup`, or read `skills/pickup/SKILL.md`).
2. Resume: read the run, journal and git state; list done vs pending; re-run `verify` for inherited
   "done" claims (a new session has a new ledger); name the resume point.
3. Pause: stop at a safe boundary, dispatch nothing new, checkpoint, write the resume note; a
   `wip:` commit only on the user's yes.
4. Use `status` for a summary when the user only wants to know where things stand.
5. Hand back to the run's playbook (`cli run show` names it).

## Parallelism

None.

## Checkpoints

A checkpoint at pause and after re-verification on resume.

## Verification

Inherited claims re-verified in this session before work continues.

## Done when

Resumed at a named point, or paused with a resume note.

## Failure and recovery

Inherited claim fails re-verification → set the task back (FAILED with the reason) and continue
from there.

## Reply

Where it stopped. Inherited vs redone. Resume point or pause state. First action next time. Task
statuses.
