# Stage 3 Implementation Inventory (input to Stage 3.1)

> **Archived record, kept as written.** Describes the code before orchestration was added. Current: [Architecture](../../03-architecture.md).

> Stage 3.1 supporting document · 2026-12-20 · Branch `claude/stage3.1-orchestration` from `a821e4e`.
> Built by inspecting the committed implementation, not the Stage 2 specs. Status values are
> quoted from `docs/stage3/IMPLEMENTATION_STATUS.md` and the traceability matrix.
> **V** = verified by tests or live runs; **I** = implemented, not verified (static checks only).

## 1. Designed vs implemented vs verified (summary)

| Area | Designed (Stage 2) | Implemented (Stage 3) | Verified |
|---|---|---|---|
| Plugins | 2 (core, guard) | 2 | V: validate + isolated install |
| Skills | 17 (12 model-invocable, 5 command-only) | 17 | Structure V; behaviour I (76 evals written, none run) |
| Agents | 6 | 6 | Registration V; behaviour I |
| Hooks | 4 core + 2 guard | 4 + 2 | V (unit, contract, process, live stop-gate round trip, Windows only) |
| Workflow | 1 (review-lenses) | 1 | Registration V; never executed (D-04: lens agents not tool-restricted) |
| CLI | 8 commands | 8 (+ workspace update/list, decisions list) | V (20 contract tests) |
| MCP | none (ADR-011) | none | n/a |
| References / templates / schemas | 8 / 7 / 2 | 8 / 7 / 2 | Links V; schema agreement V |
| Evals | L5 behavioural suite | 76 cases + staging runner | I (never run) |
| CI | 3 OS × 3 Node | defined | I (never run) |

Everything verified so far was verified on Windows with Claude Code 2.1.346.

## 2. Component inventory

Orchestration role column: how the component can serve a coordination layer (Part 4 of the brief).

### 2.1 Skills (`plugins/codeneym/skills/<name>/SKILL.md`)

| Name | Purpose | Responsibilities | Dependencies | Status | Reusability | Limitations | Potential orchestration role |
|---|---|---|---|---|---|---|---|
| orient | Map code before changing it | entry points, tests, verify commands, risks, `TRACK:` proposal | host Explore, tracks.md, CLI workspace | I | High | read-only; ≤ 25-line note | **Task intelligence input**: discovery step of classification |
| define | Agreed, testable definition | ≤ 3 questions, criteria, non-goals, spec + approval (full) | spec template, plan-critic | I | High | — | Requirements extraction for any playbook |
| research | Sourced external facts | delegate to researcher, label confidence | researcher, WebFetch/Search | I | High | web may be denied | Research step in playbooks |
| plan | Approach + verifiable tasks | options, `DECISION:`, interfaces, tasks with verify; plan file + critic (full) | plan template, plan-critic | I | High | tasks are a markdown list; **no dependency graph or parallelism marks** | **Decomposition engine** (needs dependency/ownership fields for parallel work) |
| build | Implement in verified slices | slices, test-first, scope control, delegated mode (brief → implementer → review → ≤ 3 fix rounds) | test-first, verify, CLI brief, implementer, reviewer | I | High | **strictly one implementer at a time**; no worktree isolation | **Execution engine** for sequential work; base for swarm |
| test-first | Red/green proof | test command discovery, red, green, refactor | evidence.md | I | High | — | Discipline used inside execution |
| debug | Root cause | reproduce, hypothesis, fix, regression, 3-attempt stop | test-first, verify, researcher | I | High | — | Bug-fix playbook core |
| verify | Evidence before claims | ledger read, run checks, evidence table, waivers | CLI ledger, verifier | I (stop gate V) | High | per-session ledger only | **Verification gate** of every playbook |
| review | Independent review | package, reviewer/lenses, judge findings, decisions, ≤ 3 rounds | CLI review-package/decisions, reviewer, security-auditor, review-lenses | I | High | — | Independent-review mechanism (interrogation precursor) |
| respond | Act on review feedback | verify each comment, dispositions, replies | verify, CLI decisions | I | Medium | — | PR-management playbook step |
| audit | Threat-model-first audit | threat model, auditor, PoCs | security-auditor | I | High | — | Security gate |
| document | Docs and ADRs true to change | drift, ADRs, changelog | templates | I | High | — | Delivery step |
| status | Report work state | CLI status, plan tasks | CLI | I (CLI V) | High | single work item focus | **Progress reporting** base |
| doctor | Health diagnostics | CLI doctor, causes, fixes | CLI | I (CLI V) | Medium | — | Orchestration diagnostics base |
| help | Reference card | static card | — | I | Low | static | Lists entry points |
| setup | Project config with approval | discover commands, propose, write after yes | CLI config validate | I | Medium | — | Config for routing policy |
| release | User-gated integration | evidence + review check, options, explicit choice | ledger, gh | I | High | — | Shipping/PR creation playbook end |

