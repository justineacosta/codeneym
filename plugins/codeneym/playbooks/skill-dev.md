---
name: skill-dev
summary: Create, change or evaluate a skill, agent, playbook or module, with deterministic checks and evals.
triggers: [write a skill, change this skill, new agent, add a playbook, evaluate the skill]
anti_triggers: [use the skill]
min_level: 2
default_track: standard
skills: [define, build, verify]
agents: [reviewer]
modules: [report]
parallel: optional
next: []
---

# Skill development

## Use when

Creating, changing or evaluating a codeneym (or project) skill, agent, playbook or module.

## Inputs and preconditions

The behaviour to add or change, and how an eval would show it (`principles/meta.md`).

## Steps

1. `define` the behaviour change and the eval that shows it (fires, stays quiet, behaves).
2. `build`: write or edit the file; keep descriptions trigger-only and bodies within budget.
3. `verify` with the deterministic checks: `pnpm check:skills`, `check:agents`, `check:context`,
   `check:playbooks`, `check:capabilities`.
4. Eval cases: fires, quiet and behaviour (pressure cases for discipline skills).
5. Run evals only with the user's OK (they cost tokens); record the Claude Code version and model.
6. Record results; wording that didn't help goes to `evals/REJECTIONS.md`.

## Parallelism

Optional: eval runs in parallel.

## Checkpoints

Checks green before evals run.

## Verification

Deterministic checks pass; eval evidence attached or NOT CHECKED with the reason.

## Done when

Checks pass and eval results are recorded (or explicitly not run).

## Failure and recovery

Eval regresses → revert the wording and record it in `evals/REJECTIONS.md`.

## Reply

The change. Checks. Eval results (version, model). NOT CHECKED. Status.
