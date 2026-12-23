# Reference Project Comparison: Superpowers, Ponytail, Agent Skills

> **Archived record, kept as written.** Stage 3.1 added a fourth project, Pstack. Current: [later comparison](../orchestration/ORCHESTRATION_REFERENCE_ANALYSIS.md).

> Stage 2 deliverable 3 of 19 · codeneym · 2026-12-15 · Status: for review
>
> Method: each repository was shallow-cloned and studied by a read-only research pass. Nothing
> in any repository was executed. The detailed notes, with file inventories and evidence, are in
> [`reference-notes/`](reference-notes/). Claims below cite repository files at a pinned commit:
>
> - **SP** = `https://github.com/obra/superpowers/blob/522986dabe61efd8bee711a6ffe30df679cf6195/`
> - **PT** = `https://github.com/DietrichGebert/ponytail/blob/c01848810e995f356b91dfcf5d1d24fa8c5dda67/`
> - **AS** = `https://github.com/addyosmani/agent-skills/blob/57d90c8b288b6d87787e6451f24af6e095ef4488/`
>
> These projects are inspiration only. codeneym copies no text or code from them (see §8).

## 1. Snapshots

| | Superpowers | Ponytail | Agent Skills |
|---|---|---|---|
| Repo, version | obra/superpowers v7.1.0 (2026-12-11) | DietrichGebert/ponytail v5.4.0 (2026-12-14) | addyosmani/agent-skills v0.6.19 (2026-12-02) |
| License | MIT | MIT | MIT |
| Files | 239 | 234 (+12 MB assets) | 290 |
| Core idea | A full development methodology as auto-triggered skills, plus subagent-driven execution | "Lazy senior dev": one always-on minimalism ruleset, plus review/audit/PR loop | A broad lifecycle skill catalogue with personas and commands, portable across hosts |
| Skills | 15 | 7 | 26 |
| Commands | 0 (conversational) | 0 dedicated (skills double as commands) | 10 (×3 host formats) |
| Agents | 0 files (prompt templates) | 0 (general-purpose subagent per round) | 5 personas (no tool limits) |
| Hooks registered | 1 (SessionStart) | 3 (SessionStart, SubagentStart, UserPromptSubmit) + a mod | 0 (opt-in snippets only) |
| MCP / mods | none / none | none / UI mod ("band") | none (expects user MCP) / none |
| Hosts | 15+ | ~35 | ~8 |
| CI in repo | none | yes (Ubuntu + Windows) | yes (3 OS, 7 jobs) |
| Evals | external private lab | promptfoo + agentic harness | 3-tier: lint, lexical routing, behavioural + `claude plugin eval` |

## 2. Project analyses (summary; detail in reference-notes)

### 2.1 Superpowers
- **Architecture:** content plus a bootstrap. Skills are the single source of truth. A SessionStart
  hook injects the whole `using-superpowers` skill wrapped in `<EXTREMELY_IMPORTANT>` (SP
  `hooks/session-start`, `skills/using-superpowers/SKILL.md`). Host adapters map actions to tools
  (SP `docs/porting-to-a-new-harness.md`).
- **Methodology:** brainstorming (a design approval HARD-GATE) → writing-plans (Interfaces,
  Global Constraints, Review Focus) → worktrees → subagent-driven development or inline execution →
  TDD → systematic debugging → verification → review → finishing a branch (SP `skills/*`).
- **Strongest ideas:** file-based handoff and a ledger that survive compaction
  (`.superpowers/sdd/<plan>/progress.md`, task briefs, review packages; SP
  `skills/subagent-driven-development/scripts/*`). A reviewer who must "not trust the report", a
  fix loop capped at 5 rounds with model escalation, and "Rulings, not stalls" with 4 explicit stop
  conditions (SP `skills/subagent-driven-development/references/fix-loop.md`). Trigger-only
  descriptions and "Match the Form to the Failure" (SP `skills/writing-skills/SKILL.md`,
  `references/discovery.md`). Structural tests on skills (SP `tests/skill-size/`,
  `tests/skill-layout/`).
