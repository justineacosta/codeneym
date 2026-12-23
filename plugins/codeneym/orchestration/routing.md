---
name: routing
purpose: Pick the playbook, skills and agents from the generated capability index, with overlap rules and a no-fit fallback.
read_at: route
---

# Routing

## Purpose

Choose what runs, from the index the CLI builds from frontmatter, never from memory.

## When to read

At Route, after `orchestration/levels.md`.

## Inputs

The restated goal, the level, the active run and, from L2, the capability index (`cli capabilities`).

## Procedure

1. **Active run?** `cli run show`. If the request continues it, go to `continue`; don't re-route.
2. **Announce now**, as text at the start of your next message, before its tool calls:
   `ROUTE: L<n> · playbook <name> · track <track> (<reasons>)`.
   L0/L1 omit the playbook. The playbooks are: investigate, feature, bug-fix, refactor, performance,
   prototype, multi-phase, harden, decision, ship, autonomous-run, pickup, skill-dev.
3. **L0/L1:** pick the one skill or agent whose description fits. Model-invocable skills: Skill
   tool. Command-only skills: read `skills/<name>/SKILL.md` by path and follow it, or ask the user
   to run `/codeneym:<name>`.
4. **L2+:** read the index once per run and check your choice:
   `cli capabilities --level <n> --playbook <name> --reason "<two or three reasons>"` (`custom` when no playbook
   fits). It refuses without a route and prints the `ROUTE:` line back. Then match the request
   against playbook triggers; drop any whose "Not for" matches; among
   the rest prefer the highest `min_level` that is at or below the chosen level. Read
   `playbooks/<name>.md` and copy its steps into the todo list. A different result than you announced:
   say so in a new `ROUTE:` line.
   Library documentation, a browser or another plugin involved → `orchestration/integrations.md`.
5. **Tie that matters** (the rows below): ask one short question, then route.
6. **No fit:** write custom phases from existing skills with `orchestration/decompose.md` and say
   so: `ROUTE: L3 · custom phases (<why no playbook fits>)`.

| Overlap | Rule |
|---|---|
| orchestrate vs a specialist skill | single-purpose request → the specialist; orchestrate only coordinates several steps |
| feature vs refactor | behaviour changes → feature; it must not → refactor |
| bug-fix vs investigate | something is wrong and should be fixed → bug-fix; understand only → investigate |
| performance vs bug-fix | measurable slowness → performance; wrong result → bug-fix |
| harden vs review | several independent reviewers before merge → harden; one review → `review` skill |
| autonomous-run vs multi-phase | autonomy only when armed by `/codeneym:autopilot`; otherwise multi-phase with approvals |
| pickup vs status | report only → `status`; resume or pause → pickup |
| arena vs prototype | cheap variants → prototype; rubric-judged bake-off the user agreed to → arena |

## Outputs

The chosen playbook (or skill/agent), its steps as todos, and for L3+ the playbook in `run.json`.

## Checks

- **Hand-offs:** a playbook may hand off to one next playbook at its end (its `next` list). Record
  it: `cli run handoff --work <id> --playbook <name>`. The CLI refuses a playbook that already ran
  in this run, or isn't in that list, unless you give `--reason`; never loop back without one.
- Modules never route; they are procedures.
- A skill or agent the index doesn't list doesn't exist for this run.

## Failure handling

- A needed agent is unavailable (denied, org policy, missing): run the step in the main thread,
  label it "not independent", and say so in the report. Never loop on the same failure.
- The index shows problems or is missing: report it and continue with L1/L2 using the skill
  listing you can see.
