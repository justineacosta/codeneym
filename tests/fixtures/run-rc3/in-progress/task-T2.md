---
schema: codeneym.task/1
id: T2
title: T2
status: IN_PROGRESS
level: 3
owner: codeneym:implementer
depends_on: [T1]
files_owned: [src/b.ts]
files_read: []
isolation: none
skills: []
permissions:
  commits: false
  installs: false
  network: false
approval_required: []
timeout_turns: 60
attempt: 1
---

## Objective
Change it.

## Acceptance criteria
1. Given x, when y, then z

## Verification
- Look at it → expected: right

## Expected artifacts
- code changes in files_owned only
- result report: .codeneym/run/w/task-T2-result.md, relative to your working directory (in a worktree, inside it) (template: templates/task-result.md)
