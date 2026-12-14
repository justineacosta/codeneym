# codeneym: Skills, Agents, Commands and Hooks Catalog

> Stage 2 design deliverable (added in the refinement), 2026-12-14. The authoritative list of
> every component the suite ships. Skill and command names are shown as typed:
> `/<plugin>:<skill>`, with the `codeneym-` prefix omitted for readability (e.g. `flow:build` =
> `/codeneym-flow:build`).
>
> **Invocation classes** (`skills` docs, invocation table):
> - **auto**: the description is in context; Claude may invoke it, and the user can too.
> - **user**: `disable-model-invocation: true`. The description is **not** in context, so there is
>   zero always-on cost. Used for anything with side effects or user-controlled timing.
> - **bg**: `user-invocable: false`. Background knowledge only Claude invokes.
>
> **Modes** (decided): `off` / `lite` / `standard` (default) / `strict`, set with `core:mode`.
> The "Mode effect" column says how a skill behaves per mode. The guard *security* profile is
> separate and is never relaxed by a mode.
>
> **Size rule:** every `SKILL.md` is ≤ 5,000 tokens, with its critical rules in the first
> 1,500 tokens, because compaction re-attaches only the first 5,000 tokens of a skill (`skills`).

## 1. Plugins at a glance

| Plugin | Role | Hard deps | Default install |
|---|---|---|---|
| codeneym-core | Router, modes, memory, context, setup, doctor | none | ✅ |
| codeneym-guard | Security policy, secrets, injection, audit | none | ✅ |
| codeneym-flow | Development lifecycle (brainstorm → plan → build → verify → finish) | core, agents | ✅ |
| codeneym-agents | Agent definitions, workflows, delegation | core | ✅ (pulled in by flow) |
| codeneym-dev | Lean discipline, code work, review, audit, debt | core | ✅ |
| codeneym-git | Git, PRs, task-to-PR, CI | core, dev, agents, flow | ✅ |
| codeneym-observe | Metrics, usage, board, status line | core | optional |
| codeneym-integrations | Connectors MCP, channels | guard | optional |
| codeneym-ui (mod) | Band, panes, tool.check, model routing | guard, observe | optional |
| codeneym-team (P3) | Team backend client | guard | optional |

## 2. Skills catalog

### 2.1 codeneym-core

| Skill | Class | Purpose | Mode effect | Phase |
|---|---|---|---|---|
| `core:mode` | user | Set or show the mode (`off` / `lite` / `standard` / `strict`) for user or project | n/a | P1 |
| `core:remember` | auto | Store a decision, convention, fact or todo in memory (secret-scanned) | `off`: still available | P1 |
| `core:recall` | auto | Search memory for prior decisions and conventions before acting | n/a | P1 |
| `core:handoff` | user | Write a handoff note (state, ledger pointer, next steps) for a new session | n/a | P1 |
| `core:context-budget` | user | Show context cost (uses `/context` and `/skill-doctor` guidance) and suggest trims | n/a | P1 |
| `core:setup` | user | Guided setup: recommended settings (diff + consent), marketplace, mode, status line | n/a | P1 |
| `core:doctor` | user | Diagnose runtime (Node, PATH), plugin errors, MCP health, policy, third-party mods, sandbox | n/a | P1 |

### 2.2 codeneym-flow (lifecycle; adapted from superpowers, MIT, rewritten)

