---
name: approvals
purpose: Decide what needs the user's explicit yes, propagate approvals and declines to delegates, and present choices.
read_at: any phase (approval gate)
---

# Approvals

## Purpose

Keep the user in charge of consequential actions, including in delegated and autonomous work.

## When to read

At the approval gate after planning; before any always-human action; whenever a worker returns
BLOCKED with a decision.

## Inputs

The plan, the track, the user's earlier answers, `run.json` (declined actions).

## Procedure

1. **Always-human actions** (never autonomous, never delegated without a fresh yes): push, force
   anything, publish, deploy, delete outside the work item's files or anything git has no copy of (untracked,
   not ignored), data migrations on shared systems, changing files outside the project, settings or credentials, spending money, sending
   messages for the user.
2. **Gates:** full track → spec and plan approval (A1/A2 in the `define` and `plan` skills).
   L3+ → confirm the task plan before the first dispatch when it changes files outside what the
   user named. Parallel writers → the checkpoint commit needs a yes.
   After a yes to the tasks, record it: `cli run approve --work <id> --note "<the user's words>"`. On the full
   track `cli task dispatch` refuses without one, Claude Code asks the user to confirm the command, and a
   changed contract needs a new yes. Inside the scope of an armed autopilot the arming counts.
3. **Inheritance:** a delegated task never needs less approval than its parent. Copy the user's
   limits into the contract's `permissions` and `approval_required`.
4. **Declines propagate:** when the user says no to an action, record it:
   `cli run decline --work <id> --action "<action>"`. Later contracts list it automatically.
5. **Workers ask through you.** A worker returns BLOCKED with the decision; only the main thread
   asks the user. Never answer for the user.
6. **How to ask:** one decision per question; options with their trade-offs; your recommendation
   first; what happens if they decline.
7. A hedged reply ("sure, I guess", "maybe") is not approval: ask once more, plainly.

## Outputs

A clear yes or no per decision, recorded in the journal (`cli journal add --event "approval" …`).

## Checks

- Autonomy never widens permissions: an armed run still stops for every always-human action.
- An approval covers the action asked about, in this run; it doesn't carry to similar actions later.

## Failure handling

No answer and the work can't proceed → pause safely (`skills/pickup/SKILL.md`, pause) and report
what's waiting on the user.