- **Weaknesses:** no enforcement hooks (every gate is prose); an aggressive, monopolising
  bootstrap ("1% chance… you ABSOLUTELY MUST"); long, repetitive skills; bash-heavy helpers that
  need Git Bash on Windows; no CI; telemetry by default in the visual companion; no
  security-review or release skill.

### 2.2 Ponytail
- **Architecture:** one canonical prompt (`skills/ponytail/SKILL.md`) loaded by thin adapters for
  about 35 hosts. Drift and version checks run in CI (PT `scripts/check-rule-copies.js`,
  `check-versions.js`). Hooks filter the skill body by level at injection time (PT
  `hooks/ponytail-instructions.js`).
- **Strongest ideas:** a review/audit output contract. "No case, no finding"; a four-part finding
  numbered across Must/Should/Nice; `Verdict:` and `Not checked:` lines; reading callers beyond the
  diff; stating the assumed load (PT `skills/ponytail-review/SKILL.md`, `ponytail-audit/SKILL.md`).
  The task-to-pr loop: a fresh independent reviewer each round, a decisions list so rejected
  findings don't return, a 10-round cap, never merging, gated by `disable-model-invocation` (PT
  `skills/ponytail-task-to-pr/SKILL.md`). Defensive, fail-open hook engineering with Windows stdin
  timers and compaction-aware state. SubagentStart parity, because SessionStart context doesn't
  reach subagents (PT `hooks/ponytail-subagent.js`). Benchmark-gated changes with isolated arms
  and self-tested judges (PT `benchmarks/agentic/README.md`). The "never cut" carve-outs and the
  "what I skipped / didn't check" footer (PT `skills/ponytail/SKILL.md`).
- **Weaknesses:** a huge adapter surface and about 300 KB of UI/mod code next to 30 KB of skills;
  advisory gates only; mode state per project rather than per session; no planning, spec or
  debugging workflow; shell-form hooks; no `engines`; the SessionStart text nudges the model to
  edit the user's `settings.json`.

### 2.3 Agent Skills
- **Architecture:** a portable core (`skills/`, `agents/`, `references/`) plus thin host adapters.
  Generated per-skill copies of shared references (AS `scripts/sync-shared-references.js`).
  Layers: "Skill = the how, Persona = the who, Command = the when" (AS `docs/agents.md`).
- **Strongest ideas:** a linted, uniform skill anatomy (Overview / When to Use / When NOT /
  Rationalizations / Red Flags / Verification; AS `scripts/lib/skill-lint.js`).
  Anti-rationalisation paired with *checkable* signals and pressure evals (AS
  `skills/doubt-driven-development/SKILL.md`, `evals/cases/test-driven-development.json`).
  Evidence semantics: a pass is bound to a baseline (ref + command + outcome), metric honesty
  ("not measured"), "zero findings is valid" (AS `skills/code-review-and-quality/SKILL.md`,
  `docs/getting-started.md`). Bounded autonomy in `/build auto`: one approval, a hedged reply is not
  approval, a clean baseline, one commit per task (AS `.claude/commands/build.md`). Orchestration
  depth ≤ 1, and personas never call personas (AS `references/orchestration-patterns.md`). The
  strongest eval methodology: lexical routing CI, fires/stays-quiet pairs, two-arm `claude plugin
  eval`, a rejection ledger, and the empirical finding that firing varies by CLI version (AS
  `evals/README.md`).
- **Weaknesses:** zero registered hooks (enforcement is all prose); personas with full tool access
  and no model or turn limits; no machine-readable workflow state; fat SKILL.md files despite the
  progressive-disclosure doctrine; triple-maintained command bodies; inconsistent severity
  vocabulary across files; invasive opt-in hooks (`simplify-ignore` rewrites source files on disk;
  `sdd-cache` re-injects cached web content).

## 3. Dimension-by-dimension comparison