| Skill | Class | Purpose | Mode effect | Phase |
|---|---|---|---|---|
| `flow:brainstorm` | auto | Draw out intent and why, compare 2–3 approaches, write a design doc, run a builder check | `lite`: short design; `strict`: full doc + builder check always | P1 |
| `flow:write-plan` | auto | Turn an approved design into bite-sized tasks with exact paths, verification steps and file ownership | `strict`: every task names its failing test first | P1 |
| `flow:worktree` | auto | Create or verify an isolated worktree + branch; confirm a clean test baseline | n/a | P1 |
| `flow:build` | auto | Execute a plan. Default: subagent-driven (fresh implementer per task → task-reviewer → capped fix loop → final-reviewer). `--inline` for one context. Keeps the **execution ledger** | `lite`: inline, review at end; `strict`: per-task review + TDD enforcement | P1 |
| `flow:tdd` | auto | Red → green → refactor discipline | Required in `strict`; risky logic only in `standard`; on request in `lite` | P1 |
| `flow:debug` | auto | Systematic debugging: reproduce → isolate → root cause → fix + regression test | n/a | P1 |
| `flow:verify` | auto | Evidence before claiming done: run the checks, read the output, state results | `strict`: Stop-gate hook enforces it | P1 |
| `flow:request-review` | auto | Package a branch or milestone for review by the final-reviewer; severity gating | n/a | P1 |
| `flow:receive-review` | auto | Evaluate feedback with evidence: fix, push back with a concrete case, or ask | n/a | P1 |
| `flow:finish` | auto | Verify, then offer merge / PR / keep / discard; clean up the worktree | n/a | P1 |
| `flow:parallel` | bg | Rules for dispatching independent subagents in parallel (ownership, no shared state) | n/a | P1 |
| `flow:diagnose` | user | Diagnose a session that went wrong (repeated work, plan drift, cost) from our metrics, the ledger and `/export`; best-effort only | n/a | P2 |

### 2.3 codeneym-dev (lean discipline adapted from ponytail, MIT, rewritten)

| Skill | Class | Purpose | Mode effect | Phase |
|---|---|---|---|---|
| `dev:lean` | bg | Smallest-complete-change ladder + never-cut list + `shortcut:` markers + end-of-reply risk line | `lite`: name the smaller option; `standard`: apply; `strict`: also challenge unneeded scope | P1 |
| `dev:scaffold` | auto | Generate code that follows repo conventions and memory; reuse first | n/a | P1 |
| `dev:refactor` | auto | Behaviour-preserving refactor with tests first | n/a | P1 |
| `dev:test` | auto | Write and run tests for the stack; discover the runner via the `repo` MCP | follows mode test rule | P1 |
| `dev:review` | auto | Review a change: read touched code and callers; find bug, risk, scale, missing test, speed, lean issues; 4-part findings; numbered; verdict. Changes no code | n/a | P1 |
| `dev:audit` | auto | Whole-repo audit: map first, trace main flows, ranked findings in the same format | n/a | P1 |
| `dev:debt` | user | Collect `shortcut:` markers into a ledger; flag markers with no upgrade trigger | n/a | P1 |
| `dev:document` | auto | Write and update docs from code; link-check | n/a | P1 |
| `dev:explain` | auto | Explain code and flows for onboarding | n/a | P1 |
| `dev:perf` | auto | Measure first, then optimise hot paths with benchmarks | n/a | P2 |
| `dev:troubleshoot` | auto | Map errors and symptoms to causes (incl. Claude Code `errors` catalogue) | n/a | P1 |

### 2.4 codeneym-git

| Skill | Class | Purpose | Phase |
|---|---|---|---|
| `git:commit` | user | Stage by path and commit with a conventional message | P1 |
| `git:branch` | auto | Branch naming and creation per repo convention | P1 |
| `git:pr` | user | Open a PR with template, test evidence, ticket link (pushes) | P1 |
| `git:review-pr` | auto | Apply `dev:review` to a PR (read only) | P1 |
| `git:task-to-pr` | user | Task → plan confirmation → worktree → code + tests → PR → up to N fresh `pr-reviewer` rounds (inline comments) → fix / answer / resolve → report. Never merges (adapted from ponytail) | P2 |
| `git:release` | user | Version bump, changelog, tag, release notes | P1 |
| `git:changelog` | auto | Generate changelog entries from commits and PRs | P1 |
| `git:ci-setup` | user | Render GitHub Actions / GitLab templates (claude-code-action, runner) | P1 |
| `git:ci-fix` | auto | Diagnose and fix failing CI (starts the `ci-status` monitor) | P1 |
| `git:resolve-conflicts` | auto | Resolve merge conflicts with tests | P1 |

### 2.5 codeneym-agents

| Skill | Class | Purpose | Phase |
|---|---|---|---|
| `agents:delegate` | bg | Decision table: inline / subagent / workflow / runner; which agent for which job | P1 |
| `agents:orchestrate` | auto | Plan a multi-agent approach for a large task and launch the right workflow | P2 |
| `agents:team-up` | user | Start an agent team from a template (experimental, needs env opt-in) | P2 |

### 2.6 codeneym-guard

