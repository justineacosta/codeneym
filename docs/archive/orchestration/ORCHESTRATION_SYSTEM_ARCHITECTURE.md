# Orchestration System Architecture

> **Archived record, kept as written.** Approved and built, with 11 modules instead of 10. Current: [Orchestration](../../ARCHITECTURE.md#orchestration).

> Stage 3.1 design deliverable 2 · 2026-12-20 · Status: **design, awaiting approval**.
> Builds on the Stage 3 implementation ([STAGE_3_IMPLEMENTATION_INVENTORY.md](STAGE_3_IMPLEMENTATION_INVENTORY.md))
> and the four-reference analysis ([ORCHESTRATION_REFERENCE_ANALYSIS.md](ORCHESTRATION_REFERENCE_ANALYSIS.md)).
> Labels: [V] verified fact · [R] recommendation · [A] assumption.

## 1. Decision in one paragraph

codeneym gets a **modular hybrid orchestration layer**:
- **One lightweight model-invocable coordinator skill**, `orchestrate`. It understands the
  request, picks an execution level and a playbook, and routes.
- **Ten orchestration modules**, plain reference files read on demand: levels, routing,
  decomposition, delegation, parallel work, integration, verification, recovery, approvals,
  reporting.
- **Thirteen playbooks**, also plain files, that sequence the *existing* skills and agents.
- **Four command-only entry skills** for explicit modes: `arena`, `interrogate`, `autopilot`,
  `pickup`.
- **One new agent**, `codeneym:interrogator`: read-only, but with shell access, so it can prove
  findings by running commands.
- **CLI extensions** that make coordination state deterministic: runs, task contracts, dependency
  and ownership checks, the journal, and a capability index.

Specialist work stays in the 17 existing skills and 6 agents. No MCP server, no background service
and no new hook event.

Why hybrid (alternatives in [ORCHESTRATION_ARCHITECTURE_DECISIONS.md](ORCHESTRATION_ARCHITECTURE_DECISIONS.md) OD-01):

| Option | Verdict |
|---|---|
| 1. One central entry skill containing everything | Rejected: violates "no giant skill"; post-compaction only the first 5,000 tokens are re-attached [V] |
| 2. Many distributed model-invocable orchestration skills | Rejected: listing budget (2,094/2,400 used) and routing collisions with existing skills |
| 3. Workflow-driven (Claude Code workflow scripts) | Partial: workflow `agent()` can't select named, tool-restricted agents [V] (D-04); good for read-only fan-out only |
| 4. Agent-led (a coordinator subagent) | Rejected: plugin agents can't spawn agents (depth 1) and can't talk to the user; coordination must stay in the main thread |
| **5. Hybrid: thin coordinator + on-demand modules + playbooks + deterministic CLI** | **Chosen** |

## 2. Component view

```mermaid
flowchart TB
  U([User request]) --> O["orchestrate (model-invocable)<br/>understand · level · playbook · route"]
  O -->|L0| D[Answer / edit directly]
  O -->|L1| S1[One existing skill or agent]
  O -->|"L2-L4: read on demand"| M["Orchestration modules<br/>levels · routing · decompose · delegate · parallel ·<br/>integrate · verify · recover · approvals · report"]
  O --> PB["Playbooks (13 files)<br/>feature · bug-fix · investigate · refactor · performance ·<br/>prototype · multi-phase · harden · decision · ship ·<br/>autonomous-run · pickup · skill-dev"]
  PB --> SK["Existing skills<br/>orient define research plan build test-first debug verify<br/>review respond audit document release status doctor setup"]
  PB --> AG["Agents<br/>implementer reviewer security-auditor plan-critic verifier researcher<br/>+ interrogator (new)"]
  M --> CLI["CLI: run · task · journal · capabilities<br/>(+ existing workspace brief review-package decisions ledger)"]
  CLI --> FS[(".codeneym/run/&lt;id&gt;/<br/>run.json · task-*.md · task-*-result.md · journal.md")]
  H["Existing hooks<br/>digest · change-tracker · evidence-recorder · stop-gate · guard"] --> L[(Evidence ledger)]
  CLI --> L
  H -->|digest names active run + next task| O
  CMD["Command entry points<br/>/codeneym:orchestrate · arena · interrogate · autopilot · pickup · status"] --> O
```

Responsibilities are split cleanly:

| Layer | Owns | Never does |
|---|---|---|
| `orchestrate` + modules | deciding *what work, in what order, by whom*; tracking; integration; final report | specialist work (testing, reviewing, implementing) |
| Playbooks | the sequence for a task type, checkpoints, Reply contract | restating a specialist skill's procedure |
| Existing skills | their specialist procedures (unchanged behaviour) | coordination across workers |
| Agents | assigned tasks under contracts | spawning agents, asking the user directly, setting VERIFIED |
| CLI | deterministic state: contracts, statuses, ownership overlap, dependency order, evidence-bound VERIFIED, journal | judgment |
| Hooks | facts (edits, evidence, stop gate, guard), digest pointer to the active run | orchestration decisions |

## 3. Execution levels (complexity-based orchestration)

Coordination depth is chosen separately from the existing **tracks** (risk process). One line
announces both: `ROUTE: L2 · playbook feature · track standard (3 files, new endpoint, no risk escalators)`.

| Level | Name | Selection criteria (first match from the top wins, then cap by user preference) | Mechanics |
|---|---|---|---|
| **L4** | Extended multi-phase | spans sessions or > ~1 day of work; > ~3 independent workstreams; explicit autonomous run; multi-PR delivery | run file with phases and checkpoints, journal, periodic verification, pickup/pause; usually L3 inside each phase |
| **L3** | Multi-agent | ≥ 3 plan tasks with real independence **or** an explicitly requested arena/interrogation/parallel review; full track with delegation | task contracts, dependency graph, ownership check, delegation (serial by default, parallel when the throughput checkpoint passes), integration, independent verification |
| **L2** | Coordinated workflow | several skills in sequence (define → plan → build → verify → review) in one session | playbook steps as todos; existing skills; at most the reviewer/verifier agents |
| **L1** | Single specialist | the request matches exactly one skill or agent (debug a failure, review a diff, research a question) | route to that skill/agent; no run file |
| **L0** | Direct | questions, explanations, tiny edits, anything one tool call or a few lines settles | answer/do it; normal verification rules still apply to code edits |

Rules [R]:
- Pick the **lowest level that does the job**; escalate only on evidence (scope grew, a task is
  independent, the user asks). Announce escalation: `ROUTE: L2 → L3 (plan has 5 independent tasks)`.
- L0/L1 create **no orchestration files**. L2 uses the existing work item only if the track already
  creates one. L3/L4 create `run.json`.
- Parallelism is never implied by a level; it needs the throughput checkpoint
  ([ORCHESTRATION_PARALLEL_EXECUTION.md](ORCHESTRATION_PARALLEL_EXECUTION.md)).

## 4. Execution lifecycle

Improved from the brief's 18-step chain: classification steps merge into one decision, and
**checkpoint** and **approval** are explicit phases.

```mermaid
flowchart LR
  A[1 Understand] --> B["2 Route<br/>(level, playbook, track)"]
  B -->|L0/L1| X[Execute directly] --> V
  B -->|L2+| C["3 Plan & decompose<br/>(tasks, deps, ownership)"]
  C --> D{4 Approval gate?}
  D -->|needed| D2[Ask user] --> E
  D -->|not needed| E["5 Dispatch<br/>(contracts, delegate)"]
  E --> F["6 Execute & track<br/>(journal, statuses)"]
  F --> G[7 Integrate]
  G --> V["8 Verify<br/>(evidence, independent review)"]
  V -->|fail| R["9 Recover / replan"] --> E
  V -->|pass| K[10 Checkpoint] --> P[11 Report]
```

| Phase | Responsible | Inputs | Outputs | Decisions | Failure conditions | Completion |
|---|---|---|---|---|---|---|
| 1 Understand | `orchestrate` | request, conversation, digest (active run?) | goal restated, constraints, ambiguities, risks | resume an active run vs new work; ask (≤ 3 questions) vs assume | contradictory requirements → ask | goal + constraints stated |
| 2 Route | `orchestrate` + `routing.md`, `levels.md`, capability index | understanding | `ROUTE:` line; playbook chosen (or none for L0/L1) | level, playbook, track, specialist | no fitting playbook → `decision`/custom phases via `decompose.md` | route announced |
| 3 Plan & decompose | playbook → `plan` skill + `decompose.md` | spec/criteria | tasks with deps, ownership, verification; throughput checkpoint | serial vs parallel; which agent per task | cyclic deps, ownership overlap → re-split | `cli task validate` passes for all tasks |
| 4 Approval gate | `approvals.md` | plan, risks | user decision | which actions need a yes; propagate declines | hedged reply → ask again once | clear yes, or no gate needed |
| 5 Dispatch | `delegate.md` + CLI | contracts | IN_PROGRESS tasks, agent calls | isolation (worktree?) per task | agent unavailable → fallback | all ready tasks dispatched |
| 6 Execute & track | agents / main thread; CLI journal | contracts | results, journal lines | retry vs block | failure, timeout, scope violation | each task has a result or a terminal status |
| 7 Integrate | `integrate.md` | results | merged changes, conflict list | resolve conflicts, reject contradictory work | unresolved conflict → user | integration diff applies, builds |
| 8 Verify | `verify.md` → `verify`, `review`/`interrogate`, `audit` | integrated change, criteria | evidence table; verdicts | which reviewers (author ≠ verifier) | checks fail, findings | each criterion has evidence; tasks VERIFIED via CLI |
| 9 Recover / replan | `recover.md` | failures | revised plan, retries | retry, reassign, re-scope, stop | 3 failed attempts → user | plan feasible again, or stopped with a report |
| 10 Checkpoint | CLI `run checkpoint` | state | `run.json` checkpoint + journal line | — | write error → report | checkpoint recorded |
| 11 Report | `report.md` | everything | final report (playbook Reply contract) | — | — | delivered |

## 5. State model (files only)

- `.codeneym/run/<id>/state.json` (existing work item) ← unchanged.
- `.codeneym/run/<id>/run.json` (new): `schema: codeneym.run/1`, level, playbook, track, goal,
  completion predicate (L4), phases, task ids and statuses, checkpoints, declined actions,
  approvals given, worktree map.
- Task contracts/results and `journal.md`: see [ORCHESTRATION_TASK_CONTRACTS.md](ORCHESTRATION_TASK_CONTRACTS.md).
- Evidence: existing ledger; the CLI binds VERIFIED to ledger records.
- The SessionStart digest gains one line when an L3/L4 run is active: `Active run <id>: L3,
  playbook feature, 3/5 tasks verified, next T4 (blocked on T2).`

## 6. Interaction with Claude Code (verified constraints)

| Need | Claude Code mechanism [V] | Use |
|---|---|---|
| Delegation | Agent tool, `subagent_type: codeneym:<agent>` | all delegated work |
| Isolation for parallel writers | `isolation: "worktree"` on the Agent call or agent frontmatter; base = default branch unless the user sets `worktree.baseRef: "head"` | swarm/arena writers; orchestrator commits a checkpoint first (with consent) or uses the serial fallback |
| Background workers | custom subagents start in the background by default | parallel dispatch in one message |
| Skill discipline in workers | agent `skills` frontmatter preloads full skills; or the worker contract names them | implementer already follows test-first via its prompt |
| Read-only fan-out | workflow `pipeline()` + `agent()` with schema | review lenses, swarm *analysis*; never writers (no tool restriction) |
| Progress UI | `TaskCreate/TaskUpdate` when available | optional mirror of contracts |
| Autonomy | turns + Stop hook + user-started `/loop` (runs only model-invocable skills) | `autopilot` arms a run; `/loop /codeneym:orchestrate continue` continues it |
| Cross-session pickup | files + SessionStart digest | `pickup` |

## 7. What this does not do

- No background daemon, scheduler or MCP server.
- No new hook events in v1. A `TaskCompleted` gate was considered and deferred (OD-08).
- No agent teams (experimental, off by default).
- No cross-vendor judges (unavailable in Claude Code).
- No external messages (chat, tickets) without the user's explicit yes.
