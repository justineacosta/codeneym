# Playbooks

Playbooks are `plugins/codeneym/playbooks/*.md`. Orchestration picks one by its triggers, anti-triggers and minimum level.

## Index

| Playbook | Min level | Default track | Parallel | Next |
|---|---|---|---|---|
| investigate | L1 | quick | optional | bug-fix, feature, decision |
| bug-fix | L1 | standard | none | ship |
| ship | L1 | standard | none | — |
| pickup | L1 | quick | none | feature, multi-phase, autonomous-run |
| feature | L2 | standard | optional | ship, harden |
| refactor | L2 | standard | optional | ship |
| performance | L2 | standard | optional | ship |
| prototype | L2 | standard | typical | feature, decision |
| decision | L2 | standard | optional | prototype, feature |
| harden | L2 | standard | typical | ship |
| skill-dev | L2 | standard | optional | — |
| multi-phase | L4 | full | optional | ship |
| autonomous-run | L4 | standard | optional | — |

Each file has: Use when, Inputs and preconditions, Steps, Parallelism, Checkpoints, Verification, Done when, Failure and
recovery, Reply.

## investigate
**Triggers:** "how does this work", "where is this handled", "is this safe".
Restate the question → orient → research outside facts → trace the code and cite `file:line` → label confidence → name the next playbook and stop. **Changes nothing.**

## bug-fix
**Triggers:** "this is broken", "regression", "wrong result".
Debug → regression test that fails → smallest fix → verify → review if not trivial.
**Done:** reproduction passes, test exists, checks pass. Three failed fixes → talk to you.

## feature
**Triggers:** "add a feature", "implement this", "new endpoint".
Define → research if needed → plan → approval → build (inline at L2, implementers at L3) → integrate → verify → review → document.
**Done:** every criterion has evidence; no open Blocker or Major.

## refactor
**Triggers:** "refactor", "restructure", "extract".
Orient → pin behavior with tests → plan, subtraction first → small green steps → delete the old path → verify with unchanged expectations → maintainability review.
A pin that fails means behavior changed: revert or re-route to feature.

## performance
**Triggers:** "too slow", "reduce latency", "memory usage".
Baseline (same input, at least 5 runs, median and range) → locate → cheapest hypothesis first → one change at a time, keep only gains outside the noise → functional checks → report numbers.

## prototype
**Triggers:** "spike this", "which approach works".
Name the decision and the evidence that would settle it → 2–3 throwaway variants → compare → recommend. Offer arena for a one-way door.

## decision
**Triggers:** "which should we use", "architecture decision".
Criteria with weights → orient and research → at least two options → plan-critic challenges → recommend → you decide → ADR.

## harden
**Triggers:** "harden this", "before we merge", "stress test".

```mermaid
%%{init: {"theme":"base","themeVariables":{"darkMode":true,"background":"#121314","primaryColor":"#202122","mainBkg":"#202122","primaryTextColor":"#cccccc","textColor":"#cccccc","primaryBorderColor":"#1f6a8f","nodeBorder":"#1f6a8f","lineColor":"#1f6a8f","clusterBkg":"#121314","clusterBorder":"#333333","titleColor":"#cccccc","edgeLabelBackground":"#121314"}}}%%
flowchart TD
  v["verify"] --> p["review package"]
  p --> r["reviewer"]
  p --> i["2 interrogators"]
  p --> a["audit"]
  r --> rep["Reproduce findings"]
  i --> rep
  a --> rep
  rep --> fix["Fix"] --> rv["Re-verify and re-review<br/>at most 3 rounds"] --> vd(["Verdict recorded"])
```

## multi-phase
**Triggers:** "in several phases", "multiple pull requests".
Define → phase plan (goal, dependencies, order, files) → plan-critic → approval → one playbook per phase, each verified and checkpointed → final verification.

## ship
**Triggers:** "ship it", "open a pull request", "cut a release".
Current evidence → current verdict → changelog and docs → release on your choice. Push rejected → never force.

## autonomous-run
**Triggers:** "keep going until", "autopilot". Only after `/codeneym:autopilot` armed it.
Smallest unit → verify → checkpoint → run the predicate → tick; stop at goal, limit, stop condition or an action that is yours.

## pickup
**Triggers:** "continue where we left off", "pause the run".
Resume with re-verification, or pause at a safe boundary.

## skill-dev
**Triggers:** "write a skill", "change this skill", "new agent".
Define the behavior and the eval that shows it → edit → static checks → eval cases → run evals only with your OK → record results; wording that didn't help goes to `evals/REJECTIONS.md`.
