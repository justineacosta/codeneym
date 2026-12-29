---
name: ship
summary: Bring verified, reviewed work to an integration point - pull request, merge or tag - on the user's choice.
triggers: [ship it, open a pull request, merge this, cut a release]
anti_triggers: [still implementing, not tested yet]
min_level: 1
default_track: standard
skills: [verify, review, document, release]
agents: [reviewer]
modules: [verify, approvals, report]
parallel: none
next: []
---

# Ship

## Use when

The work is done and should reach a pull request, a merge or a tag.

## Inputs and preconditions

Verified work on a branch; the user's choice of integration.

## Steps

1. `verify`: evidence is current for the exact change.
2. `document` the changelog and any user-facing docs, and the version if this is a release: before the review,
   so that they don't undo it.
3. Review verdict present and current (`cli verdict check --work <id> --base <ref>` when a run
   exists), or run `review`. With a run: `cli run check --work <id> <ledger>`, then close it with
   `cli workspace update --work <id> --phase done <ledger>`.
4. `release` (the `/codeneym:release` command): the user picks pull request, merge, keep or tag.
   Pushing always needs the user's yes.
5. Report.

## Parallelism

None.

## Checkpoints

Evidence current; verdict current; the user's explicit choice.

## Verification

Checks pass on the final state; verdict matches the current patch-id.

## Done when

The chosen action is done, with its URL, SHA or tag.

## Failure and recovery

Push rejected → never force; report and ask. Stale verdict → re-review the change.

## Reply

Evidence. Verdict. Action taken with URL, SHA or tag. Rollback note. Status.