| Dimension | Superpowers | Ponytail | Agent Skills | Takeaway for codeneym |
|---|---|---|---|---|
| **Architectural organisation** | Portable skills + bootstrap + per-host tool maps | One prompt + many loaders + UI mod | Portable core + thin adapters + generated shared refs | Claude Code-first plugin; portable skill core kept possible (F-11); no multi-host adapters yet |
| **Features & capabilities** | Full dev lifecycle to merge; no security/release | Minimalism ruleset, review, audit, debt ledger, PR loop, cost UI | Widest lifecycle incl. security, perf, a11y, observability, launch | Lifecycle core + review lenses; specialisms as checklists, not skills |
| **Skill systems** | 15 long skills; name+description only | 7 short skills; long keyword descriptions | 26 skills; linted anatomy; spec frontmatter only | ~13 lean model-invocable skills, uniform anatomy, Claude Code frontmatter where useful |
| **Agent/subagent systems** | Prompt templates on general-purpose agents, explicit model tiering | General-purpose reviewer per round | 5 personas, unrestricted tools | 6 least-privilege agent definitions with `tools` allowlists, model hints, `maxTurns` |
| **Commands** | None | Skills double as commands; hook parses sub-args | 10 thin wrappers, user-invoked only | Skills are commands; utilities use `disable-model-invocation` (costs no listing context, [V] skills) |
| **Hooks** | SessionStart only (polyglot shell) | 3 context hooks, fail-open, robust | None registered | Evidence + Stop gate + digest; separate guard plugin; exec-form Node |
| **Workflow orchestration** | Subagent-driven pipeline, ledger, fix loop | task-to-pr loop | Human-orchestrated; `/build auto`; `/ship` fan-out | Proportional tracks; optional per-task delegation; optional parallel review workflow |
| **Development methodologies** | TDD Iron Law, 4-phase debugging, design gate | Ladder of laziness, "never cut", one test | Spec-driven, incremental, TDD Prove-It, doubt-driven, constraint-driven | Test-first that adapts to the track; reproduce-first debugging; doubt pass for high-risk decisions |
| **Testing & verification** | `task-done` records only on exit 0; prose gates | Band mod tracks test staleness (advisory) | Evidence bound to baseline; mutation probe in review | Hook-recorded evidence bound to change generation; Stop gate |
| **Review & auditing** | One-pass spec+quality review; don't trust the report; capped fix loop | Concrete-case rule; 4-part findings; decisions list | Five-axis review; severity labels; zero findings valid | Combine: concrete case + one severity taxonomy + decisions list + capped rounds |
| **Security** | Careful finishing; no security skill; auto-runs installs | Hardened config writes; https-only webhook | Strong untrusted-content hygiene; invasive hooks | Guard plugin; untrusted-content rules in every relevant skill; no auto-installs without consent |
| **Extensibility** | Write your own skills | Levels, config, env | Contributor process, rejection ledger | Project config (tighten-only), team verification commands, documented authoring guide |
| **Maintainability** | Version bump across 12 manifests; no CI | Drift checks; Windows CI | Best repo hygiene; validators tested | Generated (not drift-checked) derivatives; contract checker; CI on 3 OSes |
| **Installation & distribution** | Official marketplace + own | Own marketplace, npm, ClawHub | Own marketplace; CI installs it | Own marketplace repo; tags `<plugin>--v<ver>`; directory submission later |
| **Documentation** | Excellent release notes with eval numbers | README with benchmarks; per-host install | Per-host guides; anatomy spec | User guide + architecture docs + per-skill reference; release notes with eval deltas |
| **Evaluation & QA** | External evals; static tests in repo | Agentic harness with self-tested judges; isolation lesson | 3-tier evals in CI; plugin eval; pressure cases | Adopt the methodology: structural CI + two-arm plugin evals + pressure cases + pinned versions |

## 4. Synthesis

### 4.1 Features shared by multiple projects
1. Skills as the primary carrier of behaviour (all three).
2. Description-driven discovery, plus a meta/router skill or a SessionStart injection (SP, PT;
   AS only for hosts without native routing).
3. Independent review by a fresh subagent (all three).
4. File-based artifacts that carry work across sessions (SP ledger and plans; AS SPEC.md and
   tasks/plan.md).
