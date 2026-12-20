# Plan: <title>

- Spec: `<docs/specs/…>` (or "criteria in chat" for the standard track)
- Track: standard | full
- Status: draft | approved (<date>)

## Goal
<One or two sentences.>

## Global constraints
- <Conventions, compatibility, dependencies allowed or forbidden, performance limits.>

## Interfaces and contracts
<Types, function signatures, endpoints, file formats that tasks produce or consume.>

## Decisions
DECISION: <choice> over <alternative> because <reason>.

## Verification
- Project checks: `<command>`, `<command>`
- Definition of done: see the plugin's references/definition-of-done.md

## Tasks

### Task 1: <title>
- Files: `<path>`, `<path>`
- Depends on: <Task n, or none> (orchestrated runs)
- Owner: <implementer | verifier | researcher | main> (orchestrated runs)
- Consumes: <interface from earlier tasks, or none>
- Produces: <interface later tasks rely on>
- Steps:
  1. Write a failing test for <behaviour>.
  2. Implement <…>.
  3. Refactor with tests green.
- Verify: `<command>` → expected: <result>
- Done when: <observable condition>

### Task 2: <title>
- …

## Review focus
- <Where reviewers should look hardest, and why.>

## Out of scope
- <Deferred items.>
