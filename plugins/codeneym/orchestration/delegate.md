---
name: delegate
purpose: Dispatch a task to an agent with the right contract, prompt shape, isolation and context package.
read_at: dispatch
---

# Delegate

## Purpose

Hand one task to one worker so it can succeed without the conversation, and get a result the CLI
can check. The rules behind this: `principles/delegation.md`.

## When to read

At Dispatch, for every delegated task (L3/L4; L2 for reviewer/verifier agents).

## Inputs

A validated contract, the run state, the ledger flags.

## Procedure

1. **Choose the agent** from the index: implementer (code for one task), reviewer (independent
   review, never the author), interrogator (adversarial proof, no edits), security-auditor
   (security depth), plan-critic (plan or phase critique), verifier (long or noisy checks),
   researcher (external facts), browser-tester (a running page; one at a time). The contract's `owner` must match.
2. **Dispatch in the CLI first:** `cli task dispatch --work <id> --id <T> <ledger>`. It refuses
   duplicates, unmet dependencies, overlapping files and parallel work without a passing
   throughput checkpoint. Don't work around a refusal; fix the cause.
3. **Agent call:** `subagent_type: "codeneym:<agent>"`; `isolation: "worktree"` when the contract
   says so (all parallel writers). Prompt, at most 15 lines:
   - `Read ${CLAUDE_PLUGIN_ROOT}/orchestration/worker.md first, then <contract path>.` (give the
     real plugin path you were given; agents don't get it substituted)
   - `Write your result to <result path> (template: <plugin>/templates/task-result.md).` In a
     worktree the worker writes that relative path inside its worktree.
   - The constraints that apply (no commits unless the contract allows; no installs; approval
     needed for: …).
   - Nothing else: no pasted conversation, no raw logs.
4. Serial: one implementer at a time on the main working tree. Parallel: all ready, non-overlapping,
   worktree-isolated tasks in **one message**, then collect each.
5. **Collect:** `cli task collect --work <id> --id <T>`, adding `--from <worktree path>` (from the
   agent's result) for a worktree worker: it copies the result in. It checks the result's schema and
   compares the files that really changed with `files_owned`.
6. Hand the result to `orchestration/verify.md`. Workers can't set VERIFIED and neither can you
   without evidence.

## Outputs

IN_PROGRESS tasks, agent calls, collected results, journal lines (the CLI writes them).

## Checks

- Before parallel work: the throughput checkpoint passed **and** the worktree base will contain
  the current work (`orchestration/parallel.md`). Otherwise stay serial.
- Retry with a fresh agent and the failure summary, not the whole history; the CLI counts attempts
  (max 3).

## Failure handling

| Situation | Do |
|---|---|
| No result file | read the final message; if usable, write the result for the worker marked "reconstructed"; else `set-status FAILED` and retry once |
| Result invalid | ask once more with the template path; then use what's usable and mark gaps NOT CHECKED |
| Scope violation | `cli task scope --work <id> --id <T> --decision accept\|drop --reason "<why>"`: accept makes them the task's files; drop needs them undone first. Until then no integration and no VERIFIED |
| Turn limit reached | keep partial work, treat as IMPLEMENTED_NOT_VERIFIED, decide on retry |
| Agent type unavailable | main thread does it, labelled "not independent" |
| 3 attempts used | BLOCKED; ask the user |
