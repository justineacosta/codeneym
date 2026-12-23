# Orchestration Task Contracts and Handoff Protocols

> **Archived record, kept as written.** Approved and built. Since then VERIFIED can go back to FAILED, and results come from worktrees with `--from` (O-D15, O-D22). Current: [Orchestration](../../ARCHITECTURE.md#orchestration).

> Stage 3.1 design deliverable 7 · 2026-12-20 · Status: **design, awaiting approval**.
> Labels: [V] verified fact · [R] recommendation · [A] assumption.

## 1. Principle: files, not databases

Delegated work is described by **Markdown files with a small YAML header** in the existing run
workspace, `.codeneym/run/<work-id>/`. The CLI validates and updates them; the agents read and
write them. No database, queue or external task system (brief Part 9). [R]

Why this over Claude Code's `TaskCreate` tools: those tools aren't available in every session
([V] hooks: "In a session without the Task tools, this event doesn't fire"), they live in one
session, and they don't survive into a new one. Files do, and they're reviewable and git-ignorable.
The orchestrator may mirror tasks into `TaskCreate` for the user's progress view when available,
but the files are the source of truth.

## 2. Files in a work item

```text
.codeneym/run/<work-id>/
├── state.json                 # existing: work item (track, phase, status, artifacts, tasks)
├── run.json                   # NEW: orchestration run (level, playbook, task graph, checkpoints)
├── task-<id>.md               # NEW: task contract (supersedes task-<n>-brief.md for orchestrated runs)
├── task-<id>-result.md        # NEW: result report (agents write it; name avoids the 2.1.346 bug)
├── review-<n>.md, decisions.md  # existing
└── journal.md                 # NEW: append-only event log (who did what, when, outcome)
```

`task-<n>-brief.md` and `task-<n>-report.md` from Stage 3 remain valid for `build --delegate`; the
CLI generates the new contract format and the old brief from the same plan, so nothing breaks.

## 3. Task contract (`task-<id>.md`)

```markdown
---
schema: codeneym.task/1
id: T3                     # unique within the work item; T<n> or T<n>.<m> for sub-tasks
title: Add CSV parser
status: NOT_STARTED        # see §5
level: 3                   # execution level of the run (orchestration levels)
owner: codeneym:implementer      # agent type, or "main" for main-thread work
depends_on: [T1]           # task ids that must be VERIFIED first
files_owned:               # globs this task may modify; must not overlap a concurrently running task
  - src/import/csv.ts
  - tests/import/csv.test.ts
files_read: [src/import/types.ts]   # informational
isolation: none            # none | worktree
skills: [test-first]       # skills the worker should apply (preloaded via agent frontmatter or named in the prompt)
permissions:               # inherited ceiling; can only narrow the parent's (see security doc)
  commits: false
  installs: false
  network: false
approval_required: []      # actions that need the user's explicit yes before the worker may do them
timeout_turns: 60
attempt: 1                 # incremented on retry; max 3
---

## Objective
<one or two sentences>

## Background
<only what this task needs: decisions, interfaces, research summary links (not raw dumps)>

## Requirements
1. …

## Out of scope
- …

## Acceptance criteria
1. Given …, when …, then …

## Verification
- `<command>` → expected: <result>

## Expected artifacts
- code changes in files_owned
- result report: .codeneym/run/<work-id>/task-T3-result.md
```

Required fields (validated by `cli task validate`): `schema, id, title, status, owner, depends_on,
files_owned, permissions, ## Objective, ## Acceptance criteria, ## Verification`. [R]

Background is a **summary plus pointers** (spec path, plan section, research note), never pasted
conversation history. [R]

## 4. Result report (`task-<id>-result.md`)

```markdown
---
schema: codeneym.result/1
task: T3
status: IMPLEMENTED_NOT_VERIFIED   # the worker's own claim; the orchestrator re-derives the final status
agent: codeneym:implementer
attempt: 1
files_changed: [src/import/csv.ts, tests/import/csv.test.ts]
---

## Summary
## Evidence
- red: `pnpm test csv` → 1 failed (expected: parser missing)
- green: `pnpm test csv` → 4 passed
## Concerns
## Decisions made (choices the contract left open)
## NOTICED, NOT TOUCHING
## Blockers (if status is BLOCKED or FAILED)
```

The agent's **final message** stays short (≤ 15 lines) and starts with the status token, as today
(`references/handoff-formats.md`).

## 5. Status model

| Status | Meaning | Who sets it | Allowed next |
|---|---|---|---|
| `NOT_STARTED` | contract written | orchestrator | IN_PROGRESS, DEFERRED |
| `IN_PROGRESS` | worker dispatched | orchestrator | BLOCKED, FAILED, IMPLEMENTED_NOT_VERIFIED |
| `BLOCKED` | needs a decision, access or another task | worker or orchestrator | IN_PROGRESS, DEFERRED |
| `FAILED` | attempt ended without a usable result (error, turn limit with nothing, verification failed after 3 attempts) | orchestrator | IN_PROGRESS (retry), DEFERRED |
| `IMPLEMENTED_NOT_VERIFIED` | changes exist, evidence missing or unconfirmed | worker (claim) / orchestrator | VERIFIED, FAILED |
| `VERIFIED` | acceptance criteria met **and** the orchestrator confirmed evidence: a ledger pass recorded after the task's last edit (or a recorded waiver), plus review if the level requires it | orchestrator only | FAILED (its check fails later; O-D22) |
| `DEFERRED` | consciously postponed, with the user's agreement or by plan | orchestrator | NOT_STARTED |

Workers can't set `VERIFIED`. `cli task set-status` refuses `VERIFIED` unless a passing ledger
record exists with a generation after the task's dispatch (or a waiver), checked deterministically.
[R]

## 6. Handling failure modes

| Situation | Detection | Handling |
|---|---|---|
| Missing result | no `task-<id>-result.md` after the agent returns | read the agent's final message; if usable, write the result on its behalf marked "reconstructed"; else FAILED → retry once |
| Incomplete output | required result sections missing | re-request once with the template path; then use what's usable, mark gaps `NOT CHECKED` |
| Conflicting work | two results touch the same file, or recommendations contradict | `cli run conflicts` lists overlaps; the integration step decides; never auto-merge contradictory code |
| Duplicate assignment | a task id dispatched twice | `cli task dispatch` refuses if status is IN_PROGRESS (idempotent dispatch) |
| Failed agent | error / null result / turn limit | attempt +1, retry with the failure summary; attempt 3 uses a fresh agent; then BLOCKED and ask the user |
| Timeout | `timeout_turns` reached (maxTurns) | treat as DONE_WITH_CONCERNS: keep partial work, mark IMPLEMENTED_NOT_VERIFIED, decide retry |
| Context loss (compaction, new session) | session digest shows the active run | `pickup` reads `run.json` + `journal.md`; statuses come from files, evidence is re-verified |
| Unavailable tool/agent | agent type missing, tool denied, org model restriction | fall back to the main thread (labelled "not independent") or mark BLOCKED; never loop |

## 7. Handoff protocol (main thread → worker → main thread)

1. `cli task new` (or the plan importer) writes the contract; `cli task validate` checks it.
2. `cli task dispatch T3` marks IN_PROGRESS and records the dispatch generation in `run.json`.
3. Agent tool call with `subagent_type`, the contract path, and (for parallel writers)
   `isolation: "worktree"`. The prompt is ≤ 15 lines: role reminder, contract path, result path.
4. Worker reads the contract, works, writes the result, returns its status line.
5. `cli task collect T3` checks the result file's schema and files_changed ⊆ files_owned (violations
   are reported, not silently accepted).
6. Orchestrator verifies (ledger, review per level) and sets the final status.
7. Every step appends one line to `journal.md` (`time · actor · task · event · outcome`).
