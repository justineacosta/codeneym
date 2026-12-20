# Stage 3.1 Completion Report

> **Status: STAGE 3.1 — DESIGN COMPLETE, AWAITING USER APPROVAL**
> Date: 2026-12-20 · Branch `claude/stage3.1-orchestration` (from Stage 3 `a821e4e`) · nothing pushed.
> This report covers Step A (research and design). It is updated at the end of Step C.

## 1. Original Stage 3 status

STAGE 3 — COMPLETE, AWAITING STAGE 4 (`docs/stage3/STAGE_3_COMPLETION_REPORT.md`). Stage 3's scope
was not modified; no plugin file has been changed in Stage 3.1 so far.

## 2. Stage 3.1 status

| Step | Status |
|---|---|
| A — inspect, research, design | **Complete**: 17 design documents + inventory + reference notes |
| B — approval | **Waiting for you** |
| C — implementation | Not started |

## 3. Research findings (summary)

- Superpowers and Ponytail are unchanged since Stage 2 (same commits); Agent Skills moved to
  `6d9652e` with small changes (constraint-driven-development, stricter eval isolation).
- Pstack (`6e5454d`): one router + 22 playbook files; 59/60 skills hidden from the model listing;
  strong primitives (swarm, arena, interrogate, author ≠ verifier, patch-id verdicts, decision
  trails, blinded eval method); weaknesses: untested routing over bare names, heavy per-delegate
  context, mandatory arena, "never ask the human" and external actions without asking, Cursor-only
  features, runtime installs.
- No reference tests routing decisions or enforces file ownership deterministically; codeneym's
  evidence ledger is the only deterministic verification source among the five.

Details: [ORCHESTRATION_REFERENCE_ANALYSIS.md](ORCHESTRATION_REFERENCE_ANALYSIS.md).

## 4. Recommended architecture (for approval)

- **Modular hybrid**: thin model-invocable `orchestrate` coordinator; 11 on-demand modules
  (levels, routing, decompose, delegate, worker, parallel, integrate, verify, recover, approvals,
  report); 13 playbooks; 5 principle files.
- **4 command-only skills**: `arena`, `interrogate`, `autopilot`, `pickup`.
- **1 new agent**: `codeneym:interrogator` (read + shell, no edits).
- **Execution levels L0–L4**, chosen separately from the existing tracks; announced in one
  `ROUTE:` line.
- **Deterministic CLI additions**: run, task contracts and statuses, dependency and ownership
  checks, a journal, a capability index, patch-id verdicts and a bar-not-lowered check.
- **Rules:**
  - VERIFIED is set only from ledger evidence.
  - Work is serial by default; parallel only after a throughput checkpoint and with worktree
    isolation.
  - Arena runs only when you opt in.
  - Autonomy only when armed, with a checkable predicate.
- **Not added:** an MCP server, new hook events, a background service, new plugins.

## 5. Expected changes to the current project

- **New:**
  - 5 skills, 1 agent;
  - 11 modules, 13 playbooks, 5 principle files;
  - 3 templates, 2 schemas;
  - about 8 TypeScript modules;
  - about 60–80 tests;
  - 25 eval cases;
  - 1 user guide.
- **Changed:**
  - small edits to the plan, build, review, status and help skills;
  - one line added to each agent prompt;
  - one new digest line when a run is active;
  - catalog, checkers and matrices updated.
- **Listing:** about 2,300 of 2,400 characters.
- **Unchanged:** all other skills, agents, hooks, the guard plugin and the workflow.

## 6. Risks and complexity

| ID | Risk | Mitigation |
|---|---|---|
| R-O1 | routing quality unknown until evals run | 20 routing scenarios + ablation arm; `ROUTE:` line makes decisions visible |
| R-O2 | worktree base (`worktree.baseRef`) blocks parallel writers by default | doctor check, committed checkpoint with consent, serial fallback |
| R-O3 | listing budget near the limit | one MI skill only; `check-context` |
| R-O4 | extra context/tokens per orchestrated run | levels keep L0/L1 free of orchestration; ablation measures cost |
| R-O5 | maintainer complexity | lint for modules/playbooks, generated index, single CLI state |
| R-O6 | workflow fan-out workers not tool-restricted | workflows only for read-only fan-out; writers via Agent tool |

Complexity: medium–high. Roughly the size of Stage 3 Phase 2.

## 7. Sections completed after Step C

Sections 5–19 of the final report format (implemented components, files, tests, known issues,
deferred capabilities, Stage 4 needs) are filled in after implementation.
