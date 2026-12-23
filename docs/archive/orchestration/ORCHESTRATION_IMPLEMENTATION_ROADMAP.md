# Orchestration Implementation Roadmap (Stage 3.1, Step C)

> **Archived record, kept as written.** All milestones were carried out on 2026-12-20. Current: [completion report](STAGE_3_1_COMPLETION_REPORT.md).

> Stage 3.1 design deliverable 15 · 2026-12-20 · Status: **design, awaiting approval**.
> Starts only after explicit approval. Dependency order; one commit per milestone; nothing pushed.

| Milestone | Contents | Depends on | Acceptance criteria |
|---|---|---|---|
| **O1 Deterministic core** | `src/lib/run.ts`, `task.ts`, `journal.ts`, `patch-id.ts`, `bar-check.ts`; CLI `run init/show/checkpoint/autonomy validate`, `task new/validate/dispatch/collect/set-status/graph/conflicts`, `journal add/show`, `verdict add/check`, `check-bar`; schemas `run`, `task`; templates | — | unit + contract tests: status transitions, refusal of VERIFIED without ledger evidence, overlap refusal, dependency cycle detection, idempotent re-runs, journal redaction, patch-id stable across rebase; all existing tests green |
| **O2 Discovery** | `capabilities.ts` + CLI `capabilities`; `check-capabilities`, `check-playbooks`; catalog updates | O1 | index builds from frontmatter; dangling-name and duplicate-trigger checks fail on fixtures; budget enforced |
| **O3 Content** | 11 modules, 13 playbooks, 5 principles files, worker.md; lint rules for modules/playbooks | O2 | `check-playbooks` and module lint pass; every referenced skill/agent/module exists; token budgets met |
| **O4 Skills & agents** | `orchestrate` (MI), `arena`, `interrogate`, `autopilot`, `pickup`; interrogator agent; small changes to plan/build/review/status/help and agent prompts | O3 | check-skills/agents/context pass; listing ≤ 2,400 chars; existing skill bodies otherwise unchanged (diff review) |
| **O5 Integration** | digest active-run line; project config `orchestration` section (tighten-only) + schema; docs/user/orchestration.md; generated command reference; capability + traceability matrices updated | O4 | digest budget ≤ 600 tokens worst case; config tests; link check; `pnpm check` green |
| **O6 Evaluation assets** | eval cases (orchestrate fires/quiet + 20 scenarios + ablation arm config) via gen-evals; E2E scenario fixtures | O4 | cases generated and linted; **not run without your OK** |
| **O7 Validation & report** | smoke install; headless spot checks (approved scope only); STAGE_3_1_COMPLETION_REPORT | O5, O6 | report with actual results; statuses honest |

Estimated size: ~25 new content files, ~8 new TS modules, ~60–80 new tests, ~25 eval cases.

Risks: routing quality unknown until evals run (R-O1); worktree base setting may block parallel
writes on many machines (R-O2, serial fallback); listing budget close to the limit (R-O3); added
context cost per orchestrated run (R-O4, measured by the ablation arm); complexity for maintainers
(R-O5, mitigated by linting and the generated index).