5. Anti-rationalisation devices: Red Flags and rationalisation tables (SP, AS); short absolutes
   (PT).
6. Side-effecting workflows gated as user-invoked only (PT task-to-pr; AS lifecycle commands).
7. Multi-host portability with thin adapters (all three).
8. Version lockstep across manifests (all three).

### 4.2 Unique strengths
- **Superpowers:** a compaction-proof execution engine (ledger, briefs, review packages);
  evidence-based skill-writing rules; model tiering for subagents.
- **Ponytail:** the review output contract and decisions list; production-grade defensive hook
  code; isolated-arm benchmarks with judge self-tests.
- **Agent Skills:** uniform linted anatomy; evidence semantics; bounded autonomy rules; the most
  complete eval methodology and lifecycle breadth.

### 4.3 Patterns worth adopting (as ideas, re-implemented)

| Pattern | From | codeneym form |
|---|---|---|
| File-based handoff + ledger | SP | `.codeneym/run/<work-id>/` (brief, review package, reports) + hook-written evidence ledger |
| Interfaces + global constraints in plans | SP | Plan template sections; the CLI `brief` command carries them into every task brief |
| Reviewer doesn't trust the report; capped fix loop | SP | Reviewer agent contract; max 3 fix rounds per task (configurable) |
| Concrete-case findings, numbered, "Not checked" | PT | Shared review report template + severity reference |
| Decisions list across review rounds | PT | `decisions.md` in the run workspace, passed to each re-review |
| SubagentStart parity | PT | Not needed for codeneym's own agents (their prompts carry the contract); documented for general-purpose delegation |
| Uniform skill anatomy, linted | AS | Skill template + `check-skills` lint |
| Rationalisations + checkable signals + pressure evals | AS | Required section + eval pressure cases |
| Evidence bound to baseline | AS | Ledger entries carry command, exit status, time and change generation |
| Bounded autonomy (single approval; hedge ≠ yes; clean baseline) | AS | `build` delegated mode and `release` rules |
| Orchestration depth ≤ 1 | AS | Agents have no Agent tool; only the main thread delegates |
| Trigger-only descriptions; "even when pasted inline" clause | SP, AS | Description style rule, verified by fires/stays-quiet evals |
| Two-arm evals, judge self-tests, isolation flags | PT, AS | `evals/` with `claude plugin eval` + isolation guidance |

### 4.4 Weaknesses and limitations to avoid
1. Prose-only gates (all three). → Deterministic hooks where facts are mechanical.
2. Monopolising bootstraps (SP, PT always-on injection into every subagent). → A small digest;
   no forceful language.
3. Bash/jq/curl dependencies (SP, AS hooks; PT statusline). → One Node code path.
4. Unrestricted personas (AS) or general-purpose agents told "change no code" (PT). → `tools`
   allowlists.
5. Fat or duplicated skill bodies (SP, AS; PT review vs audit). → Lean SKILL.md + shared
   references via `${CLAUDE_PLUGIN_ROOT}` ([V] skills: substituted in plugin skill content).
6. Invasive hooks that rewrite user files or re-inject web content (AS). → Never modify user
   files from hooks; never feed cached external content back.
7. Telemetry by default (SP companion). → None; local logs opt-in.
8. Auto-running installs or editing user settings unasked (SP worktree installs; PT statusline
   nudge). → Consent required (P12).
9. No machine-readable state (AS). → JSON state for hooks; markdown as the human view.

### 4.5 Gaps across all three projects
1. **No enforced verification gate.** None checks that tests ran after the last change before
   "done".
2. **No destructive-action guard** in any of the three (no PreToolUse safety hooks).
3. **No proportionality mechanism** beyond prose fast paths (SP v7.1 "quicker small fixes").
4. **No graceful-degradation story** for managed policy (`allowManagedHooksOnly`,
   `strictPluginOnlyCustomization`); PT notes the guard skips classic hooks but doesn't design for
   it.
5. **No health diagnostics** (is the runtime present, are hooks running, is policy blocking?).
6. **No team configuration** with a safe merge (tighten-only) model.
7. **No use of Claude Code-native frontmatter** (`when_to_use`, `paths`, `allowed-tools`, agent
   `tools`/`maxTurns`) because of the portability constraint.