### 2.2 Agents (`plugins/codeneym/agents/*.md`)

| Name | Tools | Purpose | Status | Limitations | Potential orchestration role |
|---|---|---|---|---|---|
| implementer | Read Grep Glob Edit Write NotebookEdit Bash PowerShell; 60 turns | one task from a brief | I | no worktree isolation; brief has no explicit file-ownership field | **Swarm/parallel worker** (with ownership + `isolation: worktree`) |
| reviewer | Read Grep Glob; 30 | independent review | I | — | Interrogator / integration reviewer |
| security-auditor | Read Grep Glob; 40 | threat-model review | I | — | Security lens |
| plan-critic | Read Grep Glob; 15 | spec/plan gap critique | I | — | Plan interrogation |
| verifier | Bash PowerShell Read Grep Glob; 20; haiku | run checks, report | I | — | Specialized verification |
| researcher | Read Grep Glob WebFetch WebSearch; 25 | sourced research | I | — | Research coordinator worker |

No agent has the Agent tool (depth 1) — orchestration must stay in the main thread or a workflow.

### 2.3 Hooks

| Hook | Event | Status | Orchestration role |
|---|---|---|---|
| session-digest | SessionStart | V | **Session pickup**: already points to the active work item |
| change-tracker | PostToolUse edit tools | V | Feeds evidence; records `agentType` → attribution of delegated edits |
| evidence-recorder | PostToolUse(Failure) Bash/PowerShell | V | Evidence per worker (attributed by `agent_type`) |
| stop-gate | Stop | V | Completion check for the main thread (not SubagentStop) |
| bash-guard / write-guard (guard plugin) | PreToolUse | V (rules) | Governance for delegated and autonomous work (fires inside subagents) |

### 2.4 Workflow, CLI, data

| Component | Location | Status | Orchestration role |
|---|---|---|---|
| review-lenses | `plugins/codeneym/workflows/review-lenses.js` | registers; not run | Template for Claude Code-native fan-out (pipeline/agent with schema) |
| CLI | `src/cli` → `dist/cli.mjs` | V | **Deterministic coordination state**: work items, briefs, packages, decisions, ledger |
| Run workspace | `.codeneym/run/<id>/` (state.json, task briefs/reports, review packages, decisions.md) | V | Natural home for task contracts, results and checkpoints |
| Ledger | `${CLAUDE_PLUGIN_DATA}/sessions/<id>.json` | V | Evidence per session; **not shared across sessions** (resume re-verifies) |
| Project config | `.codeneym/config.json` | V | Place for routing/orchestration policy (tighten-only) |

### 2.5 References, templates, tests, docs

- References: tracks, evidence, severity, definition-of-done, review-checklist, security-checklist,
  handoff-formats (status tokens, prompt shape), untrusted-content — **handoff-formats and tracks
  are the seeds of task contracts and execution levels.**
- Templates: spec, plan, task-brief, review-report, adr, release-notes, research-note.
- Tests: 212 (unit/contract/process); static checkers enforce skill/agent anatomy and budgets.
- Evals: 76 cases (fires/quiet/behaviour/pressure), none run.

## 3. Constraints the orchestration design must respect

1. **Listing budget:** model-invocable descriptions use 2,094 of 2,400 chars (§7 of the skill
   architecture). Each new model-invocable skill costs ~150–250 chars.
2. **Depth 1:** plugin agents can't spawn agents; coordination lives in the main thread (skills) or
   in a workflow script.
3. **Workflow API:** documented `agent()` options are `label`, `schema`, `stallMs`, model — no named
   agent type (D-04). Workers inside workflows aren't tool-restricted.
4. **Plugin agents ignore** `hooks`, `mcpServers`, `permissionMode`, `initialPrompt`; `isolation:
   worktree` **is** a supported agent field (Stage 2 §2, unused so far).
5. **No background services:** autonomy must use Claude Code's own mechanisms (turns, Stop hook,
   scheduled tasks/loops the user starts, workflows), not daemons.
6. **Evidence ledger is per session**; cross-session pickup relies on files.
7. **Existing behaviour must be preserved** (Stage 3 tests, 17 skills, 6 agents).
