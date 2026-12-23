---
name: plan
description: Use when a change needs more than one step; to choose an approach and break agreed requirements into small, verifiable tasks before coding.
when_to_use: Also when asked for a design or task list.
disable-model-invocation: true
argument-hint: "[spec path or feature] [--track=full]"
license: MIT
metadata:
  category: shape
  phase: plan
  since: 0.1.0
---

# Plan

Decide how to build an agreed change and split it into small tasks, each with its own verification.

Critical rules:
- Every task names its files, steps, a verification command and the expected result.
- Consequential choices list at least two options and end in a `DECISION:` line.
- Full track: write the plan, run the plan critic, end the turn for approval. Never overwrite a
  plan that still has unchecked tasks without asking.

**Other skills named here:** only `debug` and `audit` can be started with the Skill tool. For any other, read
`${CLAUDE_PLUGIN_ROOT}/skills/<name>/SKILL.md` and follow it. In files read that way, CLAUDE_PLUGIN_ROOT, CLAUDE_PLUGIN_DATA
and CLAUDE_SESSION_ID stand for `${CLAUDE_PLUGIN_ROOT}`, `${CLAUDE_PLUGIN_DATA}` and `${CLAUDE_SESSION_ID}`.

## When to use

Use when:
- Standard or full track, after `define`.
- Any change with several dependent steps, or when the user asks how something should be built.

Don't use when:
- Quick track or a single obvious step: go straight to `build`.
- The user only wants an opinion on approaches (answer directly).

## Inputs and preconditions

- The definition or spec (`$ARGUMENTS` may name the spec path); orientation notes; constraints.
- Plans path from `.codeneym/config.json` (`paths.plans`, default `docs/plans`).
- The plan format in `${CLAUDE_PLUGIN_ROOT}/templates/plan.md`: the CLI's `brief` command extracts
  tasks from headings like `### Task 1: <title>`, so keep that heading shape.

## Track behaviour

- **Quick:** none.
- **Standard:** task list in chat (a file only if the user wants one).
- **Full:** plan file, `codeneym:plan-critic` pass, approval gate.

## Procedure

1. Confirm the definition exists. If criteria are missing, run `define` first.
2. **Survey the code** the change touches (files, interfaces, tests, conventions). Use the built-in
   Explore agent for wide searches.
3. **Decide**: for each consequential choice (data model, library, API shape, where logic lives)
   list ≥ 2 options with trade-offs and write `DECISION: <choice> over <alternative> because <reason>`.
4. **Define interfaces** between tasks: what each task produces and consumes (types, signatures,
   endpoints, file formats).
5. **Write tasks**: each about half a day or less; files; steps (test-first for behaviour);
   `Verify: <command> → expected: <result>`; `Done when: <observable>`. Put high-risk or uncertain
   tasks first so problems surface early. In an orchestrated run (L3+), also write
   `Depends on: Task <n>` and `Owner: <agent>` per task and follow
   `${CLAUDE_PLUGIN_ROOT}/orchestration/decompose.md`.
6. **Global constraints**: conventions, compatibility, dependencies allowed, performance limits.
   **Review focus**: where reviewers should look hardest.
7. **Full track only:**
   - Write `docs/plans/<YYYY-MM-DD>-<slug>.md` with a `Spec:` link.
   - Record it: `node "${CLAUDE_PLUGIN_ROOT}/dist/cli.mjs" workspace update --work <id> --phase plan --plan <path> --tasks <n>`.
   - Ask `codeneym:plan-critic` to review the plan path; fix real gaps.
   - Present the task list and **end the turn** for approval.
8. Hand off: "next: the `build` skill" (full track: mention `--delegate` for plans with 3+ tasks).

## Output contract

```text
DECISION: <choice> over <alternative> because <reason>
Tasks:
1. <title> — files: … — verify: <command> → <expected>
2. …
Review focus: …
```

Full track: the plan file plus a plan-critic summary and the approval question.

## Evidence and stop conditions

Done when every task has files, steps, verification and expected result; interfaces match between
tasks; and (full track) the user approved the plan with a clear yes.

Stop and ask when: the plan requires irreversible steps (data migrations, deletions) without a
rollback; options differ in security or cost in ways the user should choose; requirements conflict;
or an existing plan file has unchecked tasks and would be replaced.

## Failure and recovery

- **Unknown facts block a decision** (also: does the installed version of a library do this?): run `research`, or mark the task as a spike with its own
  question and time box.
- **A task is too big to verify on its own:** split it until each part has a check.
- **No test harness:** add a first task that sets up the minimal harness, or name the alternative
  check (type-check, a script) per task.
- **Plan rejected:** revise; don't build from an unapproved full-track plan.

## Related

- Before: `define`. Next: `build` (executes the tasks), `verify`, `review`.
- Agents: `codeneym:plan-critic`; `codeneym:implementer` executes tasks in delegated builds.
