---
name: define
description: Use when a request adds or changes behaviour and the expected result, scope or acceptance criteria aren't yet clear or agreed.
when_to_use: Also for vague "build me X" requests.
disable-model-invocation: true
argument-hint: "[what to define] [--track=full]"
license: MIT
metadata:
  category: shape
  phase: define
  since: 0.1.0
---

# Define

Turn intent into an agreed, testable definition: goal, acceptance criteria, non-goals and
assumptions, before any code is written.

Critical rules:
- Ask at most 3 questions at a time, highest-value first; proceed on stated assumptions for the rest.
- Acceptance criteria are observable checks, not activities ("returns 404 for unknown ids", not
  "handle errors").
- Full track: write the spec, then end the turn and wait for a clear yes. No code in that turn.

**Other skills named here:** only `debug` and `audit` can be started with the Skill tool. For any other, read
`${CLAUDE_PLUGIN_ROOT}/skills/<name>/SKILL.md` and follow it. In files read that way, CLAUDE_PLUGIN_ROOT, CLAUDE_PLUGIN_DATA
and CLAUDE_SESSION_ID stand for `${CLAUDE_PLUGIN_ROOT}`, `${CLAUDE_PLUGIN_DATA}` and `${CLAUDE_SESSION_ID}`.

## When to use

Use when:
- A feature or behaviour change is requested and the expected result has more than one reasonable reading.
- The standard or full track applies (see `${CLAUDE_PLUGIN_ROOT}/references/tracks.md`).
- The user asks for a spec, requirements or acceptance criteria.

Don't use when:
- Quick-track fixes with an obvious expected behaviour (state it in one line and move on).
- Pure refactors covered by existing tests, or the user has already supplied criteria.

## Inputs and preconditions

- The request: `$ARGUMENTS` plus the conversation.
- Optional orientation from the `orient` skill; constraints the user stated.
- Project paths from `.codeneym/config.json` (`paths.specs`, default `docs/specs`).

## Track behaviour

- **Quick:** one line: `Expected: <behaviour>`. No questions unless the request is contradictory.
- **Standard:** a definition block in chat; one confirmation question only if an assumption has
  high impact.
- **Full:** a spec file from `${CLAUDE_PLUGIN_ROOT}/templates/spec.md`, a `codeneym:plan-critic`
  pass, then the approval gate.

## Procedure

1. **Announce the track**: `TRACK: <track> (<reason>)`. A risk escalator means at least standard.
2. **Restate the goal** in one or two sentences, in the user's terms.
3. **Find the unknowns** that would change what gets built (users, inputs, edge cases, failure
   behaviour, compatibility, performance, security). Rank by impact.
4. **Ask** the top 1–3 questions, each with a recommended default. If the remaining unknowns are
   low-impact, record them as `ASSUMPTIONS:` instead of asking.
5. **Write acceptance criteria** as Given/When/Then or equally observable statements, each one
   checkable by a test or command. Cover the main path, at least one failure path and boundaries.
6. **List non-goals**: what this deliberately won't do.
7. **Full track only:**
   - Create the work item: `node "${CLAUDE_PLUGIN_ROOT}/dist/cli.mjs" workspace init --title "<title>" --track full`.
   - Write `docs/specs/<YYYY-MM-DD>-<slug>.md` (or the configured path) from the spec template.
   - Record it: `node "${CLAUDE_PLUGIN_ROOT}/dist/cli.mjs" workspace update --work <id> --phase define --spec <path>`.
   - Ask `codeneym:plan-critic` (Agent tool, `subagent_type: "codeneym:plan-critic"`) to review the
     spec path. Fix real gaps; note the rest.
   - Present the spec summary and **end the turn**, asking for approval.
8. On approval (a clear yes), update the spec's status line and hand off: "next: the `plan` skill"
   (standard: plan in chat; quick: `build`).

## Output contract

Standard (in chat):

```text
TRACK: standard (<reason>)
Goal: <one or two sentences>
Acceptance criteria:
1. Given …, when …, then …
Non-goals: …
ASSUMPTIONS:
- <assumption> (impact if wrong: …)
Questions (if any): 1. … (default: …)
```

Full: the spec file (template sections filled), a plan-critic summary, and the approval question.

## Evidence and stop conditions

Done when every criterion is observable, non-goals are explicit, assumptions are listed, and (full
track) the user approved the spec with a clear yes.

Stop and ask when: requirements contradict each other; the change is irreversible or touches
security-sensitive areas without a stated policy; it implies external side effects (emails,
payments, data deletion); or the user's answer is hedged ("I guess", "sure, whatever"): ask once
for a clear yes or no.

## Failure and recovery

- **User won't answer questions:** proceed with the recommended defaults, listed as assumptions,
  and say so.
- **Scope keeps growing:** split into a first deliverable and follow-ups; move up a track if needed.
- **Plan-critic unavailable:** do the "could someone build this without asking?" pass yourself and
  label it "not independent".
- **Spec rejected:** revise from the feedback; don't start planning until approved.

## Related

- Next: `plan` (how), then `build`. Before: `orient` for unfamiliar areas, `research` for external unknowns.
- Agent: `codeneym:plan-critic`. Shared: `${CLAUDE_PLUGIN_ROOT}/references/tracks.md`.
