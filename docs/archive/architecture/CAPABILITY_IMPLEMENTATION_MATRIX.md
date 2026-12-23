# codeneym: Capability Implementation Matrix

> **Archived record, kept as written.** The CAP numbers are still used. Orchestration added CAP-52 and up. Current: [coverage per capability](../../../evals/REFERENCE.md#coverage).

> Stage 2 deliverable 13 of 19 · 2026-12-15 · Status: for review
>
> **Classes:** NP = native Claude Code plugin capability (implemented by codeneym) · HC = Claude
> Code host capability *used* by the plugin (not implemented by it) · MCP = MCP-based integration ·
> EXT = external service/backend · SCR = custom script/local automation · DEV = development-time
> tooling · UNS = unsupported, unavailable or insufficiently documented.
>
> **Evidence** links to Stage 1 findings (F-nn in [STAGE_1_FOUNDATION_ASSESSMENT.md](STAGE_1_FOUNDATION_ASSESSMENT.md))
> or to the Stage 1 feature matrix (`research/CLAUDE_CODE_FEATURE_COVERAGE_MATRIX.md`).

## 1. Matrix

| ID | Capability | Mechanism | Class | Component(s) | Evidence | Degrades to (if unavailable) |
|---|---|---|---|---|---|---|
| CAP-01 | Install from a marketplace | `marketplace.json` + plugin dirs | NP | MKT, PLG-* | F-05 | — |
| CAP-02 | Versioned updates, minimum Claude Code version | manifest `version`, `engines`, git tags | NP | PLG-* | F-04 | — |
| CAP-03 | User preferences (enforcement level, guard modes) | `userConfig` | NP | UCF | F-01; manifest-reference | Defaults |
| CAP-04 | Team configuration (verify commands, floors, paths) | committed `.codeneym/config.json` read by hooks/CLI | SCR | PCF, CLI, HK-1 | F-30 (no plugin settings) | Defaults |
| CAP-05 | Session orientation digest | SessionStart `additionalContext` | NP | HK-1 | F-34 | Skills work without it |
| CAP-06 | Track selection (quick/standard/full) | Skill guidance + `references/tracks.md` + config minimums | NP | SK-*, REF | F-08 | — |
| CAP-07 | Codebase orientation | `orient` skill + **host Explore agent** | NP + HC | SK-orient, H-Explore | sub-agents (built-ins) | Main-thread search |
| CAP-08 | Requirements and acceptance criteria | `define` skill + spec template | NP | SK-define, TPL | F-08 | — |
| CAP-09 | Spec/plan gap critique | `plan-critic` agent | NP | AG-plan-critic | F-14, F-15 | Main-thread self-review (labelled) |
| CAP-10 | Technical research with sources | `research` skill + researcher agent + **host WebFetch/WebSearch** | NP + HC | SK-research, AG-researcher | tools-reference | "Unable to research" |
| CAP-11 | Planning with interfaces and verification steps | `plan` skill + template | NP | SK-plan, TPL | F-08 | — |
| CAP-12 | Per-task brief extraction | CLI `brief` | SCR | CLI | F-03 (paths via substitution) | Claude extracts manually |
| CAP-13 | Incremental implementation | `build` skill | NP | SK-build | — | — |
| CAP-14 | Delegated fresh-context task execution | implementer agent | NP | AG-implementer | F-14, F-15 | Inline build |
| CAP-15 | Test-first discipline | `test-first` skill | NP | SK-test-first | — | — |
| CAP-16 | Systematic debugging | `debug` skill | NP | SK-debug | — | — |
| CAP-17 | Evidence capture of verification runs | PostToolUse / PostToolUseFailure hooks | NP + SCR | HK-3/4, LED | F-22 | Self-reported evidence |
| CAP-18 | Change tracking (edit generations) | PostToolUse hook on edit tools | NP + SCR | HK-2, LED | F-22, hooks | Stop gate disabled |
| CAP-19 | Verification gate before stopping | Stop hook (`systemMessage` / `decision: block`) | NP | HK-5 | F-21 | `verify` skill guidance only |
| CAP-20 | Evidence table and waivers | `verify` skill + CLI `ledger` | NP + SCR | SK-verify, CLI | F-03 | Self-reported table |
| CAP-21 | Long test runs out of main context | verifier agent | NP | AG-verifier | F-15 | Main-thread runs |
| CAP-22 | Review packages from git | CLI `review-package` | SCR | CLI | — | Claude runs `git diff` |
| CAP-23 | Independent review with concrete-case findings | `review` skill + reviewer agent | NP | SK-review, AG-reviewer | F-14 | Main-thread review (labelled "not independent") |
| CAP-24 | Decisions memory across review rounds | CLI `decisions` + `decisions.md` | SCR | CLI, RWS | — | In-chat list |
| CAP-25 | Parallel review lenses | Plugin workflow | NP | WF-1 | F-16 | Sequential lenses |
| CAP-26 | Responding to review feedback | `respond` skill | NP | SK-respond | — | — |
| CAP-27 | PR data (comments, diffs) | **host `gh` CLI or user's GitHub MCP** | EXT / MCP (user-provided) | X-GH | mcp; F-25 | Local diffs, pasted comments |
| CAP-28 | Security audit | `audit` skill + security-auditor agent | NP | SK-audit, AG-security-auditor | — | Main-thread audit |
| CAP-29 | Complementary built-in reviews | **bundled `/code-review`, `/security-review`** | HC | — | commands list | n/a |
| CAP-30 | Documentation and ADR upkeep | `document` skill + templates | NP | SK-document, TPL | — | — |
| CAP-31 | Release preparation, user-gated | `release` skill (`disable-model-invocation`) | NP | SK-release | skills (invocation control) | — |
| CAP-32 | Deployment to environments | User's CI/CD pipeline | EXT | — | Non-goal | Release notes + rollback note only |
| CAP-33 | Destructive command guard | PreToolUse hook (ask/deny) | NP + SCR | GD-1 | F-18, F-23 | Host permissions only |
| CAP-34 | Secret-leak guard on writes | PreToolUse hook (deny/ask) | NP + SCR | GD-2 | F-18 | Host permissions only |
| CAP-35 | Permission decisions, modes, auto-mode classification | **Host** | HC | H-PERM | permissions | n/a |
| CAP-36 | OS sandbox for shell commands | **Host** sandbox | HC | — | F-24 | n/a |
| CAP-37 | Work state and resume | `.codeneym/run` + `status` + digest | SCR + NP | RWS, SK-status, HK-1 | F-26 | Plan files only |
| CAP-38 | Compaction survival of instructions | **Host** re-attaches skills (first 5k tokens) + files | HC + SCR | — | skills (compaction) | Re-invoke skill |
| CAP-39 | Health diagnostics | `doctor` skill + CLI `doctor` | NP + SCR | SK-doctor, CLI | G-07 | Manual checks |
| CAP-40 | Project setup with approval | `setup` skill + CLI `config validate` | NP + SCR | SK-setup, CLI | F-30 | Manual config |
| CAP-41 | Isolated worktrees for risky work | **Host** worktrees | HC | — | worktrees | Branches |
| CAP-42 | Plan mode (read-only planning) | **Host** plan mode | HC | — | permission-modes | `plan` skill is read-only by procedure |
| CAP-43 | Browser-based UI verification | **Host** Claude in Chrome / user browser MCP | HC / MCP | — | chrome | Manual verification note |
| CAP-44 | Ship permission presets / env / sandbox settings in plugin | — | **UNS** | — | F-30 | `setup` writes project config only; no settings edits |
| CAP-45 | Plugin-provided status line / keybindings | — | **UNS** | — | F-30 | `status` command |
| CAP-46 | In-UI panes (live evidence panel) | Mods | NP (future) / **UNS for core** (blockable, external API) | — | F-28 | `status` command |
| CAP-47 | Structural validation of the plugin | `claude plugin validate` + checkers | DEV | BLD | F-32 | — |
| CAP-48 | Behavioural evaluation | `claude plugin eval` + headless scenarios | DEV | EVL | F-32 | — |
| CAP-49 | Cross-platform builds and tests | esbuild + CI matrix | DEV | BLD, CI | F-19 | — |
| CAP-50 | Release automation | Changesets + release script + GitHub Releases | DEV | CI | F-04 | Manual release |
| CAP-51 | Telemetry to a backend | — | Not offered (non-goal) | — | F-36 | Local opt-in logs |
| CAP-52 | Task routing (level, playbook) — Stage 3.1 | `orchestrate` skill + generated capability index (`cli capabilities`) | NP + SCR | SK-orchestrate, CLI | orchestration design | Single skills chosen by Claude's own matching |
| CAP-53 | Playbooks — Stage 3.1 | `playbooks/*.md` read on demand | NP (content) | PB-* | orchestration design | Skills used one at a time |
| CAP-54 | Task contracts and status — Stage 3.1 | `cli task` + templates + `task.schema.json` | SCR | CLI | orchestration design | Stage 3 briefs (`cli brief`) |
| CAP-55 | Parallel work with conflict prevention — Stage 3.1 | `parallel.md` + CLI ownership check + host worktree isolation | NP + SCR + HC | CLI, host worktrees | worktree base: host setting `worktree.baseRef` | Serial dispatch |
| CAP-56 | Arena — Stage 3.1 | `arena` command skill | NP | SK-arena | orchestration design | Prototype playbook |
| CAP-57 | Interrogation — Stage 3.1 | `interrogate` command skill + `codeneym:interrogator` | NP | SK-interrogate, AG-interrogator | orchestration design | Reviewer agent |
| CAP-58 | Evidence-bound VERIFIED + patch-id verdicts — Stage 3.1 | CLI `task set-status`, `verdict` | SCR | CLI, ledger | `git patch-id --stable` | Ledger evidence only |
| CAP-59 | Controlled autonomy — Stage 3.1 | `autopilot` + run autonomy contract + host `/loop` | NP + SCR + HC | SK-autopilot, CLI | `/loop` runs model-invocable skills only | Manual `orchestrate continue` |
| CAP-60 | Session pickup / safe pause — Stage 3.1 | `pickup` + run/journal + digest active-run line | NP + SCR | SK-pickup, CLI, HK-1 | orchestration design | `status` + manual resume |
| CAP-61 | Orchestration journal (audit) — Stage 3.1 | CLI `journal` (append-only, redacted) | SCR | CLI | orchestration design | — |
| CAP-62 | Shared principles library — Stage 3.1 | `principles/*.md` | NP (content) | PR-* | orchestration design | — |
| CAP-63 | Bar-not-lowered check — Stage 3.1 | CLI `check-bar` | SCR | CLI | orchestration design | Review |

## 2. Counts by class

Each capability is counted once, under its primary class (51 in total):

| Primary class | Count | Capabilities |
|---|---|---|
| NP (alone or combined with SCR/HC) | 30 | CAP-01–03, 05–11, 13–21, 23, 25, 26, 28, 30, 31, 33, 34, 37, 39, 40 |
| HC (host capability used) | 7 | CAP-29, 35, 36, 38, 41, 42, 43 |
| SCR only | 4 | CAP-04, 12, 22, 24 |
| MCP / EXT (user-provided) | 2 | CAP-27, 32 |
| DEV | 4 | CAP-47–50 |
| UNS / not offered | 4 | CAP-44, 45, 46, 51 |

## 3. Host capabilities the plugin must not claim

The following are **used**, not implemented, and documentation must describe them as Claude Code
features: permission engine and modes, auto-mode classifier, sandbox, built-in tools, Explore
agent, plan mode, worktrees, compaction and skill re-attachment, bundled review commands,
WebFetch/WebSearch, Claude in Chrome, plugin installation and updates.

## 4. Validation against the Stage 1 feature matrix

| Stage 1 feasibility class (research matrix) | Used here as |
|---|---|
| "Plugin component" rows: skills, agents, hooks, workflows, userConfig, marketplace | NP rows |
| "Native-only" rows: permissions, sandbox, compaction, worktrees, plan mode, bundled commands | HC rows (CAP-29, 35, 36, 38, 41, 42) |
| "MCP" rows | Not shipped. User-provided integrations only (CAP-27, 43) |
| "External service" rows (CI/CD, Git hosting) | EXT (CAP-27, 32) |
| "Unsupported/undocumented" / "Needs investigation" rows: plugin settings, status line, keybindings, mod API details | UNS (CAP-44–46) |

No capability in this matrix depends on a feature that Stage 1 classified as undocumented.
