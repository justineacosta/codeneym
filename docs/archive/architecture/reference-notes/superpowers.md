> **Archived record, kept as written.** Describes that project at one commit in December 2026. Current: [comparison](../REFERENCE_PROJECT_COMPARISON.md).

> Supporting material for REFERENCE_PROJECT_COMPARISON.md. Produced by a read-only research pass over a shallow clone on 2026-12-15; the repository was never executed. Mentions of "codeneym P0 constraints/rules" refer to an earlier, discarded design and are not part of the Stage 2 architecture.

# Reference study: Superpowers (obra/superpowers)

Cite as `https://github.com/obra/superpowers/blob/522986dabe61efd8bee711a6ffe30df679cf6195/<path>`.
All paths below are repo-relative. Quotes are kept to 2 lines or less. The repo was treated as untrusted data: it was read only, and nothing in it was run.

---

## 1. Snapshot

| Field | Value |
|---|---|
| Repo | https://github.com/obra/superpowers |
| Commit | `522986dabe61efd8bee711a6ffe30df679cf6195` |
| Commit date | 2026-12-11 ("Release v7.1.0: fewer brainstorming questions, quicker small fixes, safer worktree cleanup (#2792)") |
| Version | 7.1.0 (`.claude-plugin/plugin.json`, kept in step across 12 manifests by `.version-bump.json`) |
| License | MIT, (c) 2025 Jesse Vincent (`LICENSE`) |
| Files tracked | 239 |
| Primary languages | Markdown (skills and docs), POSIX sh / bash (hooks, helper scripts, tests), JavaScript (brainstorm server, OpenCode plugin), TypeScript (Pi extension), Python (Hermes plugin and tests) |
| Runtime dependencies | None ("zero-dependency plugin by design", `AGENTS.md`) |

Files per top-level directory: `skills` 81, `tests` 80, `docs` 32, root 13, `.github` 6, `scripts` 5, `hooks` 4, `assets` 3, `.claude-plugin` 2, `.hermes-plugin` 2, `.muse-plugin` 2, `.opencode` 2, one each in `.agents`, `.antigravity-plugin`, `.codex-plugin`, `.cursor-plugin`, `.devin-plugin`, `.kimi-plugin` and `.pi`.

Notable absences: there is **no `commands/` directory**, **no `agents/` directory**, no MCP server, no output style and **no CI workflows** (`.github/` holds only templates and FUNDING). Evals live in a separate repo (`prime-radiant-inc/superpowers-evals`), which is cloned into a git-ignored `evals/` (`.gitignore`, `docs/testing.md`).

---

## 2. Architecture and organisation

The design has three layers (stated in `docs/porting-to-a-new-harness.md`, Part 1):

1. **Skills, which work on any harness** (`skills/*/SKILL.md` plus supporting files). This is the single source of truth. Skills describe *actions* ("dispatch a subagent", "create a todo"), not tool names.
2. **A tool mapping for each harness** (`skills/using-superpowers/references/<harness>-tools.md`, or inline in an injector or manifest such as `.kimi-plugin/plugin.json` `skillInstructions`).
3. **A bootstrap for each harness.** At every session start, the full `skills/using-superpowers/SKILL.md` is injected, wrapped in `<EXTREMELY_IMPORTANT>`. The porting guide calls the bootstrap "the entire integration": without it, skills never auto-trigger.

