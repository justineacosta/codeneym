# Orchestration Engineering Principles

> **Archived record, kept as written.** Approved and built as five files in `plugins/codeneym/principles/`. Current: [Architecture](../../ARCHITECTURE.md#overview).

> Stage 3.1 design deliverable 9 · 2026-12-20 · Status: **design, awaiting approval**.

## 1. Library shape

A small library of reference files, `plugins/codeneym/principles/<group>.md` (5 files, ≤ 1,200
tokens each). Skills, playbooks and agents point to the group they need; nothing loads all of them.
Each principle is one line of rule, one line of "applies when", and one line naming its **enforcer**
(script, test, hook, contract field, or "judgment"). Pstack's 24 principle skills are condensed;
duplicates of existing codeneym rules are not restated. [R]

| File | Principles | Used by |
|---|---|---|
| `principles/change.md` | minimal change (laziness), subtract before add, fix root causes, attack the premise after 2 failed fixes, migrate callers then delete | build, debug, refactor, feature |
| `principles/design.md` | model the domain first, boundary discipline (parse at edges), type-system discipline, single ownership of state, idempotent operations, foundational thinking | plan, decision, refactor, arena rubric |
| `principles/verification.md` | prove it works on the real artifact, sequence verifiable units, test behaviour not implementation, explain the number, inconclusive ≠ pass, author ≠ verifier | verify, harden, performance, interrogate |
| `principles/delegation.md` | guard the context window, pointers not pasted context, one writer per file, separate before serialising shared state, fresh agent per retry, the contract is the whole bar | delegate, parallel, worker.md |
| `principles/meta.md` | encode lessons in structure (repeated instruction → check), evidence-based decisions, experience first, no coercive wording | skill-dev, reviews |

## 2. Classification

| Principle | Scope | Where embedded | Enforced by |
|---|---|---|---|
| Evidence before claims | global | verify skill, report.md | **hooks + ledger + CLI VERIFIED rule** |
| Author ≠ verifier | L3+, harden, ship | verify.md | **CLI**: `task set-status VERIFIED` requires a verifier agent type ≠ owner when the level demands review |
| One writer per file | L3 parallel | parallel.md, worker.md | **CLI** ownership-overlap check |
| Contract is the whole bar | delegated work | worker.md | judgment (+ collect scope check) |
| Fix root causes | debugging | debug skill (exists) | judgment; regression test required by test-first |
| Test behaviour, not implementation | testing | test-first, review checklist | judgment |
| Bar not lowered (from AS constraint-driven) | global | verify.md | **CLI** `check-bar`: diff scan for new skips (`.skip`, `xit`, `@pytest.mark.skip`), new suppressions (`@ts-ignore`, `eslint-disable`, `# noqa`), deleted test files → flagged in the evidence table |
| Inconclusive ≠ pass | verification | verify.md, swarm aggregation | contract status model |
| Idempotent operations | CLI/scripts | CLI implementation | unit tests (re-run = same state) |
| Guard the context window | orchestration | delegate.md | budgets (`check-context`) |
| No coercive wording | skills | authoring guide | **check-skills** forbidden phrases (exists) |
| Encode lessons in structure | meta | skill-dev | process |

Redundant / not adopted as principles: Pstack "never block on the human" (conflicts with consent
rules), "just do it" autonomy, persona rules, model-escalation ladders.
