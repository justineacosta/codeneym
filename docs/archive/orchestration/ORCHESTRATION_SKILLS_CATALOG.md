# Orchestration Skills Catalog

> **Archived record, kept as written.** Approved and built, with 11 modules instead of 10. Current: [Skills, commands and agents](../../USER_GUIDE.md#skills-commands-and-agents).

> Stage 3.1 design deliverable 3 · 2026-12-20 · Status: **design, awaiting approval**.

## 1. Shape: 5 skills + 10 modules

The brief lists 14 capability families (A–N). Making each a skill would cost listing budget and
create overlap with existing skills. Instead [R]:

- **Skills** (`plugins/codeneym/skills/<name>/SKILL.md`) are user-facing entry points:
  1 model-invocable (`orchestrate`) + 4 command-only.
- **Modules** (`plugins/codeneym/orchestration/<name>.md`) are on-demand reference files the
  coordinator reads at the phase that needs them (`Read ${CLAUDE_PLUGIN_ROOT}/orchestration/<name>.md`).
  They cost no listing budget. Claude Code's Skill tool can't invoke command-only skills, so Pstack
  also reads its hidden skills by path. Modules make that pattern explicit and linted.

Listing impact: `orchestrate` adds about 200 characters (2,094 → about 2,300 of 2,400). The four
command-only skills add nothing to the listing ([V] spike (c)).

### Capability family → component mapping

| Family | Component | Notes |
|---|---|---|
| A Task intelligence & classification | `orchestrate` §Understand + `levels.md` | reuses `orient` for code discovery and `define` for requirements |
| B Workflow discovery & selection | `routing.md` + playbooks | routing table generated from playbook frontmatter |
| C Skill discovery & routing | `routing.md` + capability index (`cli capabilities`) | overlap rules written once |
| D Agent discovery & routing | `routing.md` (agent table) | respects agent tool allowlists |
| E Planning & decomposition | `decompose.md` (extends the `plan` skill's output with deps/ownership) | `plan` skill stays the planner |
| F Delegation & coordination | `delegate.md` + `worker.md` + CLI `task` | contracts in the task-contracts doc |
| G Parallel execution | `parallel.md` (swarm) + `arena` + `interrogate` skills | serial by default |
| H Context & handoff | `delegate.md` (context packages) + `worker.md` | pointers, not pasted context |
| I Progress & dependencies | CLI `run`/`task graph` + `status` skill (extended) | deterministic |
| J Integration & synthesis | `integrate.md` | conflict detection via CLI |
| K Verification & quality | `verify.md` (orchestrates `verify`, `review`, `interrogate`, `audit`) | author ≠ verifier |
| L Recovery & replanning | `recover.md` + `pickup` skill | pause and pickup in one skill |
| M Human approval & decisions | `approvals.md` | propagation rules |
| N Reporting & delivery | `report.md` + playbook Reply contracts | evidence-first |
| (added) O Autonomy | `autopilot` skill + `recover.md` | completion predicate |
| (added) P Engineering principles | `plugins/codeneym/principles/*.md` | see principles doc |

## 2. Skills

### 2.1 `orchestrate` (model-invocable)

- **Purpose:** the single coordinator. Understand the request, choose level, playbook and track,
  route, and run the lifecycle for L2+ (reading modules as needed). It also continues an active
  run (`continue`) and is the target for `/loop`.
- **Description (draft, ≤ 200 chars):** "Use for multi-step or multi-part engineering work: choosing
  the approach, coordinating several skills or agents, parallel work, or continuing a codeneym
  run."
- **Activation:** the model, on multi-step or ambiguous-scope requests; the user via
  `/codeneym:orchestrate [request | continue | status]`. Single-skill requests stay with that skill.
- **Scope:** coordination only. It never restates specialist procedures.
- **Inputs:** request; digest (active run); capability index; project config.
- **Outputs:** a `ROUTE:` line; for L2+, playbook todos; L3/L4 `run.json` and contracts; the final
  report per the playbook's Reply contract.
- **Body (≤ ~2,500 tokens):** critical rules; Understand; Route (levels table summary + pointer to
  `routing.md`); Run (phase → module table); Continue; Stop conditions; Related.
- **Dependencies:** modules, playbooks, CLI `run`/`task`/`capabilities`, existing skills/agents.
- **Interaction rules:** never invoked by agents (depth 1); hands off to exactly one playbook at a
  time; re-routes only on a stated reason.
- **Verification:** routing evals (20 scenarios); `ROUTE:` line format checked by grader regex.
- **Limitations:** routing is model judgment over a table; quality depends on descriptions and is
  measured by evals, not guaranteed.

### 2.2 `arena` (command-only)

- **Purpose:** build N (2–3) independent attempts at one well-framed problem, judge them against a
  rubric the candidates don't see, pick a base, graft improvements.
- **Activation:** `/codeneym:arena <problem>`; or `orchestrate`/`prototype` playbook *proposes* it
  for one-way-door decisions and runs it only after the user's yes (cost warning).
- **Inputs:** problem statement, constraints, rubric (3–6 criteria), N.
- **Outputs:** synthesis note (`.codeneym/run/<id>/arena-<slug>.md`): candidates, judge scores,
  chosen base and why, grafts, rejections, verification.
- **Mechanics:** candidates = `codeneym:implementer` with `isolation: "worktree"`, one contract each,
  no rubric; judge = `codeneym:reviewer` (read-only) with the rubric and anonymised paths; lead reads
  all candidates, compares with the judge, grafts by hand, then `verify`.
- **Limitations:** same-vendor judge only (cross-vendor unavailable) — stated in the output; 3–4×
  cost; worktree base issue (needs committed state).

### 2.3 `interrogate` (command-only, also used by `verify.md`)

- **Purpose:** adversarial review where only run-proven findings survive.
- **Activation:** `/codeneym:interrogate [scope]`; `verify.md` uses it at L3+ for contested or
  high-risk changes (reading this skill by path).
- **Inputs:** scope (default: branch diff), intent (spec/criteria).
- **Outputs:** findings with command, output, how it breaks the intent, which adversary; dropped
  count per adversary. No fixes.
- **Mechanics:** 2–3 `codeneym:interrogator` agents (read-only + Bash), each "break this change;
  prove each finding with a run"; lead reruns each finding's command and keeps only reproduced
  failures; dedupe by root cause.
- **Limitations:** adversaries can run commands → guard and permissions apply; findings need a
  runnable surface.

### 2.4 `autopilot` (command-only)

- **Purpose:** arm a controlled autonomous run (L4) with a checkable completion predicate.
- **Activation:** `/codeneym:autopilot <goal>`; never inferred from "just do it".
- **Inputs:** goal, completion predicate (a command or checklist that can be evaluated),
  scope (paths), limits (max iterations, max time), permission ceiling.
- **Outputs:** `run.json` with `autonomy: {predicate, limits, stop_conditions}`; then iterations via
  `orchestrate continue` until the predicate holds or a stop condition fires; final report.
- **Mechanics:** shows the run contract and asks for one clear yes; suggests
  `/loop /codeneym:orchestrate continue` for unattended pacing (user-started; Claude Code feature).
- **Limitations:** never bypasses permissions; never does always-human actions; no background
  service.

### 2.5 `pickup` (command-only)

- **Purpose:** resume prior work (session pickup) **and** pause safely (`/codeneym:pickup pause`).
- **Inputs:** active run/work item (from digest or `--work`), git state, journal.
- **Outputs (resume):** where work stopped, inherited vs to-redo items, resume point, re-verified
  claims; then hands back to `orchestrate continue`. **Outputs (pause):** safe boundary, checkpoint,
  resume note in `run.json`, optional `wip:` commit only with the user's yes.
- **Limitations:** evidence from earlier sessions isn't trusted; it's re-run (ledger is per session).

## 3. Modules (`plugins/codeneym/orchestration/`)

Each module: ≤ 2,000 tokens, sections *Purpose · When to read · Inputs · Procedure · Outputs ·
Checks · Failure handling*. Linted by an extended `check-skills` (anatomy, budget, links).

| Module | Purpose | Read at phase | Key contents |
|---|---|---|---|
| `levels.md` | choose L0–L4 | Route | criteria table, escalation/de-escalation rules, examples |
| `routing.md` | pick playbook, skills, agents | Route | how to use the generated index, overlap rules, anti-triggers, no-fit fallback |
| `decompose.md` | task graph | Plan | dependency rules, `files_owned`, throughput checkpoint, task sizing, contract fields |
| `delegate.md` | dispatch work | Dispatch | contract creation, agent choice, prompt shape, isolation choice, context packages |
| `worker.md` | kickoff contract for every delegate | (agents read it) | ≤ 15 lines: authority via lead, scope = contract, ask by returning BLOCKED, evidence, result file |
| `parallel.md` | swarm & conflict prevention | Dispatch | independence test, worktree procedure, serial fallback, aggregation |
| `integrate.md` | merge results | Integrate | collect, ownership violations, conflicts, contradictory recommendations, traceability |
| `verify.md` | verification orchestration | Verify | per-level verification matrix, author ≠ verifier, patch-id rule, when to interrogate/audit |
| `recover.md` | failures, replanning, continuation | Recover | failure table, retry limits, reassignment, replan, autonomy loop step |
| `approvals.md` | human decisions | any | always-human actions, propagation, when to ask vs proceed, how to present options |
| `report.md` | final report | Report | report skeleton, status vocabulary, evidence table, NOT CHECKED |

## 4. Changes to existing skills (minimal)

| Skill | Change | Why |
|---|---|---|
| `plan` | add optional `Depends on:` and `Files:` (already) + `Owner:` lines per task; mention `decompose.md` at L3 | contracts need deps/ownership |
| `build` | delegated mode reads `delegate.md`; allows parallel only via `parallel.md` | single source of delegation rules |
| `review` | mentions `interrogate` as an option | one more review mode |
| `status` | shows the active run and task graph via `cli run show` | progress reporting |
| `help` | lists new commands and levels | discoverability |
| all others | unchanged | preserve behaviour |
