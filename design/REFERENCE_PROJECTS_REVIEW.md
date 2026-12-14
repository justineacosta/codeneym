# codeneym: Reference Projects Review (superpowers, ponytail)

> Stage 2 refinement, 2026-12-14. Reviewed from shallow clones of the default branches:
> - **obra/superpowers** v7.1.0 (commit `522986d`, 2026-12-11), MIT.
> - **DietrichGebert/ponytail** v5.4.0 (commit `5cc6136`, 2026-12-13), MIT.
>
> Both were read at file level: manifests, hooks, skills, scripts, tests and benchmarks. Their
> claims are cited as theirs. Platform facts they rely on were re-checked against the official
> docs where it mattered (marked ✔ docs). This document records *what we learned*. The changes
> it caused are spread through the other design documents and marked "(ref review)".

## 1. What each project is

| | superpowers | ponytail |
|---|---|---|
| Purpose | A complete development **methodology**: brainstorm → plan → worktree → subagent-driven development with TDD → review → verify → finish | A "lazy senior dev" **engineering discipline**: smallest complete change, plus review, audit, debt and task-to-PR tooling |
| Shape | 1 plugin, 15 skills, **no agent files**, 1 SessionStart hook; subagent prompts live inside skills (`implementer-prompt.md`, `task-reviewer-prompt.md`) | 1 plugin, 7 skills (+7 commands for other hosts), 3 hooks (SessionStart, SubagentStart, UserPromptSubmit) + a **mod** ("band") with a local board |
| Activation | SessionStart injects the `using-superpowers` bootstrap ("check for skills before any response") | Always-on rules at SessionStart, re-injected into subagents; modes `lite` / `full` / `ultra` / `off` |
| Hosts | ~16 agent hosts | ~20 agent hosts |
| Quality evidence | Headless `claude -p` skill tests, pressure scenarios (skill TDD), explicit/multi-turn trigger tests, skill-size limit, Windows hook tests | Agentic A/B benchmark (39 tasks, with vs without, hidden checks), promptfoo single-shot benchmarks, 28 unit/integration test files |

## 2. Findings by the eight review questions

### 2.1 Capabilities we overlooked
1. **SessionStart context never reaches subagents.** ponytail's `ponytail-subagent.js` exists for
   exactly this reason, and SubagentStart can return `additionalContext` (✔ docs `hooks#subagentstart`).
   → Our router, mode and memory brief must also be injected through **SubagentStart**.
2. **Compaction truncates skills.** Only the **first 5,000 tokens** of each invoked skill are
   re-attached, within a 25,000-token combined budget (✔ docs `skills`). superpowers enforces
   < 20,000 bytes per `SKILL.md`. → Our "≤ 400 lines" rule becomes "≤ 5,000 tokens with critical
   rules first; detail in `references/`".
3. **User-only skills cost no context.** With `disable-model-invocation: true` the description is
   not in context (✔ docs `skills`). → Every side-effecting command is user-only, which makes a
   large catalog affordable.
