---
name: parallel
purpose: Decide whether work may run in parallel, prevent conflicts, and aggregate results; serial is the default.
read_at: dispatch
---

# Parallel work

## Purpose

Use parallel agents only when they buy throughput or confidence, never to look busy.

## When to read

When the plan has independent tasks, for read-only fan-out (investigation, review lenses,
research), and before any swarm, arena or interrogation.

## Inputs

The task graph, the throughput checkpoint, git state, the user's worktree setting.

## Procedure

1. **Read-only fan-out** (no file changes): reviewers, researchers, interrogators or Explore agents
   may run together any time. For lens reviews, the existing `review-lenses` workflow does it.
2. **Parallel writers** need all of these, or stay serial:
   1. `cli run throughput …` recorded `allowed` (`orchestration/decompose.md` step 6).
   2. Each task's `files_owned` is listed and disjoint from every running task (the CLI refuses overlaps
      and implementers without files; only candidates of one `--arena` may share files).
   3. Each task has `isolation: worktree`.
   4. **The worktree base contains the current work.** Claude Code creates agent worktrees from the
      default branch unless the user set `worktree.baseRef` to `"head"` in their settings. So:
      uncommitted or unmerged work the tasks build on must be committed first, and only with the
      user's yes; and if the base would be the default branch while the tasks need the work
      branch, tell the user about the setting and stay serial.
3. Dispatch every eligible task in **one message** (they run in the background), then collect each.
4. **Swarm, race** (same brief to N workers, first good answer wins): read-only, or worktrees.
5. **Arena** and **interrogation** have their own skills (`skills/arena/SKILL.md`,
   `skills/interrogate/SKILL.md`); arena needs the user's yes because it costs 3–4×.

## Outputs

Parallel results, each collected with `cli task collect`; or a stated serial fallback.

## Checks

- Shared resources (ports, databases, caches, lockfiles, generated files) → those tasks run
  serially or one integration task owns the shared file.
- **Aggregation:** every worker reports status, evidence and files changed. A missing or malformed
  result is re-requested once, then recorded as a gap. **A gap is never a pass.** A dropout means
  you continue with N−1 and say so.
- Write your own summary; raw worker output stays on disk.

## Failure handling

- Base problem found after dispatch (a worker reports missing code) → stop parallel dispatch,
  collect what exists, continue serially.
- Two workers produced conflicting changes → `orchestration/integrate.md`.