| Skill | Class | Purpose | Phase |
|---|---|---|---|
| `guard:explain-block` | auto | Explain why an action was denied or asked (rule id, policy source, how to change it) | P1 |
| `guard:policy` | user | Show, lint and test the effective policy; switch profile | P1 |
| `guard:audit-log` | user | Query and verify the local audit chain | P1 |

### 2.7 codeneym-observe, integrations, team

| Skill | Class | Purpose | Phase |
|---|---|---|---|
| `observe:usage` | user | Cost, tokens, time and test outcomes for the session, project or period | P1 |
| `observe:board` | user | Open the local board (`codeneym board`) | P2 |
| `observe:statusline-setup` | user | Install the status line script (diff + consent) | P1 |
| `observe:telemetry-setup` | user | Point Claude Code OTel and our exporters at a collector | P2 |
| `integrations:integrate` | auto | Use or configure a connector for a third-party API | P2 |
| `integrations:connector-new` | user | Scaffold a new connector spec + tests | P2 |
| `team:team-status` | user | Team policy, sync and backend health | P3 |
| `team:share-memory` | user | Share selected memory entries with the team | P3 |

**Context budget check.** **auto** and **bg** skills both keep their description in context;
**user** skills don't (`skills` docs). Each description + `when_to_use` is ≤ 180 characters,
about 50 tokens with the name.
- Default install (core, guard, flow, agents, dev, git): 28 auto + 3 bg = 31 skills, about
  1,550 tokens (budget ≤ 1,800).
- Full suite: 32 skills, about 1,600 tokens (budget ≤ 2,400).
- The 22 **user** skills cost nothing until invoked.

## 3. Agents catalog (`codeneym-agents/agents/*.md`)

Plugin agents can't declare `hooks`, `mcpServers` or `permissionMode` (`plugins/components`), so
guard hooks apply globally and router context arrives through SubagentStart.

| Agent | Responsibility | Tools (allowlist) | Model / effort | Used by |
|---|---|---|---|---|
| `architect` | Design options, boundaries, ADR drafts | Read, Grep, Glob, WebFetch | opus / high | flow:brainstorm, workflows |
| `planner` | Break a design into tasks with file ownership | Read, Grep, Glob | sonnet / medium | flow:write-plan |
| `plan-checker` *(new)* | Pre-flight: plan vs spec gaps, ownership conflicts, missing verification | Read, Grep, Glob | sonnet / medium | flow:build |
| `implementer` | Implement one task with tests; self-review; commit | Read, Edit, Write, Bash, Grep, Glob | sonnet / medium | flow:build, workflows |
| `test-engineer` | Write and run tests, find gaps | Read, Edit, Write, Bash, Grep, Glob | sonnet / medium | dev:test, workflows |
| `debugger` | Systematic root-cause analysis + fix | Read, Edit, Bash, Grep, Glob | sonnet / high | flow:debug |
| `task-reviewer` *(new)* | Per-task review: spec compliance + quality; verdict | Read, Grep, Glob, Bash (read-only git) | sonnet / medium | flow:build |
| `final-reviewer` *(new)* | Whole-branch review against spec and plan | Read, Grep, Glob, Bash (read-only git) | opus / high | flow:build, flow:request-review |
| `reviewer` | `dev:review` / `dev:audit` format reviews in a fresh context | Read, Grep, Glob, Bash (read-only git) | sonnet / medium | dev:review, git:review-pr |
| `pr-reviewer` *(new, P2)* | Fresh-context PR review; posts **one** inline GitHub review (pre-approved by the user at task start) | Read, Grep, Glob, Bash (`gh pr diff/view`, `gh api …/reviews`) | sonnet / medium | git:task-to-pr |
| `security-auditor` | Security review (OWASP, secrets, authz) | Read, Grep, Glob | opus / high | workflows, dev:audit |
| `doc-writer` | Documentation | Read, Edit, Write, Grep, Glob | haiku / low | dev:document |
| `researcher` | Read docs and web for facts | Read, Grep, Glob, WebFetch, WebSearch | haiku / low | brainstorm, workflows |
| `release-manager` | Release notes, version checks | Read, Bash (git, read-only), Grep | haiku / low | git:release |

Model names are aliases subject to org `availableModels`; the mod's `agent.spawn` can re-route.

**Phase:** all agents ship in P1 except `pr-reviewer` (P2, with task-to-PR). Agent definitions are
Markdown, so shipping them early is cheap.

