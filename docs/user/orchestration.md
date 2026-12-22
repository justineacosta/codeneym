# Orchestration guide

codeneym 0.4.0 adds an orchestration layer for work that needs more than one skill or more than one
agent: multi-part features, plans with independent tasks, phased work across sessions, adversarial
review and controlled autonomous runs. Small requests are unaffected: they still go straight to the
one skill that fits.

## How it decides: levels

When Claude uses the `orchestrate` skill it first announces a route:

```text
ROUTE: L2 · playbook feature · track standard (3 files, new behaviour, no risk escalators)
```

| Level | Name | Used for | What happens |
|---|---|---|---|
| L0 | Direct | questions, tiny edits | just done; evidence rules still apply |
| L1 | Single specialist | one skill or agent fits (debug, review, research) | that skill runs; no run files |
| L2 | Coordinated workflow | several skills in sequence in one session | a playbook's steps become the todo list |
| L3 | Multi-agent | 3+ independent tasks that are each big enough to be worth an agent, or you asked for agents, arena or interrogation | task contracts, dependency graph, agents, independent review |
| L4 | Extended | multi-phase, multi-session or autonomous work | phases, checkpoints, journal, pickup and pause |

Levels are separate from [tracks](tracks.md): the track decides how much risk process applies
(approvals, reviews); the level decides how much coordination. codeneym picks the lowest level that
does the job and says so when it escalates (`ROUTE: L2 → L3 (plan has 5 independent tasks)`).

## Playbooks

A playbook is a sequence of existing skills and agents for one kind of task. The coordinator picks
one from an index the CLI builds from the plugin's own files (`node <plugin>/dist/cli.mjs capabilities`, which first asks for the chosen level, playbook and reason).

| Playbook | For |
|---|---|
| investigate | read-only questions, with cited evidence |
| feature | new or changed behaviour |
| bug-fix | defects: reproduce, root cause, regression test, fix |
| refactor | structure changes that must not change behaviour |
| performance | measured slowness, with before/after numbers |
| prototype | settle a design question with throwaway variants |
| multi-phase | work spanning phases, pull requests or sessions |
| harden | independent confidence in a change before merge |
| decision | architecture or technology choices, ending in an ADR |
| ship | verified work to a pull request, merge or tag |
| autonomous-run | an armed autopilot run |
| pickup | resume or pause a run |
| skill-dev | create or change skills, agents, playbooks |

The playbooks live in `plugins/codeneym/playbooks/`. The coordinator's procedures (how to delegate,
integrate, verify, recover) are in `plugins/codeneym/orchestration/`, and the shared engineering
principles in `plugins/codeneym/principles/`. None of these are skills, so they cost nothing in the
always-loaded skill list.

## Commands

| Command | What it does |
|---|---|
| `/codeneym:orchestrate [request]` | Coordinate multi-step work (Claude also uses it on its own when a request needs it). `/codeneym:orchestrate continue` runs the next unit of an active run. |
| `/codeneym:arena <problem>` | 2–3 independent attempts judged against a rubric they don't see; pick a base, graft improvements. Asks before spending (about 3–4× a single attempt). |
| `/codeneym:interrogate [base]` | 2–3 adversarial agents try to break the change by running code; only failures the lead reproduces are reported. |
| `/codeneym:autopilot <goal>` | Arm an autonomous run: a checkable goal (a command that passes), a path scope, iteration limits and a permission ceiling. Needs one clear yes. |
| `/codeneym:pickup [pause]` | Resume earlier work in a new session (re-verifying what was "done"), or pause safely. |
| `/codeneym:status` | Now also shows the active run's tasks and statuses. |

## What stays under your control

- **Evidence decides "verified".** A task becomes VERIFIED only through the CLI, which checks the
  session's evidence ledger for a passing check after the task's changes. At L3 and above it also
  needs an approving review by someone other than the task's author, of the task's files as they are
  now. A lead that changed a worker's files afterwards counts as an author, so it can't approve them.
- **Serial by default.** Agents write code in parallel only when a throughput checkpoint shows the
  tasks are independent, their file lists don't overlap (the CLI refuses overlaps), and each runs in
  its own git worktree. Claude Code creates those worktrees from your default branch unless you set
  `worktree.baseRef` to `"head"` in your Claude Code settings; without that, codeneym stays serial
  when the tasks need unmerged work.
- **Always your decision:** pushing, force operations, publishing, deploying, deleting outside the
  work item, migrations on shared systems, changing settings or credentials, spending money.
  Workers never ask you directly; they report back to the main conversation, which asks you.
- **Declines stick.** When you say no to an action, codeneym records it and copies it into every
  later task contract in that run.
- **Autonomy is opt-in and bounded.** Only `/codeneym:autopilot` arms it; "just do it" doesn't. It
  stops at its iteration limit, after repeated failures, when the goal's check passes, or when an
  always-your-decision action comes up. For unattended pacing you can start
  `/loop /codeneym:orchestrate continue` yourself.

## Files

Orchestrated runs (L3/L4) keep their state next to the work item, in the git-ignored
`.codeneym/run/<work-id>/`:

| File | Content |
|---|---|
| `run.json` | level, playbook chain, task index and statuses, throughput checkpoint, checkpoints, autonomy, verdicts |
| `task-T<n>.md` | task contract: objective, files it may change, dependencies, acceptance criteria, verification |
| `task-T<n>-result.md` | the worker's result: claimed status, files changed, evidence |
| `journal.md` | append-only log of every dispatch, result, status change, approval and checkpoint (secrets redacted) |

## Team settings

A project can tighten orchestration in `.codeneym/config.json` ([configuration](configuration.md)):

```json
{ "version": 1, "orchestration": { "maxParallel": 2, "arena": "off", "autonomy": "off" } }
```

`maxParallel` caps how many tasks may be in progress at once (1–4). `arena` and `autonomy` set to
`off` make `/codeneym:arena` and `/codeneym:autopilot` refuse. These settings can only restrict.

## Limits

- Routing is model judgment over a generated table. Its quality is measured by the eval suite, not
  guaranteed.
- The arena judge is the same model family as the candidates.
- Orchestrated runs use more tokens than a single skill; the eval suite's no-plugin baseline shows
  what the extra structure buys.
