---
name: verify
purpose: Orchestrate verification by level; evidence, independent review (author is not verifier), interrogation, the bar check and patch-id verdicts.
read_at: verify
---

# Verify (orchestration)

## Purpose

Decide who checks what, so a task becomes VERIFIED only on evidence and, at L3+, an independent
review.

## When to read

After integration, and for each delegated task before marking it VERIFIED.

## Inputs

The integrated change, acceptance criteria, ledger flags, the level and track.

## Procedure

1. **Evidence:** follow the `verify` skill. Run the checks directly so the ledger records them.
2. **Bar not lowered:** `cli check-bar --base <ref before the work>`. Each finding (new skip,
   suppression, deleted test, fewer assertions) is justified in the evidence table or undone.
3. **Independent review** by level:

| Level / situation | Review | Extra |
|---|---|---|
| L0–L1 | per the track (`references/tracks.md`) | none |
| L2, quick track | optional | none |
| L2, standard or full track | `review` skill with `codeneym:reviewer`, before the final reply | `audit` if a risk escalator applies |
| L3 per task | `codeneym:reviewer` on the task's diff (never the task's author) | verifier agent for long suites |
| L3/L4 integrated change | `review` with lenses | `audit` if a risk escalator applies |
| contested or high-risk change, or the `harden` playbook | as above | `interrogate` (2 interrogators) |

4. Record each verdict bound to the reviewed diff:
   `cli verdict add --work <id> --kind review|interrogate|audit --result approve|changes|reject --base <ref> [--head <ref>] [--task <T>] --by <agent> <ledger>`.
   Name the agent that did it: with a record of the session, the CLI refuses an approval by one that never
   finished. A run with a recorded risk needs `--kind audit` by `codeneym:security-auditor`. After the lens workflow use `--by review-lenses`; the report then says that it is unconfirmed.
5. Mark the task: `cli task set-status --work <id> --id <T> --status VERIFIED <ledger>`. The CLI
   refuses without a ledger pass (or waiver) for the current change, and at L3+ without an
   approving review from someone other than the task's owner. The latest such review decides: after
   `changes` or `reject`, fix it and get a new one; an interrogation doesn't replace it. It covers the task's own
   files as reviewed: `cli task integrate` a worktree task first, and review again if those files changed. The
   checks its contract names must have passed too. If you changed them yourself after
   collecting the result, you are an author too: your approval doesn't count, so send them to a reviewer. Don't argue with a refusal; supply the
   missing evidence.
6. Before `ship`: `cli verdict check --work <id> --base <ref>` must say current. It needs a review of the
   whole change, not one per task. Any code change since the verdict makes it stale; re-review the change.
7. Before calling the run finished: `cli run check --work <id> <ledger>`. It answers every condition and says
   what to do about the open ones. `waived` and `accepted` aren't open, but they didn't pass: say so.

## Outputs

An evidence table (criterion → command → outcome), verdicts with patch-ids, VERIFIED tasks, the `run check` result.

## Checks

- Inconclusive is not a pass. A check that couldn't run is NOT CHECKED, with the reason.
- The author's own "done" is a claim; the ledger and the reviewer decide.

## Failure handling

- Check fails → `orchestration/recover.md` (re-dispatch with the failure, fresh agent).
- Reviewer agent unavailable → the main thread reviews and records `--by main`, labelled "not
  independent" in the report. The CLI accepts it only when `main` isn't the task's owner and
  hasn't changed the task's files since collecting them. Otherwise the task stays IMPLEMENTED_NOT_VERIFIED: say so.