**Bash for reviewers is read-only by policy:** guard's built-in policy limits `reviewer`,
`task-reviewer`, `final-reviewer` and `release-manager` Bash calls to read-only git and test
commands (matched by `agent_type` in the hook input). `pr-reviewer` additionally gets the single
`gh api …/reviews` POST. `doc-writer` may edit only docs paths (`**/*.md`, `docs/**`).

## 4. Commands catalog

### 4.1 Slash commands (user-invoked)
All **user**-class skills above, plus the workflow commands:

| Command | What it runs | Phase |
|---|---|---|
| `/codeneym-agents:feature` | Workflow: plan → parallel implement → verify (tester, reviewer, security) → fix (≤ 2) → report | P2 |
| `/codeneym-agents:review-fanout` | Workflow: parallel specialised reviews of a branch, merged findings | P2 |
| `/codeneym-agents:bug-hunt` | Workflow: hypotheses in parallel → reproduce → fix | P2 |
| `/codeneym-agents:release-audit` | Workflow: changelog, deps, security, docs checks before release | P2 |
| `/codeneym-agents:docs-sync` | Workflow: find stale docs vs code, update | P2 |
| `/codeneym-agents:audit-fanout` *(new)* | Workflow: `dev:audit` split by area for big repos, merged ranking | P2 |

### 4.2 `codeneym` CLI

| Command | Purpose | Phase |
|---|---|---|
| `codeneym setup` | Guided setup; settings changes shown as a diff, written on confirm | P1 |
| `codeneym doctor` | Environment, plugins, MCP probes, PATH/Node, mods, sandbox, policy lint | P1 |
| `codeneym mode [level]` | Same as `core:mode`, for scripts | P1 |
| `codeneym policy lint/test/explain/show` | Policy tooling | P1 |
| `codeneym audit query/verify/export` | Audit tooling | P1 |
| `codeneym statusline install/uninstall` | Status line script (consent) | P1 |
| `codeneym mcp probe <server>` | MCP client health and tool listing | P1 |
| `codeneym marketplace build/validate/publish` | Maintainer tooling | P1 |
| `codeneym board` | Serve the local board (127.0.0.1, random port, token) | P2 |
| `codeneym bench run/compare` | Agentic A/B benchmark harness | P2 |
| `codeneym runner run/list/logs` | Agent SDK jobs | P2 |
| `codeneym login` / `logout` | Team backend (OAuth device flow) | P3 |
| `codeneym uninstall --purge` | Remove codeneym user data (`~/.config`, `~/.local/share`) | P1 |

## 5. Hooks catalog

Every handler is a bundled Node entry point in exec form. "Fail" is the behaviour on handler
error or timeout.

