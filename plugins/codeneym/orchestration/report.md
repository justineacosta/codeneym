---
name: report
purpose: Final report skeleton, status vocabulary, evidence table and NOT CHECKED rules for orchestrated runs.
read_at: report
---

# Report

## Purpose

End every orchestrated run with a report the user can trust at a glance: exact statuses and real
evidence.

## When to read

At the end of a run, at a pause, and when autonomy stops.

## Inputs

`cli run show --work <id>`, the evidence table, verdicts, the journal, the playbook's Reply section.

## Procedure

Use the playbook's `## Reply` contract, in this order where it applies:

1. **Outcome** in one or two sentences (what is now true).
2. `ROUTE:` line as announced (and any escalation).
3. **Tasks** with exact statuses from `cli run show` (NOT_STARTED, IN_PROGRESS, BLOCKED, FAILED,
   IMPLEMENTED_NOT_VERIFIED, VERIFIED, DEFERRED). No "mostly done".
4. **EVIDENCE** table: criterion → command → outcome (pass/fail, generation). Findings from
   `check-bar` with their justification.
5. **Review verdicts** with the patch-id prefix and who gave them; "not independent" where the main
   thread reviewed.
6. **NOT CHECKED:** what couldn't be verified and why.
7. **Open decisions** for the user, and the next step.
8. Take the statuses from `cli run check --work <id> <ledger>`: name every condition that is open, waived or
   accepted. Don't write "complete" while one is open.
9. `cli run checkpoint --work <id> --note "report"` so a later `pickup` starts from here. When the run is finished,
   close it: `cli workspace update --work <id> --phase done <ledger>`. It refuses while a condition is open;
   `--reason` closes it with open points, only if the user agrees.

## Outputs

The report in the reply; a final checkpoint.

## Checks

- Every claim of success points to a command run in this session (or a recorded waiver).
- Statuses come from the CLI, not from memory of what agents said.

## Failure handling

Missing evidence → say NOT CHECKED; never fill the gap with confidence.
