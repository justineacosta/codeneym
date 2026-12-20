---
schema: codeneym.task/1
id: T1
title: <short imperative title>
status: NOT_STARTED
level: 3
owner: codeneym:implementer
depends_on: []
files_owned: [<path or glob this task may change>]
files_read: []
isolation: none
skills: [test-first]
permissions:
  commits: false
  installs: false
  network: false
approval_required: []
timeout_turns: 60
attempt: 1
---

<!-- Written with `cli task new` or `cli task import`; the CLI owns `status` and `attempt`. -->

## Objective
<One or two sentences: what this task achieves.>

## Background
<Summary plus pointers: spec path, plan section, research note, decisions. Never pasted conversation history.>

## Requirements
1. <requirement>

## Out of scope
- <what this task must not change>

## Acceptance criteria
1. Given <context>, when <action>, then <result>

## Verification
- `<command>` → expected: <result>

## Expected artifacts
- code changes in files_owned only
- result report: .codeneym/run/<work-id>/task-T1-result.md (template: templates/task-result.md)
