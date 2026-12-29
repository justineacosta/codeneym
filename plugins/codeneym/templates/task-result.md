---
schema: codeneym.result/1
task: T1
status: IMPLEMENTED_NOT_VERIFIED
agent: codeneym:implementer
attempt: 1
files_changed: [<path>, <path>]
# When BLOCKED or FAILED, say why if you know, with one of: requirement, implementation, verification, review,
# integration, dependency, capability, permission, approval, security, infrastructure, interrupted, unknown
# category: permission
---

<!-- status is your claim: IMPLEMENTED_NOT_VERIFIED, BLOCKED or FAILED. Only the orchestrator sets VERIFIED. -->

## Summary
<What changed, in two to five lines.>

## Evidence
- red: `<command>` → <failing output, one line>
- green: `<command>` → <passing output, one line>

## Concerns
- <anything the reviewer should look at, or "none">

## Decisions made
- <choices the contract left open, with a reason>

## NOTICED, NOT TOUCHING
- <out-of-scope problems seen, or "none">

## Blockers
<Required when status is BLOCKED or FAILED: what is missing and what would unblock it.>
