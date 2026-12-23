---
name: decompose
purpose: Turn a plan into a task graph with dependencies, file ownership, verification and a throughput checkpoint.
read_at: plan
---

# Decompose

## Purpose

Produce task contracts the CLI can check: who does what, in what order, touching which files.

## When to read

At L3/L4 during planning, after the `plan` skill has a task list; also when replanning.

## Inputs

An approved plan (or the playbook's phases), the codebase layout, the level, the run id.

## Procedure

1. **Size tasks:** each task is one reviewable change with its own check (minutes to an hour of
   work). Split anything that needs two different verifications; merge tasks that can't be
   verified apart.
2. **Dependencies:** a task depends on another only if it consumes its output (types, schema, an
   endpoint). Write `Depends on: Task <n>` in the plan.
3. **Ownership:** every implementer task lists `Files:` it may change (paths, globs, or a folder,
   which covers everything in it). Generated files, lockfiles
   and shared config belong to **one** integration task. Two tasks that must edit the same file
   are ordered by a dependency, or merged.
4. **Owner:** `Owner: implementer` (default), `verifier`, `researcher`, or `main` for work that
   needs the conversation.
5. Import: `cli task import --work <id> --plan <path>`, then fill in what the import couldn't
   (requirements, out of scope) and `cli task validate --work <id>`.
6. **Throughput checkpoint** (only if parallel work is wanted). Answer each, or `n/a: <reason>`:
   1. Blocking first steps: what must land before anything else?
   2. Independent streams: how many tasks have no dependency path between them?
   3. Shared mutable state: same files, generated artifacts, lockfiles, databases, ports, global
      config? `none`, or `resolved: <how>` (for example, owned by one integration task).
   4. Smallest safe decomposition: is splitting worth the integration cost?
   Record it: `cli run throughput --work <id> --blocking "<text>" --streams <n> --shared "<none | resolved: …>" --worth yes|no`.
7. Check the graph: `cli task graph --work <id>` (cycles refused) and `cli task conflicts --work <id>`
   (overlaps with no dependency must run serially).

## Outputs

`task-<id>.md` contracts in `.codeneym/run/<id>/`, a valid graph, and a recorded throughput decision.

## Checks

- Every contract has an objective, acceptance criteria and a verification command.
- Background is a summary plus pointers (spec, plan section, research note), never pasted history. A task that
  uses a library gets the facts it needs: name, installed version, fact, source.
- Declined actions (`cli run decline`) appear in each contract's `approval_required`.

## Failure handling

- Cycle → re-split the tasks so data flows one way.
- Overlap with no order → add a dependency or merge.
- Can't name files up front (exploratory work) → keep it one serial task owned by `main`.