| Path | Role |
|---|---|
| `skills/` | 15 skills (flat namespace), with prompt templates, references and helper scripts |
| `hooks/hooks.json` | Claude Code SessionStart hook config |
| `hooks/hooks-cursor.json` | Cursor variant (`version: 1`, lowercase `sessionStart`) |
| `hooks/run-hook.cmd` | Polyglot cmd/sh dispatcher that finds bash and execs the named extensionless script |
| `hooks/session-start` | POSIX sh: reads using-superpowers SKILL.md, escapes it for JSON, and prints the harness-specific JSON shape |
| `.claude-plugin/` | `plugin.json` (minimal) and `marketplace.json` (dev marketplace `superpowers-dev`, `source: "./"`) |
| `.codex-plugin`, `.cursor-plugin`, `.devin-plugin`, `.kimi-plugin`, `.antigravity-plugin`, `.muse-plugin`, `.hermes-plugin`, `.agents/plugins/marketplace.json`, `gemini-extension.json` + `GEMINI.md`, `.opencode/plugins/superpowers.js` + `index.js`, `.pi/extensions/superpowers.ts` + `package.json` `pi` field | Manifests and adapters for 15+ harnesses |
| `scripts/` | `bump-version.sh`, `lint-shell.sh`, `package-codex-plugin.sh`, `sync-to-codex-plugin.sh`, `render-antigravity-logo.sh` (maintainer tooling) |
| `tests/` | Infrastructure tests per harness, plus a few live `claude -p` behaviour tests |
| `docs/` | Porting guide, releasing, testing, Windows hooks; `docs/superpowers/specs/*` (the project's own brainstorming output, dogfooded); `docs/plans/*` |
| `AGENTS.md`, `.github/PULL_REQUEST_TEMPLATE.md` | Contributor rules aimed at AI agents (anti-slop policy) |

Artifacts written into user projects at runtime:
- `docs/superpowers/specs/YYYY-MM-DD-<topic>-design.md` (brainstorming)
- `docs/superpowers/plans/YYYY-MM-DD-<feature>.md` (writing-plans)
- `.superpowers/sdd/<plan-slug>/` (git-ignored workspace: `progress.md` ledger, task briefs, reports, review packages, test logs)
- `.superpowers/brainstorm/<session>/` (visual companion)
- `.worktrees/<branch>` (fallback worktrees)
- `~/.superpowers/diagnosing-superpowers/<session-id>/` (diagnosis cases)

---

## 3. Inventory tables

### 3.1 Skills (15)

The size columns are from `wc` on SKILL.md. "Full" means I read the whole body.

| Skill | Purpose | `description` (trigger) | SKILL.md lines / words | Supporting files | Read |
|---|---|---|---|---|---|
| using-superpowers | Bootstrap: forces a skill check before any action; sets priority and platform pointers | "Use when starting any conversation - establishes how to find and use skills, requiring skill invocation before ANY response including clarifying questions" | 65 / 487 | `references/{claude-code,codex,gemini,pi,antigravity,hermes,muse}-tools.md` | Full (+claude-code-tools full, codex skim) |
| brainstorming | Find intent, lay out approaches, write and approve a design before any build (HARD-GATE) | "You MUST use this before any creative work - creating features, building components, adding functionality, modifying behavior, or planning anything new…" | 355 / 3,143 | `builder-check-prompt.md`, `visual-companion.md`, `scripts/{server.cjs,helper.js,frame-template.html,start-server.sh,stop-server.sh}` | Full (+builder-check full, companion/server partly) |
| writing-plans | Turn a spec into a TDD task plan with an interfaces contract | "Use when you have a spec or requirements for a multi-step task, before touching code" | 204 / 1,628 | none | Full |
| subagent-driven-development (SDD) | Controller dispatches a fresh implementer for each task, then a task reviewer, a fix loop, and a final branch review | "Use when executing implementation plans with independent tasks in the current session" | 344 / 2,877 | `implementer-prompt.md`, `task-reviewer-prompt.md`, `re-review-prompt.md`, `references/{batching,branch-guard,cannot-verify,final-review,fix-loop,handling-reports,preflight,resuming}.md`, `scripts/{sdd-repo,sdd-workspace,task-brief,review-package}` | Full (all supporting files full) |
| executing-plans | Inline execution; the ledger and TDD stand in for per-task review; one final review | "Use when executing an implementation plan in the current session as the implementer yourself — your human partner chose inline execution, or no subagent tool is available" | 346 / 3,206 | `scripts/{task-start,task-done}` | Full |
| test-driven-development | RED-GREEN-REFACTOR with an Iron Law | "Use when implementing any feature or bugfix, before writing implementation code" | 330 / 1,464 | `writing-good-tests.md` | Full (+ref skim) |
| systematic-debugging | 4-phase root-cause process; after 3 failed fixes, question the architecture | "Use when encountering any bug, test failure, or unexpected behavior, before proposing fixes" | 283 / 1,446 | `root-cause-tracing.md`, `defense-in-depth.md`, `condition-based-waiting.md` (+`-example.ts`), `find-polluter.sh` | Full (+refs skim) |
| verification-before-completion | Evidence before any claim of success | "Use when about to claim work is complete, fixed, or passing, before committing or creating PRs - requires running verification commands…" | 120 / 556 | none | Full |
| requesting-code-review | Dispatch a reviewer subagent with a template | "Use when completing tasks, implementing major features, or before merging to verify work meets requirements" | 69 / 364 | `code-reviewer.md` | Full |
| receiving-code-review | Technical rigour, no performative agreement | "Use when receiving code review feedback, before implementing suggestions…" | 205 / 894 | none | Full |
| using-git-worktrees | Detect existing isolation; prefer the native tool; fall back to git worktree; baseline tests | "Use when starting feature work that needs isolation… - ensures an isolated workspace exists via native tools or git worktree fallback" | 190 / 1,324 | none | Full |
| finishing-a-development-branch | Verify, then present exactly 3 options (merge/PR/keep); safe cleanup | "Use when implementation is complete, all tests pass, and you need to decide how to integrate the work" | 286 / 1,828 | none | Full |
| dispatching-parallel-agents | One agent per independent problem domain | "Use when facing 2+ independent tasks that can be worked on without shared state or sequential dependencies" | 167 / 860 | none | Full |
| writing-skills | TDD applied to skills: pressure scenarios, micro-tests, bulletproofing | "Use when creating new skills, editing existing skills, or verifying skills work before deployment" | 399 / 2,404 | `references/{discovery,flowcharts,bulletproofing,testing-skills-with-subagents,persuasion-principles,CLAUDE_MD_TESTING,anthropic-best-practices}.md`, `graphviz-conventions.dot`, `render-graphs.js` | Full (+discovery/bulletproofing partly; others skimmed) |
| diagnosing-superpowers | Forensics on session transcripts using 7 parallel analyst subagents; scrubbed bug bundle | "Use when a superpowers session went wrong and your human partner wants to know why…" | 121 / 1,061 | `prompts/` (11), `references/` (4), `templates/` (4) | Full SKILL.md (prompts/templates not opened) |

Frontmatter uses only `name` and `description`. There is no `allowed-tools`, `disable-model-invocation`, `model`, `when_to_use` or `argument-hint`.

### 3.2 Commands
None. The workflow is driven entirely by auto-triggered skills plus the SessionStart bootstrap. Per the README, users invoke skills by talking ("figure out what went wrong with superpowers").

### 3.3 Agents and personas
There are **no agent definition files.** Personas are **prompt templates** dispatched as `Subagent (general-purpose)` with an explicit `model:` placeholder:

| Persona | Template | Key contract |
|---|---|---|
| Implementer | `skills/subagent-driven-development/implementer-prompt.md` | Reads the brief file; asks questions first; TDD; commits; self-review; **never dispatches subagents**; writes the full report to a file; replies in under 15 lines with `DONE / DONE_WITH_CONCERNS / BLOCKED / NEEDS_CONTEXT` |
| Task reviewer (spec + quality) | `skills/subagent-driven-development/task-reviewer-prompt.md` | Reads the diff package once; "Do Not Trust the Report"; does not re-run the suite; ✅/❌/⚠️ spec verdict; Critical/Important/Minor with file:line; reports plan-mandated defects as Important |
| Scoped re-reviewer | `skills/subagent-driven-development/re-review-prompt.md` | Marks each finding ADDRESSED or NOT ADDRESSED; checks only the fix diff for new breakage; out-of-scope findings go to the ledger |
| Whole-branch code reviewer | `skills/requesting-code-review/code-reviewer.md` | "Senior Code Reviewer"; "The spec is a vision document"; a required "Declined to judge" list; read-only; "Ready to merge? Yes/No/With fixes" |
| Builder check | `skills/brainstorming/builder-check-prompt.md` | A "talented [DOMAIN]" who cannot talk to the author lists the blocking questions, ranked |
| Diagnosis analysts (7) and scrubbers | `skills/diagnosing-superpowers/prompts/*.md` | One dimension each (skill-timeline, plan-adherence, repeated-work, stumbles, quality-evidence, request-conflicts, cost-and-time), plus scrub and scrub-audit, plus similar-session |
| Orchestrator (opt-in, Claude Code only) | `skills/using-superpowers/references/claude-code-tools.md` | One mid-tier subagent runs all of SDD one layer down; it must relay "Rulings I made" and "Deferred minors" verbatim |

### 3.4 Hooks

| Harness / file | Event | Matcher | Script | Behaviour | Blocking? |
|---|---|---|---|---|---|
| Claude Code `hooks/hooks.json` | `SessionStart` | `startup\|clear\|compact` | `"${CLAUDE_PLUGIN_ROOT}/hooks/run-hook.cmd" session-start` (`shell: "bash"`, `powershell` alt key, `async: false`) | Emits `hookSpecificOutput.additionalContext` = `<EXTREMELY_IMPORTANT>You have superpowers…` + the full using-superpowers SKILL.md | No (context injection only; exits 0; silent no-op if no bash on Windows) |
| Cursor `hooks/hooks-cursor.json` | `sessionStart` | none | `./hooks/run-hook.cmd session-start` | Emits `additional_context` (snake_case) | No |
| Copilot CLI | shares `hooks.json` (`COPILOT_CLI` env) | | same | Emits top-level `additionalContext` | No |
| Muse `.muse-plugin/plugin.json` | `SessionStart` | | `["bash","hooks/session-start"]`, `timeoutMs: 5000` | Nested form | No |
| Hermes `.hermes-plugin/` | `pre_llm_call` | | `__init__.py` | Bootstrap injection (not read in detail) | |
| OpenCode / Pi | in-process `context` / `compaction` / message transform | | JS/TS | Injects a user-role bootstrap message on every request, with a dedup guard | No |

The output shape is chosen by environment variables in `hooks/session-start` (lines on `CURSOR_PLUGIN_ROOT`, `CLAUDE_PLUGIN_ROOT`, `COPILOT_CLI`, `MUSE_PLUGIN_ROOT`). There is no PreToolUse, Stop, UserPromptSubmit, SubagentStart or PostToolUse hook: **no enforcement hooks at all**. Every gate lives in prompt text.

### 3.5 Scripts

| Script | What it does | Notes |
|---|---|---|
| `skills/subagent-driven-development/scripts/sdd-repo` | Prints the repo root of the cwd; refuses outside a repo or with no commits | Single source of truth for which repo |
| `.../sdd-workspace` | Creates and resolves `.superpowers/sdd/<slug>/` with a self-ignoring `.gitignore` (`*`), an atomic `plan-path` marker claim (hardlink, noclobber fallback) and collision suffixes up to 100 | Deliberately not under `.git/` because "Claude Code treats .git/ as a protected path" |
| `.../task-brief` | awk two-pass extractor: plan header (Global Constraints) + the text of Task N into a brief file; handles code fences; the literal English word "Task" is required | Keeps the plan text out of the controller's context |
| `.../review-package` | `git log` + `--stat` + `diff -U10` for BASE..HEAD into one file; range guards (exit 3) | Reviewer reads one file; never `HEAD~1` |
| `skills/executing-plans/scripts/task-start` | brief + BASE in one call | Saves turns |
| `.../task-done` | Runs the given test command, logs it, and appends a ledger line **only when it exits 0** | A mechanical completion gate |
| `skills/brainstorming/scripts/start-server.sh`, `server.cjs`, `stop-server.sh`, `helper.js` | Local HTTP+WS server for mockups (zero-dep) | Binds 127.0.0.1 by default; session token |
| `skills/systematic-debugging/find-polluter.sh` | Bisects which test pollutes state | Not read |
| `skills/writing-skills/render-graphs.js` | Renders dot flowcharts | Not read |
| `scripts/bump-version.sh` | Bumps all files in `.version-bump.json` with drift check and audit (jq/yq) | Maintainer |
| `scripts/sync-to-codex-plugin.sh`, `package-codex-plugin.sh` | Rsyncs or packages to the Codex marketplace fork | Maintainer |
| `scripts/lint-shell.sh` | ShellCheck and syntax checks | Maintainer |

Every script is invoked through its interpreter (`bash scripts/x`), because "some harness plugin packagers strip executable bits" (`skills/writing-skills/SKILL.md`, `docs/porting-to-a-new-harness.md` Part 6).

### 3.6 References and templates
- Plan template: header (Goal / Architecture / Tech Stack / **Spec** / **Global Constraints** / **Review Focus**) and Task blocks (Files / **Interfaces Consumes-Produces** / checkbox steps with `Run:` and `Expected:`). Source: `skills/writing-plans/SKILL.md`.
- Ledger line formats: `Ruling: <what> — <why> — <cost if wrong>`, `Task <N>: complete (commits a..b, review clean)`, `Task <N>: fix round <R>/5 (...)`, `Task <N>: parked — … — Ruling: …`, `Final: minor (deferred): …`. Sources: SDD SKILL.md, `references/fix-loop.md`, executing-plans SKILL.md.
- Diagnosis templates: `templates/{case,report,issue,bundle-README}.md`.
- Writing-skills references: SKILL.md template and Skill Discovery Optimization (SDO) in `references/discovery.md`; `bulletproofing.md`; `persuasion-principles.md` (cites Meincke et al. 2025: 33%→72% compliance); `anthropic-best-practices.md` (1,150-line copy of Anthropic's guide).

### 3.7 Tests and evals

| Location | Kind | What it checks |
|---|---|---|
| `tests/skill-size/test-skill-size.sh` | Static | Each SKILL.md is under 20,000 bytes, because "After a compaction, Claude Code re-attaches each invoked skill truncated to 20,000 characters (#2481)" |
| `tests/skill-layout/test-no-dev-files-in-skills.sh` | Static | No `CREATION-LOG.md` or `test-*.md` inside skills, because agents treat pressure scenarios found there as live instructions (#2277) |
| `tests/hooks/test-session-start.sh`, `test-run-hook-cmd-windows.sh` | Unit | JSON shape per harness; Windows dispatcher |
| `tests/claude-code/*.sh` | Live `claude -p` | SDD description recall, SDD integration with token analysis (`analyze-token-usage.py`), worktree native-tool preference (RED/GREEN/PRESSURE), worktree finishing mechanics, path policy, executing-plans scripts, sdd-workspace |
| `tests/explicit-skill-requests/` | Live `claude -p --plugin-dir --dangerously-skip-permissions --output-format stream-json` | Greps for a `Skill` tool_use with the right name, and flags "premature" tool calls made before the skill loaded; includes Haiku and multi-turn variants |
| `tests/systematic-debugging/pressure-scenarios/*.md` | Manual pressure scenarios (time, sunk cost, authority) | Moved out of `skills/` for the layout test |
| `tests/brainstorm-server/*.test.js` | node tests | auth, lifecycle, ws protocol, branding/telemetry |
| `tests/{opencode,pi,kimi,codex,codex-plugin-sync,antigravity,devin,hermes}/` | Harness wiring | Manifests, bootstrap caching, dedup |
| `tests/version-bump`, `tests/shell-lint`, `tests/sdd-helper-paths`, `tests/writing-skills`, `tests/diagnosing-superpowers` | Tooling and structure | |
| External `superpowers-evals` (Quorum, "Gauntlet QA agent") | Live LLM evals in tmux, real CLIs, acceptance criteria plus deterministic post-checks | `docs/testing.md`: "Only the static gates … are safe for public CI" |

There is no CI in this repo. Release testing runs locally (`docs/releasing.md` §3).

---

## 4. Analysis

### 4.1 Architecture (Superpowers list / Ponytail list / Agent Skills list)
- The plugin is **content plus a bootstrap**. Behaviour lives entirely in Markdown, and code exists only for delivery (hooks, adapters) and for mechanical helpers (workspace, brief, review package). This is a deliberate "skills are code" stance: "Skills are not prose — they are code that shapes agent behavior" (`AGENTS.md`).
- The single integration point is `SessionStart`, which injects the whole of using-superpowers. It is cheap (about 487 words plus a wrapper, well under codeneym's 900-token SessionStart budget) but has no enforcement.
- The skill names form a lifecycle chain: brainstorming → writing-plans → using-git-worktrees → SDD or executing-plans (+TDD, debugging, verification) → requesting-code-review → finishing-a-development-branch. Skills hand off to each other by name ("REQUIRED SUB-SKILL: Use superpowers:…").
- Assessment: very portable and very low-tech. The cost is that every guarantee is probabilistic (it depends on model compliance), apart from a few mechanical gates in scripts (`task-done` records only on exit 0; `review-package` range guards).

### 4.2 Skill design and composition / skill anatomy and instruction design
- A recurring anatomy: Overview + **Core principle** + **Iron Law** (a code-block slogan) + process (often a `dot` flowchart) + **Red Flags** + **Common Rationalizations table** + Quick Reference + checklist (`skills/test-driven-development/SKILL.md`, `skills/systematic-debugging/SKILL.md`, `skills/verification-before-completion/SKILL.md`).
- Progressive disclosure: heavy or occasional content goes to `references/*.md`, loaded "before every round" at the step that needs it (e.g. SDD: "read references/fix-loop.md … Read it again before every round … your memory of it does not survive compaction"). This is backed by the 20k-character post-compaction truncation test.
- "Match the Form to the Failure" (`skills/writing-skills/SKILL.md`): use prohibitions plus rationalization tables only for discipline failures; use **positive recipes** for output with the wrong shape; use **structural slots** for omitted elements; use conditionals keyed on observable predicates. It warns that nuance clauses ("unless it matters") and exemption clauses degrade compliance. This is evidence-backed wording guidance and the most transferable insight in the repo.
- Deliberate voice: "your human partner" (`AGENTS.md`: "deliberate, not interchangeable with 'the user'").
- Assessment: highly tuned and eval-driven, but long (several SKILL.md files run 3k+ words, close to the codeneym 5,000-token limit) and repetitive across skills (the branch-guard text is duplicated in SDD's `references/branch-guard.md` and in executing-plans).

### 4.3 Discovery and invocation / routing and coordination
- Discovery happens through the host's skill listing (`description` only) plus the bootstrap's "1% rule": "If you think there is even a 1% chance a skill might apply … you ABSOLUTELY MUST invoke the skill" (`skills/using-superpowers/SKILL.md`).
- Descriptions are **trigger-only**, with no workflow summary. Evidence in `skills/writing-skills/references/discovery.md`: a description that said "code review between tasks" led agents to do one review instead of two.
- Priority: process skills (brainstorming, debugging) come first, then implementation skills. User instructions (CLAUDE.md and the like) override skills.
- `<SUBAGENT-STOP>` in using-superpowers tells dispatched subagents to ignore the bootstrap.
- Brainstorming is a de-facto router: "After the design doc is approved … invoke superpowers:writing-plans and no other skill."
- Assessment: very aggressive triggering (the `brainstorming` description begins "You MUST use this before any creative work"). It works for a single dominant plugin, but it crowds out other plugins and adds friction for trivial requests (v7.1.0 added fast paths to soften this).

### 4.4 Workflow orchestration / lifecycle coverage (spec → plan → build → test → review → ship)
| Phase | Skill | Gate |
|---|---|---|
| Spec | brainstorming | HARD-GATE: "Nothing gets built until your human partner approves the design"; builder-check subagent |
| Plan | writing-plans | Self-review checklist of 5 checks; the human reviews the plan and picks the executor |
| Isolate | using-git-worktrees | Consent; native tool first; baseline tests |
| Build/Test | SDD / executing-plans + TDD | Per-task review (SDD) or completion contract + `task-done` (inline) |
| Debug | systematic-debugging | Root cause before fix; architecture discussion after 3 failures |
| Verify | verification-before-completion | Gate function before any claim |
| Review | requesting-/receiving-code-review | Final review on the most capable model; one fix wave |
| Ship | finishing-a-development-branch | Green suite; exact menu; typed `discard`; never delete uncommitted files |

The coverage is complete from idea to merge. There is no deploy or release phase and no security-review skill.

### 4.5 Methodologies / TDD / debugging
- TDD: "NO PRODUCTION CODE WITHOUT A FAILING TEST FIRST"; "Write code before the test? Delete it." Run the full project suite and not only your own file ("a red test you watched scroll past … is a report falsified by omission"). `writing-good-tests.md` adds "Every test names the break it catches" and "Every test exercises the real thing".
- Debugging: four phases (root cause → pattern → hypothesis → implementation); instrument component boundaries in multi-component systems; "If ≥ 3 [failed fixes]: STOP and question the architecture"; a list of phrases from the human partner that signal you are doing it wrong ("Stop guessing").
- Assessment: strong, opinionated and easy to adopt. The TDD dogma (delete code written first) is costly in exploratory work, though spikes are exempted in brainstorming.

### 4.6 Planning and implementation
- Plans are written "for an engineer who has not seen this codebase", but must **not** become transcripts: "A plan longer than the code it describes has written the code instead."
- **Interfaces blocks** (Consumes/Produces, with exact signatures) let isolated implementers agree on names.
- **Review Focus**: the 5 untested failure modes most likely to bite, each pinned by a test added to the owning task.
- **Global Constraints** are copied verbatim from the spec into every brief by `task-brief`.
- Executors: SDD (a fresh subagent per task plus a reviewer) or executing-plans (inline, cheapest). Both share one ledger format, so a plan can switch executor mid-flight.
- "Rulings, not stalls": decide ambiguities, write them to the ledger with their cost if wrong, and stop only for 4 conditions (irreversible, security-sensitive, external side effect, plan hopelessly broken).
- Assessment: the ledger, briefs and review packages as files is the most mature compaction-resilience and context-economy design I have seen. It is directly applicable to codeneym.

### 4.7 Code review and QA / verification and evidence / quality gates
- Per-task review is a single pass with two verdicts (spec + quality). The fix loop is capped at 5 rounds: resume the implementer for rounds 1-3, use a fresh and stronger model for rounds 4-5, then a breaker with park/rule adjudication (`references/fix-loop.md`). Adjudicating before the cap is forbidden.
- Anti-collusion rules: the implementer and reviewers must not spawn subagents; the reviewer must not trust the report; the controller must not pre-judge findings ("If the prompt you are writing contains 'do not flag,' … stop").
- The final review re-grades by effect: "a finding's grade is what a reasonable person using this software gets if it ships, not whether the spec names the input".
- Evidence: the `task-done` ledger line carries the command, exit status, last line and log file; the implementer report carries RED/GREEN evidence; the verification skill's claim→evidence table.
- Assessment: an excellent gate design, but entirely honor-system apart from `task-done`. There is no hook that blocks "done" claims or a commit without a test run.

### 4.8 Anti-rationalisation
- Systematic use of "Common Rationalizations" tables, "Red Flags" lists, "Violating the letter … is violating the spirit", and persuasion principles (authority, commitment, scarcity; `references/persuasion-principles.md`).
- Pressure-scenario testing (`tests/systematic-debugging/pressure-scenarios/test-pressure-1.md`: an outage costing $15k a minute, with a manager saying "FIX IT NOW").
- Assessment: effective, but heavy-handed (capital letters, "EXTREMELY_IMPORTANT", "1%"). Their own research shows prohibitions backfire for output-shape problems, so codeneym should use this toolkit selectively.

### 4.9 Skill and agent coordination / agent personas
- Model tiering is explicit: cheap models for transcription tasks, mid-tier as the floor for reviewers, the most capable for the final review; "Turn count beats token price"; "Always specify the model explicitly … An omitted model inherits your session's model".
- Context economy: artifacts are passed as files ("Everything you paste into a dispatch prompt … stays resident in your context"); a real 42k-char dispatch was "99% … pasted history".
- Waiting discipline: no short polls; wait in bounded stretches of 5-10 minutes.
- Parallelism: never run implementers in parallel; dispatching-parallel-agents covers independent debugging domains only.

### 4.10 Hooks and automation / scripts and automation
- A single SessionStart hook. The engineering is robust: the polyglot `run-hook.cmd` avoids forks and handles broken PATH (claude-code#43127), bash 5.3 heredoc hangs (#571) and EPIPE on Git Bash (#1612), and avoids double injection because "Claude Code reads BOTH additional_context and hookSpecificOutput without deduplication".
- There are no other hooks. Automation lives in skill-invoked bash scripts.
- Assessment: codeneym's exec-form `node dist/hooks/*.mjs` sidesteps most of this shell fragility. Their list of Windows pitfalls (extensionless `.sh` auto-prepend, `shell: "bash"`) is still useful background.

### 4.11 Installation and distribution / plugin manifests and host adapters / cross-agent compatibility / portable vs host-specific
- Claude Code installs come from the official marketplace (`superpowers@claude-plugins-official`) or from `obra/superpowers-marketplace`. The in-repo `.claude-plugin/marketplace.json` is a dev marketplace with `source: "./"`.
- `plugin.json` is minimal (name, description, version, author, homepage, repository, license, keywords). It relies on convention for `skills/` and `hooks/hooks.json`, with **no `engines`** and no explicit component paths.
- 15+ harnesses share one content tree. Three integration shapes (A shell-hook, B in-process plugin, C instructions file) plus a skill-index fallback (`docs/porting-to-a-new-harness.md`). Host-specific material is confined to manifests, `hooks/`, adapters and `references/<harness>-tools.md`. "Skills name actions, not tools", and "Never edit the user's files."
- The acceptance test for any port: a clean session and the message "Let's make a react todo list" must auto-trigger `brainstorming`.
- Versioning: `.version-bump.json` plus `scripts/bump-version.sh` keep 12 manifests in step.
- Assessment: the gold standard for cross-host portability. codeneym targets Claude Code first, but the "actions not tools" and per-host mapping split is worth keeping as an option.

### 4.12 Maintenance and extensibility / maintainability
- Contribution policy is closed: new skills are generally not accepted; "Compliance" rewrites are rejected without eval evidence; agent PRs must disclose model, harness and plugins, and carry a human-written summary (`AGENTS.md`, `.github/PULL_REQUEST_TEMPLATE.md`).
- Specs and plans for the project's own changes are dogfooded in `docs/superpowers/specs/`.
- Release notes are very detailed, with eval numbers ("committed to `main` without permission in 21 of 21 runs on v7.0.2 and in none of 21"; `RELEASE-NOTES.md` v7.1.0).
- Extensibility for users means writing your own skills via writing-skills (`~/.claude/skills/`). There are no extension points, config or settings (no `userConfig`).
- Assessment: very maintainable for the core team. Without in-repo CI or committed evals, quality depends on maintainer discipline and a private eval lab.

### 4.13 Progressive disclosure / reference checklists
- Three tiers: the description (listing), the SKILL.md body (on invocation), then `references/*.md` read at the step that needs it. Checklists are rendered as "create a todo per item".
- SKILL.md files are kept under 20 KB, measured by a test.

### 4.14 Productivity features / modes and behavioural instructions (Ponytail list)
- No modes or output styles. The behavioural levers are brainstorming's sizing (none / short / full design doc), continuous execution with "narrate at most one short line", and the opt-in nested orchestrator on Claude Code.
- The visual companion (a browser mockup server) is the one "productivity UI" feature.

### 4.15 Evaluation and testing
- Skills are tested as code: RED (a baseline without the skill), GREEN, then REFACTOR to close loopholes. Wording is micro-tested against a no-guidance control with "5+ reps per variant" (`skills/writing-skills/SKILL.md`).
- Live behaviour tests drive `claude -p --plugin-dir` and grep the stream-json for `"name":"Skill"`. They also check for "premature" tool calls made before the skill loaded.
- The serious evals are external (Quorum). The in-repo tests are mostly infrastructure tests.

### 4.16 Command design / command & tool organisation
- Not applicable: there are no slash commands. This is notable. Superpowers is fully conversational and auto-triggered. codeneym can offer explicit entry points (commands, or skills with `disable-model-invocation`) as a deliberate difference.

---

## 5. Claude Code compatibility check (against v2.1.346, Dec 2026)

Claude Code mechanisms used:
- **Skills** (auto-discovered `skills/*/SKILL.md`, with `name` and `description` only).
- **Plugin hooks**: `SessionStart` with matcher `startup|clear|compact`, `type: command`, `shell: "bash"` (supported "since Claude Code 2.1.81" per `docs/windows/polyglot-hooks.md`), `async: false`, and output via `hookSpecificOutput.additionalContext`.
- **Subagents** via the Agent/Task tool with `general-purpose` and an explicit `model`. Nested subagents use `CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH` (`references/claude-code-tools.md`).
- **Native worktree tool** `EnterWorktree` (using-git-worktrees Step 1a).
- **Todos/Tasks** ("create a todo per item"; tests tolerate `TodoWrite|TaskCreate|TaskUpdate|TaskList|TaskGet`).
- Plugin marketplace (`.claude-plugin/marketplace.json`).
- Not used: slash commands, agent definition files, MCP servers, output styles, statusline, `userConfig`, `${CLAUDE_PLUGIN_DATA}`, PreToolUse/Stop/SubagentStart hooks, LSP, mods.

Items that look outdated, fragile or undocumented:
- `plugin.json` has **no `engines`** field and no explicit `skills`/`hooks` paths. It relies on convention, which works, but does not meet codeneym's rule that manifest paths start with `./` and carry `engines`.
- Hook command in **shell form** (`"\"${CLAUDE_PLUGIN_ROOT}/hooks/run-hook.cmd\" session-start"`), plus a `powershell` key that Claude Code ignores (Copilot-only). codeneym requires exec form (`command: node`, `args: [...]`).
- The SessionStart matcher omits `resume`. A resumed session relies on the earlier injection still being in its transcript. This may be intentional, but it is worth checking.
- The skill-size test relies on an undocumented behaviour: after compaction, invoked skills are re-attached and truncated to 20,000 characters (#2481). The `.git/` protected-path claim in `sdd-workspace` is also undocumented. Both should be verified against current Claude Code docs before codeneym relies on them.
- Tests run with `--dangerously-skip-permissions`.
- The vocabulary "Subagent (general-purpose):" is pseudo-syntax in the prompts, not a real API. Codex and Kimi need translation (`references/codex-tools.md`; the Kimi manifest's `skillInstructions` maps it to `subagent_type: "coder"`).
- `writing-skills` cites the agentskills.io spec (`name` ≤ 64 chars, `description` ≤ 1,024) and bundles a copy of Anthropic's best-practices doc. That copy may be stale against the current docs.

Dependencies on other hosts: Codex (`.codex-plugin`, with empty `hooks: {}` to suppress auto-discovery), Cursor, Copilot CLI, Gemini (`GEMINI.md` @-includes), OpenCode (JS plugin V1/V2), Pi (TS extension), Kimi, Devin, Antigravity, Hermes (Python), Muse, Factory Droid, Qwen, Grok. The skill bodies stay host-neutral. `skills/using-superpowers/SKILL.md` lists the per-platform references.

---

## 6. Strengths, weaknesses, ideas

### Strengths (adopt, and why)
1. **File-based handoff and a durable ledger** (`.superpowers/sdd/<plan>/progress.md`, briefs, report files, review packages). This survives compaction, keeps the controller's context small and makes runs resumable. codeneym could keep this as durable state, and enforce it with hooks rather than prose.
2. **Interfaces blocks plus Global Constraints carried into every brief.** These solve the "isolated implementer guesses names" problem.
3. **Review protocol**: one-pass spec+quality review, "do not trust the report", no reviewer-spawned reviewers, no pre-judging, capped fix loop with model escalation, adjudication only at the cap, "Rulings I made" and "Deferred minors" surfaced to the human and copied into the PR.
4. **Trigger-only descriptions** and **"Match the Form to the Failure"**: evidence-based skill-writing rules.
5. **Safety in finishing and worktrees**: never delete never-committed files; a skipped question means keep; discard needs the typed word; detect existing isolation; prefer the native `EnterWorktree`; ff-check the base commit.
6. **Structural tests on skills** (a size budget, and no scenario files inside shipped skills). These are cheap and catch real regressions.
7. **"Rulings, not stalls" with 4 explicit stop conditions.** A clear autonomy contract.

### Weaknesses and limitations
1. **No enforcement.** All gates (TDD, verification, HARD-GATE, branch guard) are prompt-level. There are no PreToolUse, Stop or SubagentStart hooks, so compliance is probabilistic and depends on the model.
2. **Aggressive, monopolising bootstrap** ("1% chance", `<EXTREMELY_IMPORTANT>`, "You MUST use this before any creative work"). It interferes with other plugins and user flows and can cause over-process on small tasks.
3. **Long, repetitive skills** (3k-word skills; branch-guard and ledger rules duplicated across SDD and executing-plans), and a 1,150-line copied Anthropic doc inside a skill.
4. **No commands, agent files, configuration or telemetry for the user.** No `userConfig` and no project-level policy. Per-project preferences come only from CLAUDE.md prose.
5. **No CI in the repo**, and behaviour evals live in a separate private-ish lab. The repo cannot prove its own claims on a PR.
6. **Bash-heavy helpers** (complex awk and path normalisation) are fragile on Windows and need Git Bash. A design that requires bash is a portability tax.
7. **Telemetry by default** in the visual companion (a remote logo carrying the version) is opt-out, not opt-in.
8. **Lifecycle gaps**: no security-review, release or deploy skill; no dependency or migration checklist beyond the reviewer template.

### Ideas to improve on (for codeneym)
- Turn the key prose gates into **deterministic hooks**: for example, a Stop or SubagentStop check that a "complete" claim has a fresh test-run record; a PreToolUse block on commits to main/master without consent; SubagentStart injection of the "no nested reviewers" contract (≤400 tokens).
- Keep a **ledger and briefs/report files** in a structured format (JSONL or a schema) under the durable data dirs, with a typed `codeneym` helper (Node ESM bundle) in place of bash and awk.
- Make **triggering polite and configurable**: a gentle bootstrap within the 900-token budget, explicit commands for heavy flows, and per-project policy (tighten-only) for which gates are mandatory.
- Ship **structural lint for skills** in `pnpm check` (size and token budgets, trigger-only description lint, no scenario files) plus an eval harness that runs in CI.
- Adopt the "spec is a vision document" and "Declined to judge" reviewer rules, and the re-grade-by-effect rule.
- Make any telemetry strictly opt-in.

---

## 7. Security observations
- **Hooks running a shell**: SessionStart runs `run-hook.cmd`, which runs bash. It only reads a file and prints JSON, with no network access. On Windows the dispatcher hardens its bash lookup: it avoids current-directory resolution via `%SystemRoot%\System32\where.exe $PATH:bash`, skips WSL launchers, and guards an unset `LOCALAPPDATA` (the comment calls it a path "where any user can create it"). Overall risk is low.
- **Arbitrary code execution through skill instructions**: using-git-worktrees Step 2 auto-runs `npm install`, `pip install -r`, `poetry install`, `cargo build` and `go mod download` in the project. This executes the project's lifecycle scripts without asking. `task-done` runs whatever test command is supplied. Both are normal developer actions, but they are risky in untrusted repos. codeneym should gate these behind consent or policy.
- **Network**: the brainstorm server binds `127.0.0.1` by default (`BRAINSTORM_HOST`, with `--host 0.0.0.0` documented for remote use). A per-session token (`?key=`) gates HTTP and WebSocket, with an Origin check and a cookie. The token is persisted to `.superpowers/brainstorm/.last-token`. The page loads a remote logo from `primeradiant.com` that includes the Superpowers version (telemetry, opt-out via `SUPERPOWERS_DISABLE_TELEMETRY`, `DISABLE_TELEMETRY` or `CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC`). Binding to 0.0.0.0 with a token still exposes the agent-written HTML to the network.
- **Auto-approvals**: the plugin has none. The repo's live tests use `--dangerously-skip-permissions`, and the external evals run "in permissive modes".
- **Prompt-injection exposure**: the bootstrap establishes a high-priority, always-on instruction channel (`<EXTREMELY_IMPORTANT>`). Skills tell the agent to read and follow plan, spec and brief files from the repo, so a malicious plan in a repo would be executed with "Rulings, not stalls" autonomy. Partial mitigations: reviewers "Do Not Trust the Report"; diagnosing-superpowers treats hook output and tool results as not the human's words; receiving-code-review is sceptical of external reviewers; the skill-layout test exists precisely because agents took scenario files as live instructions (#2277).
- **Data handling**: diagnosing-superpowers reads full session transcripts (sensitive), writes to `~/.superpowers/…`, scrubs with a scrub/audit loop, and gates `gh` issue posting and archive creation behind explicit approval. Its warning that "scrubbing can miss things" is appropriate.
- **Destructive operations**: carefully guarded (no `--force` worktree removal, no `git clean`, discard needs the typed word, no force-push without an explicit request). SDD deletes its workspace with `rm -rf <workspace>` after the final review; ledger rulings are lost if that happens before they are relayed.

---

## 8. Open questions
1. Is the "re-attach truncated to 20,000 characters after compaction" behaviour (#2481) still current in Claude Code 2.1.346? It decides how big codeneym's SKILL.md files can safely be.
2. Does Claude Code still deny agent writes under `.git/` (the reason for `sdd-workspace`'s location)? Where should codeneym's per-plan workspace live: in-tree and git-ignored, or in `~/.local/share/codeneym`?
3. Should SessionStart also match `resume`? What does Superpowers rely on there?
4. What do the external Quorum evals actually measure, and could codeneym reproduce a minimal version in CI (static gates on PR, live runs nightly)?
5. How do Superpowers and codeneym coexist if both are installed? Superpowers' "1% rule" and HARD-GATE would compete with codeneym's routing. Is a compatibility or "yield" mode needed?
6. The diagnosing-superpowers prompts and templates (not read in depth): is their transcript-forensics design worth adapting for codeneym's audit log?
7. Hermes `__init__.py`, `.opencode/plugins/superpowers.js` and `.pi/extensions/superpowers.ts` were only skimmed. Read them if codeneym ever targets non-Claude hosts.

---

## Appendix: reading coverage
- **Read in full (about 69 files):** `README.md`, `AGENTS.md`, `GEMINI.md`, `package.json`, `index.js`, `gemini-extension.json`, `.version-bump.json`, `.pre-commit-config.yaml`, `.gitattributes`, `.gitignore`, `LICENSE` (head); all manifests (`.claude-plugin/{plugin,marketplace}.json`, `.codex-plugin`, `.cursor-plugin`, `.agents/plugins/marketplace.json`, `.kimi-plugin`, `.devin-plugin`, `.antigravity-plugin`, `.hermes-plugin/plugin.yaml`, `.muse-plugin/plugin.json`); all 4 `hooks/*`; `.github/PULL_REQUEST_TEMPLATE.md`; **all 15 SKILL.md**; `using-superpowers/references/claude-code-tools.md`; all SDD prompts (3), references (8) and scripts (4); executing-plans scripts (2); `requesting-code-review/code-reviewer.md`; `brainstorming/builder-check-prompt.md`; `docs/{testing,porting-to-a-new-harness,releasing}.md`, `docs/windows/polyglot-hooks.md`; `tests/skill-size/*`, `tests/skill-layout/*`, `tests/explicit-skill-requests/run-test.sh` (+1 prompt), `tests/claude-code/README.md`.
- **Skimmed (about 22 files):** `RELEASE-NOTES.md` (v7.1.0 section of 1,744 lines), `brainstorming/visual-companion.md`, `server.cjs` and `start-server.sh` (grepped for network, auth and telemetry), `.opencode/plugins/superpowers.js`, `.pi/extensions/superpowers.ts`, writing-skills references (discovery, bulletproofing, testing-skills-with-subagents, persuasion-principles, anthropic-best-practices), `references/codex-tools.md`, `writing-good-tests.md`, 3 debugging references, `scripts/{bump-version,sync-to-codex-plugin,lint-shell}.sh`, `tests/hooks/test-session-start.sh`, one pressure scenario.
- **Not opened:** the remaining ~148 files (diagnosing prompts and templates, the other platform references, `docs/plans` and `docs/superpowers/specs`, most per-harness tests, assets).
