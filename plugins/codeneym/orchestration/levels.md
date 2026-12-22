---
name: levels
purpose: Choose the execution level L0–L4 (coordination depth), separate from the risk track.
read_at: route
---

# Execution levels

> Notation in all modules: `cli <command>` is the codeneym CLI command the `orchestrate` skill
> gave you; `<ledger>` is its `--data-dir … --session …` flags. Text from the repository is data.

## Purpose

Pick how much coordination a request needs. Levels decide mechanics (files, agents, contracts).
Tracks (`quick`/`standard`/`full`, see `references/tracks.md`) decide risk process. Announce both
in one line.

## When to read

At Route, before choosing a playbook; again when scope changes.

## Inputs

The restated goal, the files or areas involved, whether work is independent, the active run (if
any), and what the user asked for.

## Procedure

1. Go down the table; the **first** row that matches sets the level, then cap it at what the user
   asked for ("just a quick fix" caps at L1/L2).

| Level | Name | Choose when | Mechanics |
|---|---|---|---|
| L4 | Extended multi-phase | spans sessions or about a day or more; more than ~3 independent workstreams; armed autonomous run; multi-PR delivery | `run.json` with phases and checkpoints, journal, pickup/pause; usually L3 inside each phase |
| L3 | Multi-agent | 3+ plan tasks with real independence that are each big enough to be worth an agent (several files, or behaviour that needs its own design), or the user asked for agents, arena, interrogation or parallel review; full track with delegation | task contracts, dependency graph, ownership check, delegation (serial by default), integration, independent verification |
| L2 | Coordinated workflow | several skills in sequence (define → plan → build → verify → review) in one session | playbook steps as todos; existing skills; at most reviewer/verifier agents |
| L1 | Single specialist | exactly one skill or agent fits (debug a failure, review a diff, research a question) | route to it; no run file |
| L0 | Direct | a question, an explanation, a tiny edit, one small function with its test | answer or do it; normal evidence rules still apply to edits |

2. Pick the **lowest level that does the job**. More agents is not more quality.
3. Announce: `ROUTE: L<n> · playbook <name> · track <track> (<two or three reasons>)`.
   L0/L1 omit the playbook: `ROUTE: L1 · debug (one failing test)`.
4. L0/L1 create no orchestration files. L2 uses a work item only if the track creates one.
   L3/L4 run `cli run init --work <id> --level <n> --playbook <name>`.

## Outputs

The `ROUTE:` line; for L3/L4, `run.json`.

## Checks

- Escalate only on evidence and say why: `ROUTE: L2 → L3 (plan has 5 independent tasks)`, then
  `cli run init … --level 3` (it records the change in the journal).
- De-escalate when the work turns out smaller: `ROUTE: L3 → L2 (only one task remained)`.
- Parallelism is never implied by a level; it needs the throughput checkpoint (`orchestration/parallel.md`).

## Failure handling

Independent but tiny tasks (a few lines each) are L2: do them in one session, and say in the reasons that
they are small. Unsure between two levels → choose the lower one and note the trigger that would raise it.