8. **Release preparation** is thin (AS shipping checklist only; SP stops at merge).

### 4.6 Opportunities for a more cohesive ecosystem
- One lifecycle vocabulary (tracks, phases, severity, evidence states) used by skills, agents,
  hooks and templates.
- Skills judge; hooks check; agents isolate; files remember. Each mechanism does what it is best
  at.
- An honest capability classification: what the plugin implements vs what it uses from Claude
  Code.
- Quality of the plugin is measured with the same evidence discipline it asks of users.

## 5. Evidence that the "enforcement gap" is real

| Gate | Superpowers | Ponytail | Agent Skills |
|---|---|---|---|
| Tests before claiming done | Prose (`verification-before-completion`); `task-done` script records on exit 0 only | Prose ("Lazy code without its check is unfinished"); band shows stale tests (no block) | Prose (Verification checklists) |
| Hooks used for gating | None (SessionStart only) | None (context injection only) | None registered |
| Destructive command protection | Prose in finishing/worktrees skills | None | None |

Source: hook inventories in reference-notes §3 for each project.

## 6. Claude Code compatibility observations relevant to codeneym

- All three use shell-form hooks or none, and none declares `engines`. codeneym uses exec form
  (F-19) and an `engines` floor (F-04).
- Agent Skills relies on bare persona names for `subagent_type`. Claude Code exposes plugin agents
  under a scoped identifier (`<plugin>:<name>`, [V] sub-agents). codeneym always uses scoped
  names.
- Built-in name collisions: plugin skills are always namespaced, so they can't collide with
  built-ins ([V] skills, "Resolve skills that share a name"). But custom skills named `ship`,
  `ship-local` or `steward` aren't loaded where the bundled `/ship` exists ([V] same table).
  codeneym uses `release`.
- After compaction, invoked skills are re-attached keeping the first 5,000 tokens each, within a
  combined budget of 25,000 tokens ([V-today] skills). Superpowers' "20,000 characters" test is
  close to this. codeneym's per-skill limit is 5,000 tokens, with the critical rules first.
- Skill firing varies with the Claude Code version (AS `evals/README.md`). codeneym pins the CLI
  version in evals and treats auto-firing as probabilistic, so explicit commands exist for every
  critical flow.

## 7. What codeneym adopts, adapts or rejects

| Idea | Decision | Reason |
|---|---|---|
| Always-on full-skill bootstrap | **Reject** | Context cost; monopolises routing; conflicts with other plugins |
| Short session digest (status + pointers) | **Adopt (own design)** | AS open question §8.7 suggests the middle path; P7 |
| Subagent-driven per-task execution | **Adapt** (optional in full track) | Valuable for large plans; costly for small ones |
| Prompt-template personas on general-purpose agents | **Reject** → real agent files with tool allowlists | Least privilege (P6) |
| Concrete-case review contract | **Adopt (own wording)** | Highest-value review rule |
| Decisions list across rounds | **Adopt** | Prevents finding churn |
| Linted uniform anatomy | **Adopt** | Maintainability, gradeability |
| Portable-only frontmatter | **Adapt** | Portable core fields always; Claude Code fields where they add safety or precision |
| Multi-host adapters | **Defer** | Non-goal for early releases |
| Mod-based UI (band) | **Defer** | Policy can block mods; external API (F-28) |
| Opt-in invasive hooks (file rewriting, web cache) | **Reject** | Data-loss and injection risk |
| Two-arm evals, pressure cases, rejection ledger | **Adopt** | P10 |

## 8. Originality statement

codeneym's skills, agents, hooks, templates and wording are written from scratch for Claude
Code. No skill text, prompt, script or test is copied from the reference projects. Where an idea
is adopted (for example, concrete-case findings), it is re-expressed in codeneym's own vocabulary
and structure, and credited in the project's `NOTICE`/acknowledgements. All three projects are
MIT-licensed; attribution is still given as good practice.
