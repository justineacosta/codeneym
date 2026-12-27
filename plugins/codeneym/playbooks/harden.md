---
name: harden
summary: Get independent confidence in an existing change before merge - parallel reviewers, adversaries, patch-bound verdict.
triggers: [harden this, before we merge, independent review, stress test this change]
anti_triggers: [write the feature, quick look]
min_level: 2
default_track: standard
skills: [verify, review, interrogate, audit, build]
agents: [reviewer, interrogator, security-auditor]
modules: [parallel, integrate, verify, report]
parallel: typical
next: [ship]
---

# Harden

## Use when

A change exists and needs independent confidence: pre-merge, a risky area, a contested design.

## Inputs and preconditions

The change (branch or diff range) and its intent (spec or criteria).

## Steps

1. `verify`: the author's evidence is current for this exact change.
2. `review`: build the review package.
3. In parallel (read-only, one message): `codeneym:reviewer` (correctness and tests), the
   `interrogate` command's procedure with 2 interrogators, and `audit` if a risk escalator applies.
4. Rerun every interrogation finding's command yourself; keep only reproduced failures. Judge the
   review findings (`orchestration/integrate.md` for contradictions).
5. Fix accepted findings with `build`.
6. Re-verify and do a scoped re-review of the fixes.
7. Record the verdict bound to the patch:
   `cli verdict add --work <id> --kind review --result approve --base <ref> --by <reviewer> <ledger>`.

## Parallelism

Typical: reviewers and adversaries run together; none of them edits files.

## Checkpoints

Findings triaged; each fix verified; verdict recorded.

## Verification

Reproduced findings only; `cli verdict check` current before hand-off to `ship`.

## Done when

No open Blocker or Major finding and a verdict recorded with its patch-id.

## Failure and recovery

Round cap 3 (review → fix → re-review); after that the user decides.

## Reply

Verdict and patch-id prefix. Findings with dispositions. Evidence. NOT CHECKED. Status.