4. **Startup hooks may run with a broken or empty PATH** (superpowers `hooks/session-start`
   comment, citing anthropics/claude-code#43127), and forks cost tens of ms in Git Bash on
   Windows. → A risk for our Node-on-PATH hooks; extends Spike S1 and adds Windows/PATH tests.
5. **`/skill-doctor`** (v2.1.252+) reports per-skill cost and usage (✔ docs). → Used in our
   context-budget practice.
6. **Plugins can mix classic hooks and a mod module** in one plugin, with `types` d.ts for the mod
   (ponytail manifest). → Confirms the codeneym-ui design.

### 2.2 Skills and workflows worth incorporating
- From superpowers: brainstorming (intent first, approaches, design doc, builder check), writing
  plans (bite-sized tasks with exact paths and verification), worktrees with a clean baseline,
  subagent-driven development (fresh implementer per task → task review for spec + quality →
  capped fix loop → final branch review), TDD, systematic debugging (4 phases), verification
  before completion, requesting/receiving review, finishing a branch, dispatching parallel
  agents, writing skills (TDD for skills), diagnosing sessions.
- From ponytail: the **smallest-complete-change ladder** (does it need to exist → reuse → stdlib
  → installed dep → one line → minimum) with a **never-cut list** (trust-boundary validation,
  data-loss handling, security, accessibility); **review** that reads touched code and callers,
  with 4-part findings (what / problem / fix / if we skip it), severity groups and a verdict;
  **audit** (map first, ranked); **debt ledger** (`shortcut: <limit>, <upgrade trigger>`);
  **task-to-PR** with fresh-reviewer rounds; the end-of-reply "not checked / risk" line.

### 2.3 Missing agent responsibilities
**task-reviewer** (spec compliance + quality per task), **final-reviewer** (whole branch against
spec and plan), **pr-reviewer** (fresh context; posts one inline GitHub review), **plan-checker**
(pre-flight review of a plan before execution).

### 2.4 Better plugin architecture approaches
- **Prompt assets inside skills** (`references/`, task-brief templates) keep orchestration
  self-contained. We keep agent *definitions* for tool restriction (security) and put task
  *briefs* in skill references.
- **One source of truth per prompt** (ponytail's `check-rule-copies.js`). → Router, mode rules
  and lean ladder are generated from one source file into hooks and skills, with a CI check.
- **Scripts beside skills** for deterministic steps (superpowers `sdd-workspace`, `task-brief`,
  `review-package`). → Our equivalents are bundled Node entry points that skills call.

### 2.5 Skill organisation and activation
- A **compact router** (injected, ≤ 300 tokens) instead of superpowers' full bootstrap.
- **Modes** (`off` / `lite` / `standard` / `strict`) adapted from ponytail, switched by a
  user-only command; mode also sets the test rule (decided: mode-dependent).
- Three invocation classes: **auto** (description in context), **user-only** (no context cost),
  **background** (`user-invocable: false`, for knowledge skills).

### 2.6 Automation and orchestration
- **Execution ledger** (superpowers: re-dispatching completed tasks after compaction was "the
  single most expensive failure observed") → a per-plan ledger under `.codeneym/runs/<plan>/`,
  trusted over memory after compaction.
- **"Rulings, not stalls"**: autonomous runs decide ambiguities, record them, and stop only for
  destructive, security-sensitive, outward-facing or hopeless situations. This aligns exactly with
  guard's `ask` set.
- **Capped loops**: fix loop per task; review rounds (ponytail caps at 10).
- **Worktree per task** enables parallel task-to-PR runs.

### 2.7 Testing and QA
- **Agentic A/B benchmark**: the same tasks with vs without codeneym, measuring hidden-check
  pass rate, lines of code, tokens, cost and time.
- **Skill TDD with pressure scenarios**: baseline without the skill (record rationalisations),
  then with it.
- **Explicit and multi-turn trigger tests**, including a cheaper-model run.
- **Static checks**: skill size, no dev files in skills, version consistency, Windows hook
  invocation, UTF-8 stdin, atomic config writes.

### 2.8 Features that make codeneym more useful
Status band (cost, tokens, time, tests passed, reuse) and a local board; session diagnosis;
modes; debt ledger; task-to-PR; an end-of-reply risk line.

## 3. What we deliberately do *not* copy

| Item | Reason |
|---|---|
| Multi-host adapters (Codex, Cursor, …) | Decided: Claude Code only; skills written host-neutral |
| Full mandatory bootstrap every turn | Context cost; replaced by the compact router |
| Reading Claude Code transcript JSONL (ponytail band import, superpowers diagnosis) | Format is internal and unstable (`sessions`). We use our own metrics, `/export`, and the documented `transcript_path` only best-effort |
| ponytail webhook export of task rows | Data leaves the machine; our team sync is the opt-in path |
| Shell-script hooks with `run-hook.cmd` polyglot | We use bundled Node with exec form; the PATH risk is handled by spike and tests instead |
| "Delete code written before tests" as a universal rule | Decided: test rules depend on mode |

## 4. Attribution
Ideas adapted from both MIT-licensed projects are credited in `NOTICE` and in the relevant skill
`references/`. No text is copied verbatim into shipped skills; ours are rewritten for codeneym's
architecture, modes and guard integration.
