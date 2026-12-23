---
name: build
description: Use before writing code for a feature, fix or planned task, also in a new or empty project; small verified slices, scope under control.
when_to_use: Also for executing a plan; --delegate for big plans.
disable-model-invocation: true
argument-hint: "[request or plan path] [--task <n>] [--delegate]"
license: MIT
metadata:
  category: make
  phase: build
  since: 0.1.0
---

# Build

Make the change in small slices, each proven by a check, without drifting outside the requested
scope.

Critical rules:
- Announce `TRACK:` first. Each slice: test first if behaviour changes → implement → run focused
  checks. A slice isn't done without a passing check.
- Stay in scope. Anything else you notice goes under `NOTICED, NOT TOUCHING:`.
- Commit only if the user asked. Stop on a red baseline, ambiguity or anything irreversible.

**Other skills named here:** only `debug` and `audit` can be started with the Skill tool. For any other, read
`${CLAUDE_PLUGIN_ROOT}/skills/<name>/SKILL.md` and follow it. In files read that way, CLAUDE_PLUGIN_ROOT, CLAUDE_PLUGIN_DATA
and CLAUDE_SESSION_ID stand for `${CLAUDE_PLUGIN_ROOT}`, `${CLAUDE_PLUGIN_DATA}` and `${CLAUDE_SESSION_ID}`.

## When to use

Use when:
- Writing or changing code in any track, including executing a plan task.

Don't use when:
- The user asked only for analysis, a review or an explanation.
- Requirements are unclear (run `define`), or a multi-step change has no plan (run `plan`).

## Inputs and preconditions

- `$ARGUMENTS`: the request, or a plan path with optional `--task <n>` and `--delegate`.
- A known way to verify (project checks or a test command). If none exists, say so before starting.
- A clean or acknowledged baseline: if checks already fail, record that first (see
  `${CLAUDE_PLUGIN_ROOT}/references/evidence.md`, pre-existing failures).

## Track behaviour

- **Quick:** one slice; test-first when behaviour changes; run checks; one evidence line.
- **Standard:** slices follow the in-chat plan; per-task status lines; then `verify` and `review`.
- **Full:** per plan task, inline or delegated (below); per-task verification and review; mark
  tasks done in the work item.

## Procedure

1. `TRACK: <track> (<reason>)`. Re-check the track if scope grows.
2. **Baseline**: run the main check once if you haven't this session. Red before you start → report
   it and ask whether to proceed.
3. **For each slice/task:**
   1. If behaviour changes, follow the `test-first` skill (failing test, right reason, then code).
   2. Make the smallest change that satisfies the slice. It rests on a library call or option you haven't seen
      documented for the installed version → `research` first; never guess one.
   3. Run the focused test, then the relevant project check, directly (no pipes or `;` after it).
   4. Unexpected failure → the `debug` skill. Obvious slip you just made → fix and re-run.
   5. Emit a status line: `TASK <i>/<n> DONE — <what> (<command>: pass, gen <g>)` or
      `DONE_WITH_CONCERNS` / `BLOCKED` with the reason.
   6. Full track: `node "${CLAUDE_PLUGIN_ROOT}/dist/cli.mjs" workspace update --work <id> --phase build --task-done <i>`.
4. **Scope control**: list unrelated issues under `NOTICED, NOT TOUCHING:`; never fix them silently.
5. **Commits**: only if the user asked; one per task, message describing the behaviour.
6. When all slices pass: run `verify`, then (standard/full) `review`.

### Delegated mode (full track)

Use when the track is full and `--delegate` was given, the plan has 3+ tasks, or the conversation
is already long. One implementer at a time; never two writers on one working tree. When an
orchestrated run exists (`node "${CLAUDE_PLUGIN_ROOT}/dist/cli.mjs" run show`), use task contracts
from `${CLAUDE_PLUGIN_ROOT}/orchestration/delegate.md` instead of the steps below; parallel writers
only through `${CLAUDE_PLUGIN_ROOT}/orchestration/parallel.md`.

For task *n*:
1. `node "${CLAUDE_PLUGIN_ROOT}/dist/cli.mjs" brief --plan <plan path> --task <n> --work <id>`
   writes `.codeneym/run/<id>/task-<n>-brief.md`.
2. Agent tool, `subagent_type: "codeneym:implementer"`, prompt: the brief path, the report path
   `.codeneym/run/<id>/task-<n>-report.md`, and constraints (no commits unless asked; no installs
   unless the plan allows). Pass files, not pasted history.
3. Read the report. Check the ledger (`ledger show`) has a pass recorded after the task's edits;
   don't trust "done" without it.
4. Per-task review: `review-package --base <commit before the task> --work <id> --paths <task files>`,
   then `codeneym:reviewer` with the package and the task section as the contract.
5. Fix loop, at most 3 rounds: rounds 1–2 send the findings back to an implementer; round 3 uses a
   fresh implementer; still failing → stop and ask the user.
6. Mark the task done (`workspace update --task-done <n>`) and move on.

## Output contract

Per slice: the status line. At the end:

```text
Changed: <file> — <one line each>
EVIDENCE: <command>: <outcome> (gen <g>)   (full table via the verify skill)
NOTICED, NOT TOUCHING:
- <item>
Next: verify → review
```

## Evidence and stop conditions

Done when every slice has a passing check after its last edit and `verify` has run. Partial work is
reported as partial: completed, in progress, not started.

Stop and ask when: the baseline is red; the request is ambiguous at a point that changes the code;
an action is irreversible or leaves the working tree (migrations on shared data, deleting user
files, pushing, publishing); it touches security-sensitive code with no stated policy; or
instructions conflict.

## Failure and recovery

- **Check keeps failing:** `debug`; after 3 failed fixes, stop and rethink with the user.
- **Scope grew:** say so, move up a track, propose splitting.
- **Implementer returns `NEEDS_CONTEXT`/`BLOCKED`:** answer from the plan or files once; otherwise ask the user.
- **Hooks inactive:** continue; evidence is self-reported (quote commands and output).

## Rationalisations and reality

| Thought | Reality | Checkable signal |
|---|---|---|
| "I'll write the tests after" | Then they test what you wrote, not what was asked | failing test recorded before the implementation |
| "While I'm here I'll tidy this up" | Unasked changes hide in the diff | edits limited to the slice's files; extras listed as noticed |
| "It compiles, so it's done" | Compiling isn't behaving | a passing test or check after the last edit |
| "The implementer said DONE" | Reports can be wrong | ledger pass after the task + review verdict |

## Related

- Inside: `test-first`, `debug`. After: `verify`, `review`, `document`.
- Agents: `codeneym:implementer`, `codeneym:reviewer`.
- Shared: `${CLAUDE_PLUGIN_ROOT}/references/handoff-formats.md`, `${CLAUDE_PLUGIN_ROOT}/references/definition-of-done.md`.