| Event | Plugin | Matcher | Handler purpose | Output used | Fail | Phase |
|---|---|---|---|---|---|---|
| SessionStart | core | `startup\|resume\|clear\|compact` | Router (≤ 300 tok) + mode + memory brief (≤ 250) + codebase map (≤ 350); ledger pointer after compaction | `additionalContext` | open | P1 |
| SubagentStart | core | all; scoping uses anchored plugin-scoped names, e.g. `^codeneym-agents:reviewer$` | Router subset + mode + task-relevant memory into every subagent | `additionalContext` | open | P1 |
| PreCompact | core | all | Flush working notes / ledger checkpoint | none | open | P1 |
| PostCompact | core | all | Re-inject ledger pointer + active plan step | `additionalContext` | open | P1 |
| InstructionsLoaded | core | all | Audit which instructions loaded | none | open | P1 |
| SessionStart | guard | all | Load effective policy; health check (Node, third-party mods) | `additionalContext` (warnings only) | open | P1 |
| UserPromptSubmit | guard | all | Detect pasted secrets; warn and redact advice | `additionalContext` / block (strict) | open | P1 |
| PreToolUse | guard | `Bash\|PowerShell\|Write\|Edit\|NotebookEdit\|WebFetch\|REPL\|mcp__.*` | Policy engine (deny / ask / none) | `permissionDecision`, reason | **block** | P1 |
| PreToolUse | guard | `Read\|Grep\|Glob` with `if` rules for secret paths (separate entry) | Secret-path policy | decision | **block** (entry only matches secret paths) | P1 |
| PermissionRequest | guard | all | Explain the prompt with rule id (never auto-approve destructive) | `systemMessage` | open | P1 |
| PermissionDenied | guard | all | Fires on **auto-mode classifier** denials only: audit + `explain-block` hint. Guard's own denials are audited inside the PreToolUse handler | `additionalContext` | open | P1 |
| PostToolUse | guard | all | Secret redaction (`updatedToolOutput`), injection sentinel (`additionalContext`, `classifierContext`) | as listed | open + warn | P1 |
| PostToolUseFailure | guard | all | Audit failures | none | open | P1 |
| PreSkillShellCommand | guard | all | Gate skill `` !`cmd` `` injections with the same policy | decision | **block** | P1 |
| ConfigChange | guard | all | Audit settings changes; warn on weakened security | `systemMessage` | open | P1 |
| Elicitation | guard | all | Audit MCP elicitations; block credential requests | decision | open | P2 |
| SessionEnd | guard | all | Flush audit, seal chain segment | none | open | P1 |
| PostToolUse | flow | `Edit\|Write\|Bash` | Track "code changed since last test run" state for the verify gate | none | open | P1 |
| Stop | flow | all | **Verify gate**: in `strict` (and `standard` with risky changes) block stop once if code changed without a passing check since; capped | `decision: block` + reason | open | P1 |
| SubagentStart / SubagentStop | agents | all | Audit agent runs, enforce per-run budget notes | none / `additionalContext` | open | P1 |
| TaskCreated / TaskCompleted / TeammateIdle | agents | all | Team quality gates (exit 2 with reason) | block | open | P2 |
| PostToolUse (async) | observe | all | Metrics: tool counts, durations, test outcomes | none | open | P1 |
| Stop / SubagentStop / SessionEnd (async) | observe | all | Turn and session metrics rows | none | open | P1 |
| SessionStart / SessionEnd | team | all | Pull signed policy + memory digest; upload audit spool | `additionalContext` | open | P3 |

Mod (`codeneym-ui`) event handlers (not settings hooks): `tool.check` (same policy, tighten
only), `agent.spawn` (model routing), `turn.complete` + `ui.render` (band: cost, tokens, time,
tests passed, reuse; from `$.session.usage` and observe metrics), `session.start` and
`session.end`. These run only where mods are allowed.

## 6. MCP servers, monitors and workflows

| Kind | Name (plugin) | Tools / behaviour | Phase |
|---|---|---|---|
| MCP stdio | `memory` (core) | `remember`, `recall`, `search`, `forget`, `list`; resources `memory://project/*` | P1 |
| MCP stdio | `repo` (dev) | `map`, `packages`, `tests`, `coverage`, `symbols` (regex index; tree-sitter later) | P1 |
| MCP stdio | `connect` (integrations) | `<connector>.<operation>` per connector spec | P2 |
| MCP HTTP | `team` (team) | `team_memory_search`, `policy_get`, `audit_query` | P3 |
| Monitor | `test-watch` (dev) | Starts on `dev:test`; reports test status changes | P1 |
| Monitor | `ci-status` (git) | Starts on `git:ci-fix`; reports CI run changes | P1 |
| Monitor | `runner-jobs` (agents) | Starts on `agents:orchestrate`; runner job progress | P2 |
| Channel | `notify` (integrations) | Push runner/CI events into a session (research preview, flag) | P2 |
| Output style | `codeneym-focused` (core) | Concise, evidence-first replies with the risk line | P1 |
| Theme | `codeneym-high-contrast` (core) | Accessible theme | P4 |

## 7. Single-source prompt assets

| Asset | Source file | Consumers (generated at build) |
|---|---|---|
| Router | `packages/prompts/router.md` | core SessionStart, core SubagentStart |
| Mode rules | `packages/prompts/modes/*.md` | router, `core:mode`, flow and dev skills |
| Lean ladder + never-cut list | `packages/prompts/lean.md` | `dev:lean`, router (by mode), `dev:review` |
| Review finding format | `packages/prompts/finding-format.md` | `dev:review`, `dev:audit`, `git:review-pr`, `pr-reviewer`, `reviewer` |
| Task briefs | `packages/prompts/briefs/{implementer,task-review,final-review,pr-review,plan-check}.md` | `flow:build`, `git:task-to-pr` |

The `check-prompt-copies` CI step fails if a generated copy drifts from its source.
