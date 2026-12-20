# Handoff formats between skills, agents and the user

## Status tokens (first line of every agent's final message)

| Token | Meaning |
|---|---|
| `DONE` | Finished; evidence included |
| `DONE_WITH_CONCERNS` | Finished, but something deserves attention (listed) |
| `BLOCKED` | Can't continue without a decision or access; says exactly what's needed |
| `NEEDS_CONTEXT` | Missing information that the brief should have contained; names it |

Reviewers instead start with `VERDICT: APPROVE`, `VERDICT: CHANGES_REQUESTED` or `VERDICT: BLOCKED`.

## Markers (grep-able lines in skill output)

`TRACK:` · `ASSUMPTIONS:` · `NOT CHECKED:` · `EVIDENCE:` · `HYPOTHESIS:` · `DECISION:` ·
`NOTICED, NOT TOUCHING:`

## Main thread → agent prompt (≤ 40 lines)

```text
Role: you are codeneym:<agent>. Follow your definition.
Inputs (read these files): .codeneym/run/<id>/<file>, …
Contract: <spec path | acceptance criteria | plan task n>
Scope: <files or area>; out of scope: <…>
Output: <report path, if the agent writes one>; final message per your Output section.
Constraints: <e.g. no commits; no dependency installs>
```

Give the contract and the artifact, never the author's explanation of why the change is right.

## Agent → main thread

Short: status line, then the agent's fixed sections. Long material (full reports) goes to the file
named in the prompt, and the message points to it.

## Per-task status in builds

```text
TASK 2/5 DONE — parser accepts trailing commas (pnpm test parser: pass, gen 7)
TASK 3/5 BLOCKED — needs the API token format; asked the user
```

## Final summary to the user

1. What changed (files, behaviour).
2. `EVIDENCE:` table (claim | command | outcome | gen).
3. `NOT CHECKED:` items, with reasons.
4. Open findings or decisions needed.
5. Next step, if any.
