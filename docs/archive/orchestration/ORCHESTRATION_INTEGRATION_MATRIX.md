# Orchestration Integration Matrix

> **Archived record, kept as written.** Approved and built. Current: [Architecture](../../ARCHITECTURE.md#overview).

> Stage 3.1 design deliverable 14 · 2026-12-20 · Status: **design, awaiting approval**.

## 1. New components → existing components

| New component | Skills used | Agents used | Commands | Hooks | Workflows | MCP / external | CLI |
|---|---|---|---|---|---|---|---|
| `orchestrate` | all (via playbooks) | all (via delegate.md) | `/codeneym:orchestrate` | digest supplies active run | review-lenses (via review) | `gh`/user MCP only through existing skills | run, task, capabilities |
| `arena` | plan, build, verify | implementer (worktree), reviewer (judge) | `/codeneym:arena` | evidence/guard fire in workers | — | — | run, task, verdict |
| `interrogate` | verify, review | interrogator | `/codeneym:interrogate` | guard covers interrogator commands | — | — | task, verdict |
| `autopilot` | orchestrate, verify | per playbook | `/codeneym:autopilot` | stop gate unchanged | — | user's `/loop` | run (autonomy) |
| `pickup` | status, verify | — | `/codeneym:pickup` | digest names the run | — | — | run, journal |
| modules | plan, build, verify, review, audit | per module | — | — | review-lenses (read-only fan-out) | — | per module |
| playbooks | see playbook catalog | see catalog | — | — | — | per playbook | — |
| interrogator agent | — | — | — | evidence + guard hooks fire (agent_type attribution) | — | — | — |
| CLI run/task/journal/capabilities/verdict | — | — | used by skills | ledger read for VERIFIED | — | — | — |
| digest change | — | — | — | SessionStart | — | — | reads run.json |

## 2. Existing components: impact

| Existing | Impact | Behaviour preserved? |
|---|---|---|
| 12 lifecycle skills | 4 get small additions (plan, build, review, status/help); others untouched | yes: single-skill requests still go to them (regression evals) |
| 5 command skills | status/help extended | yes |
| 6 agents | prompt gains the worker.md line and result format; tools unchanged | yes |
| Hooks | digest adds one line when a run is active | yes (digest budget re-checked) |
| CLI | new commands; existing commands unchanged; `brief` kept | yes (existing 20 contract tests stay green) |
| Workflow review-lenses | reused | yes |
| Guard plugin | unchanged; covers delegated/autonomous work | yes |
| Project config | new optional `orchestration` section: `maxParallel` (≤ 4), `arena: off|ask` (tighten-only) | yes |
| Evals | +25 cases; existing 76 unchanged | yes |

## 3. Capability matrix additions (to CAPABILITY_IMPLEMENTATION_MATRIX after approval)

| ID | Capability | Mechanism | Class |
|---|---|---|---|
| CAP-52 | Task routing (level, playbook) | `orchestrate` + capability index | NP + SCR |
| CAP-53 | Playbooks | playbook files | NP (content) |
| CAP-54 | Task contracts & status | CLI task + templates + schemas | SCR |
| CAP-55 | Parallel work with conflict prevention | parallel.md + CLI overlap + worktree isolation (host) | NP + SCR + HC |
| CAP-56 | Arena | `arena` skill | NP |
| CAP-57 | Interrogation | `interrogate` + interrogator agent | NP |
| CAP-58 | Evidence-bound VERIFIED + patch-id verdicts | CLI | SCR |
| CAP-59 | Controlled autonomy | `autopilot` + run autonomy contract + host `/loop` | NP + SCR + HC |
| CAP-60 | Session pickup / safe pause | `pickup` + run/journal + digest | NP + SCR |
| CAP-61 | Orchestration journal (audit) | CLI journal | SCR |
| CAP-62 | Shared principles library | principles files | NP (content) |
| CAP-63 | Bar-not-lowered check | CLI `check-bar` | SCR |
