# codeneym: Capability Implementation Matrix

> Stage 2 design deliverable 5 of 9. Status: **draft for approval**. Date: 2026-12-14.
> One row for every capability in the Stage 2 brief (§2), plus additions found in research (§7).
>
> **Native plugin support** says whether the capability is implementable with documented Claude
> Code plugin mechanisms:
> - **Yes**: fully, with plugin components.
> - **Partial**: plugin components plus a CLI, runner, server or user-consented settings change,
>   or a native feature we only configure or steer.
> - **No**: needs a component outside the plugin system.
>
> **Phase** follows DEVELOPMENT_ROADMAP: P0 foundations, P1 personal core, P2 orchestration and
> runner, P3 team backend, P4 public hardening, P5 commercial.
> Doc paths are relative to https://code.claude.com/docs/en/.
> **Refined 2026-12-14** after the reference review (REFERENCE_PROJECTS_REVIEW.md). Changed rows
> are marked *(ref review)*, and §1b lists the new capabilities. Component names follow
> COMPONENT_CATALOG.md.

## 1. Core intelligence and agent capabilities

| Capability | Implementation approach | Components | Dependencies | Native plugin support | Phase | Completion criteria |
|---|---|---|---|---|---|---|
| Agents *(ref review)* | Fourteen specialised subagent definitions (incl. plan-checker, task-reviewer, final-reviewer, pr-reviewer) with tight `tools`, `model` and `effort`; descriptions tuned for delegation | `codeneym-agents/agents/*.md` | Agent tool (`sub-agents`) | **Yes** (plugin agents ignore `hooks`/`mcpServers`/`permissionMode`, so guard covers them globally) | P1 | Each agent passes 5 eval tasks; no agent has write tools unless its role needs them |
| Subagents | Same definitions, plus `delegate` skill guidance on when to delegate; forked skills (`context: fork`) | agents, skills | Agent tool | **Yes** | P1 | Delegation evals: correct agent chosen ≥ 85% |
| Agent orchestration | Dynamic workflows (`feature`, `review-fanout`, `bug-hunt`, `release-audit`, `docs-sync`, `audit-fanout`) | `codeneym-agents/workflows/*.js` | Workflow tool (`workflows`) | **Yes** | P2 | Each workflow dry-run test passes; end-to-end feature workflow completes on the fixture repo within budget |
| Multi-agent coordination | Workflows with `parallel()` and disjoint file ownership; opt-in agent teams template with `TaskCreated`/`TaskCompleted`/`TeammateIdle` gates | workflows, `team-up` skill, hooks | Agent teams are experimental (`agent-teams`) | **Partial** (teams need the user's env opt-in) | P2 | No conflicting writes in 20 parallel runs; team gate hooks block incomplete tasks |
| Agent SDK | Headless runner: job specs → `query()` with our plugins (`plugins` option), policy-backed `canUseTool`, hook callbacks, budget, session store | `apps/runner` | `@anthropic-ai/claude-agent-sdk` | **No** (separate app, by design) | P2 | Runs 3 example jobs locally and in a GitHub Action; policy parity tests equal the guard's decisions |
| Task delegation | `delegate` and `orchestrate` skills plus decision table (inline / subagent / workflow / runner) | skills | none | **Yes** | P1 | Routing evals ≥ 85% |
| Planning and execution *(ref review)* | `flow:brainstorm` → `flow:write-plan` → `flow:build` (subagent-driven or inline) with the execution ledger; plan mode friendly | codeneym-flow | Task tools | **Yes** | P1 | Plans validate against schema; execution resumes after compaction (PostCompact re-inject test) |
| Context management | Budgeted SessionStart brief; `context-budget` skill (uses `/context` guidance); forked skills; deferred MCP tools; compaction hooks | core hooks/skills, build check | Prompt caching rules (`prompt-caching`) | **Yes** | P1 | Default-install listing ≤ 1,800 tokens, full suite ≤ 2,400; SessionStart ≤ 900, SubagentStart ≤ 400 tokens; no cache-breaking reloads in normal use |
| Memory systems | `memory` MCP server (project and user scopes, typed entries: decision, convention, fact, todo), `remember`/`recall` skills, PreCompact capture, team sharing in P3 | core MCP + skills; team MCP | none (files in `~/.local/share/codeneym/memory`, survives uninstall) | **Yes** (P1); **Partial** (team memory needs server, P3) | P1/P3 | Recall precision ≥ 0.8 on the eval set; memory survives plugin update; no secrets stored (secret scan on write) |
| Model configuration | Agent and skill `model`/`effort` frontmatter; routing policy in the mod (`agent.spawn`); docs for `availableModels` | agents, ui mod | Org model restrictions (`model-config`) | **Partial** (the user and org own model settings) | P1/P2 | Frontmatter respected; works when the org restricts models (fallback test) |
| Response handling | Output style `codeneym-focused`; structured outputs in workflows (`schema`) and runner (SDK structured outputs); PostToolUse output shaping (`updatedToolOutput`) | output style, workflows, runner, guard | none | **Yes** | P1/P2 | Workflow outputs validate; redaction changes no non-secret content |

## 1b. New capabilities from the reference review

| Capability | Implementation approach | Components | Dependencies | Native plugin support | Phase | Completion criteria |
|---|---|---|---|---|---|---|
| Skill activation router | ≤ 300-token router via SessionStart **and** SubagentStart `additionalContext` | core hooks, `packages/prompts/router.md` | SubagentStart context (`hooks`) | **Yes** | P1 | Trigger evals: skills used when relevant ≥ 90%; router ≤ 300 tokens |
| Modes (off / lite / standard / strict) | `core:mode` writes user/project config; router, lean, test rule and verify gate read it | core, flow, dev | none | **Yes** | P1 | Mode switch takes effect next turn; behaviour matrix tests per mode |
| Subagent context propagation | Scoped SubagentStart injection by `agent_type` | core hooks | none | **Yes** | P1 | Every subagent run in e2e shows router + mode; ≤ 400 tokens |
| Development lifecycle | brainstorm → write-plan → worktree → build → tdd/debug → verify → request/receive review → finish | codeneym-flow, agents | Agent tool, git | **Yes** | P1 | Lifecycle e2e on the fixture repo: design doc → plan → green branch → finish options |
| Execution ledger | `.codeneym/runs/<plan>/progress.md` (tasks, SHAs, rulings), re-injected after compaction | flow, core PostCompact | git | **Yes** | P1 | Forced-compaction test: 0 re-executed completed tasks |
| Verify gate | PostToolUse change tracking + Stop hook block (capped) | flow hooks | Stop hook (`hooks`) | **Yes** | P1 | Strict mode never ends "done" without a passing check (e2e corpus) |
| Lean-change discipline | `dev:lean` ladder + never-cut list + `shortcut:` markers + end-of-reply risk line | dev, prompts | none | **Yes** | P1 | A/B benchmark: lines of code ↓, hidden checks pass rate not lower than baseline, risky-logic test rate ≥ baseline |
| Repo audit | `dev:audit` map-first ranked audit; `audit-fanout` workflow for big repos | dev, agents | none | **Yes** | P1/P2 | Finds ≥ 80% of seeded issues in the audit corpus |
| Debt ledger | `dev:debt` collects `shortcut:` markers, flags ones with no trigger | dev | git | **Yes** | P1 | Ledger matches marker corpus 100% |
| Task-to-PR | Plan confirmation (lists outward actions) → worktree → code + tests → PR → ≤ 10 fresh `pr-reviewer` rounds → fix/answer/resolve → report; never merges | git, flow, agents | `gh` CLI, GitHub | **Partial** (needs `gh` + GitHub) | P2 | Fixture PR reaches "no findings" or stops at cap; every thread answered; no force-push |
| Status band | Mod band: cost, tokens, agent time, tests passed, reuse | codeneym-ui, observe | mods allowed | **Yes** (blockable) | P2 | Band updates each turn; hidden when mods are blocked without errors |
| Local board | `codeneym board`: static page over local metrics (127.0.0.1 + token) | cli, observe | none | **No** (CLI) | P2 | Board renders 30-day metrics; never binds to non-loopback |
| Session diagnosis | `flow:diagnose`: metrics + ledger + `/export`; `transcript_path` best-effort only | flow | documented `/export` | **Partial** | P2 | Detects seeded repeated-work and plan-drift sessions |
| Agentic A/B benchmarks | `codeneym bench`: headless runs per arm (baseline / default / strict) with hidden checks | benchmarks/, test-kit | API key (eval budget) | **No** (harness) | P2 | Monthly report; regression alarm if pass rate drops > 3 points |
| Skill TDD (pressure scenarios) | Baseline without the skill → record rationalisations → with the skill → compliance | `*/pressure/` | eval budget | **Yes** | P1 | Discipline skills (tdd, verify, lean, build) comply in ≥ 90% of pressure runs |

## 2. Extension and integration capabilities

| Capability | Implementation approach | Components | Dependencies | Native plugin support | Phase | Completion criteria |
|---|---|---|---|---|---|---|
| MCP servers | `memory`, `repo`, `connect` (stdio), `team` (Streamable HTTP) built on `@codeneym/mcp-kit` | plugins' `.mcp.json` / `mcpServers` | MCP SDK v2 | **Yes** (stdio local); HTTP server hosted by us in P3 | P1/P3 | Protocol conformance suite passes; schemas valid; names ≤ 128 characters |
| MCP clients | CLI `codeneym mcp probe` (health, list, call), runner passes servers to the SDK, mod `$.mcp.call` | apps/cli, runner, ui | MCP client SDK v2 | **Partial** (Claude Code is itself the client; ours are tooling) | P1/P2 | `mcp probe` validates all our servers and any user server |
| MCP tools | Annotated, paginated, schema-validated tools with structured errors | mcp-kit | none | **Yes** | P1 | 100% of tools carry annotations; error contract tests |
| Skills *(ref review)* | 54 skills (32 auto/bg, 22 user-only) per COMPONENT_CATALOG; ≤ 5,000 tokens each (TD-031), progressive disclosure | `skills/*/SKILL.md` | none | **Yes** | P1 | Trigger evals ≥ 90% precision and recall; each body ≤ 400 lines |
| Custom commands | User-invoked skills with `disable-model-invocation: true` for side-effecting actions (`setup`, `release`, `ci-setup`) | skills | none | **Yes** | P1 | Not auto-invoked in evals (0 false triggers) |
| Hooks | 25+ hook handlers across guard, core, flow, agents, observe and team, all exec-form bundled Node | `hooks/hooks.json` + `dist/hooks` | Node ≥ 24 on PATH | **Yes** | P1 | Golden fixtures for every handler; p95 latency target met |
| Plugin architecture | 9-plugin suite with `dependencies`/`optionalDependencies`, `engines`, `userConfig` | manifests, build | none | **Yes** | P0/P1 | `claude plugin validate` clean; contract checker green |
| Plugin marketplaces | Own git marketplace repo; tags `<plugin>--v<version>`; mirroring guide for orgs; Anthropic directory submission in P4 | `marketplace/`, `scripts/publish-marketplace.ts` | GitHub | **Yes** | P1/P4 | Fresh install from marketplace on 3 OSes; dependency resolution works |
| External tools | Bash-invoked CLIs (`gh`, git, test runners) under permission rules; `repo` MCP for analysis | skills, repo MCP | user tools | **Yes** | P1 | Skills detect missing tools and explain |
| API integrations | `connect` MCP: declarative connector specs (OpenAPI subset), auth types (bearer, basic, header, OAuth client-credentials), retries, rate limits, host allowlist | `codeneym-integrations`, `@codeneym/connectors` | none | **Yes** | P2 | 4 built-in connectors; contract tests with MSW; blocked non-allowlisted host |
| Third-party services | Connectors + optional official MCP servers (documented recommendations, not bundled) | integrations | third-party accounts | **Partial** | P2 | Setup guide per service |
| Gateway integrations | Compatibility with Claude apps gateway / LLM gateways (no assumptions about claude.ai-only features); runner supports provider env (`CLAUDE_CODE_USE_*`) | docs, runner, doctor | org gateway | **Partial** (native feature; we stay compatible) | P2/P4 | Runner end-to-end on Bedrock or a gateway in CI matrix (nightly) |

## 3. Developer productivity

| Capability | Implementation approach | Components | Dependencies | Native plugin support | Phase | Completion criteria |
|---|---|---|---|---|---|---|
| Automated workflows | Dynamic workflows + runner jobs + scheduled runner jobs (cron in CI or `/loop`/routines guidance) | agents, runner | Workflow tool | **Yes** / **No** (runner) | P2 | Nightly review job runs unattended with budget cap |
| Development pipelines | `feature` workflow (plan → implement → verify → fix → report) | workflows | none | **Yes** | P2 | Fixture repo feature implemented with tests green |
| Code generation | `scaffold` skill (templates + conventions from memory), `implementer` agent | dev skills | none | **Yes** | P1 | Generated code passes lint/tests in fixtures |
| Code analysis *(ref review)* | `dev:audit` (forked, map-first, ranked), `dev:explain`, `repo` MCP (map, package graph, complexity hotspots), LSP via official LSP plugins | dev | optional LSP plugins | **Yes** | P1 | Repo map ≤ 200k characters for a 5k-file repo; analysis report schema |
| Code review *(ref review)* | `dev:review` (reads touched code and callers; 4-part findings, severity groups, verdict), `git:review-pr`, `flow:request-review`/`receive-review`, `reviewer` + `security-auditor` agents, `review-fanout` workflow; complements (doesn't replace) hosted Code Review via `REVIEW.md` guidance | git, agents | none | **Yes** | P1/P2 | Finds ≥ 80% of seeded defects in the review corpus |
| Testing *(ref review)* | `dev:test`, `flow:tdd` with **mode-dependent rule** (strict: full TDD; standard: test-first for risky logic; lite: on request), verify gate, `test-engineer`, `test-watch` monitor, `repo.tests` | dev, flow | project test runner | **Yes** | P1 | Runs/creates tests for 3 stacks (TS, Python, Go fixtures) |
| Debugging *(ref review)* | `flow:debug` (reproduce → isolate → root cause → fix + regression test), `debugger` agent, `bug-hunt` workflow | flow, agents | none | **Yes** | P1/P2 | Fixes seeded bugs in corpus ≥ 70% |
| Documentation generation | `document` skill, `doc-writer` agent, `docs-sync` workflow | dev, agents | none | **Yes** | P1/P2 | Docs build; links valid |
| Repository management | `repo` MCP, `branch` skill, worktree guidance; `WorktreeCreate` hook not overridden (native) | git, dev | git | **Yes** | P1 | Skills work in worktrees |
| File management | Native Read/Edit/Write under guard path policy; `repo` MCP listings | guard, dev | native tools | **Partial** (native tools, we gate) | P1 | Path policy tests (protected paths, secrets) |
| Git workflows | `commit`, `branch`, `pr`, `release`, `changelog`, `resolve-conflicts` skills; guard asks on force-push/reset/history rewrite | git, guard | git, `gh` | **Yes** | P1 | Destructive git corpus → 100% ask/deny |
| CI/CD automation | `ci-setup` (renders GitHub Actions / GitLab templates using claude-code-action), `ci-fix` skill + `ci-status` monitor, runner container | git, runner | CI provider | **Partial** | P1/P2 | Template workflows pass `actionlint`; ci-fix resolves seeded failures |
| Troubleshooting | `doctor` skill + `codeneym doctor` CLI (Node, versions, plugin errors, MCP probes, policy lint, sandbox status), `troubleshoot` skill mapping errors (`errors` page) | core, cli | none | **Partial** | P1 | Doctor detects 15 seeded misconfigurations |
| Artifact generation (where supported) | Skills that *ask* Claude to create artifacts (reports, dashboards) when the Artifact tool is available; markdown fallback | observe, agents | Artifact tool (paid plans; off in SDK and `-p`) (`artifacts`) | **Partial** (native tool; prompt only) | P2 | Fallback path tested in `-p` |

## 4. Infrastructure and configuration

| Capability | Implementation approach | Components | Dependencies | Native plugin support | Phase | Completion criteria |
|---|---|---|---|---|---|---|
| Project configuration | `.codeneym/policy.json` + `config.json` (tighten-only), JSON Schema; `setup` proposes project `.claude/settings.json` changes with diff + consent | config, cli | trust | **Partial** | P1 | Schema validation; malicious-repo loosening test fails safe |
| User configuration | `userConfig` per plugin (non-sensitive → `pluginConfigs`, sensitive → credential store); `~/.config/codeneym/` | manifests, config | none | **Yes** | P1 | `/config` rows work; sensitive values never in files |
| Settings management | `codeneym setup` / `policy` commands write Claude Code settings only with explicit consent; `ConfigChange` hook audits changes | cli, guard | none | **Partial** (plugins can't ship settings) | P1 | Diffs shown; no silent writes (test) |
| Environment management | Runner job `env` allowlist; safe-env filtering in `@codeneym/secrets`; docs on `CLAUDE_ENV_FILE` usage in SessionStart | runner, secrets | none | **Partial** | P1/P2 | Env leakage tests |
| Runtime management | Node detection, engines checks, plugin version reporting, `doctor` | core, cli | Node | **Partial** | P1 | Missing-Node path fails closed (test) |
| Installation and setup | `/plugin marketplace add` → install; `setup` skill + CLI wizard; one-line install docs | core, cli, docs | none | **Yes** | P1 | ≤ 3 minutes to green doctor (usability test) |
| Deployment | Compose/Helm for server; runner image; SaaS IaC | deploy/ | Docker | **No** | P3/P5 | One-command self-host; smoke tests |
| Distribution | Marketplace, npm (CLI), GHCR (images), directory listing | release pipeline | GitHub, npm | **Yes** (plugins) | P1/P4 | Reproducible builds; signed images |
| Logging | pino JSON in plugin data dirs, rotated, redacted | telemetry | none | **Yes** | P1 | No secret in logs (corpus test) |
| Monitoring | observe hooks → local metrics; status line; monitors for tests/CI | observe | none | **Yes** | P1 | Metrics files match schema |
| Observability | OTel in runner/server; correlation with Claude Code OTel via session ids; dashboard | telemetry, runner, server | OTel collector (user's) | **Partial** | P2/P3 | Trace from runner job through Claude Code visible in collector |
| Error handling | `CodeneymError` catalogue, fail modes per hook, MCP `isError` contract | shared, hook-kit, mcp-kit | none | **Yes** | P0/P1 | 100% of thrown errors carry catalogue codes |
| Performance optimization | Bundled hooks, latency budgets, lazy monitors, deferred MCP tools, caching | all | none | **Yes** | P0–P4 | Perf suite thresholds met in CI |

## 5. Security and governance

| Capability | Implementation approach | Components | Dependencies | Native plugin support | Phase | Completion criteria |
|---|---|---|---|---|---|---|
| Permissions | Guard policy engine (deny/ask only) layered on native rules; `setup` recommends deny rules | guard, policy | native permissions | **Partial** (native engine is authoritative) | P1 | Decision matrix tests across all permission modes |
| Sandboxing | Recommend/enable native sandbox via consented settings; plugin network declared via `network.hosts`; our MCP servers self-restrict hosts | cli, integrations | OS sandbox (`sandboxing`) | **Partial** (hooks/MCP run unsandboxed by design) | P1 | Doctor reports sandbox status; connect blocks unlisted hosts |
| Authentication | Never handle Claude auth; backend Better Auth (SSO); MCP OAuth 2.1 for `team`; runner uses the user's own Claude credentials | server, team, runner | Better Auth | **No** (server) | P3 | Auth tests; credentials never logged |
| Authorization | Server RBAC (org owner/admin/member/auditor) + scoped API tokens; policy tighten-only merge | server, config | none | **No** | P3 | RBAC matrix tests |
| Secret management | `userConfig.sensitive`; OS keychain for CLI/runner; secret scanning on prompts, tool I/O, memory writes; redaction | secrets, guard | none | **Yes** (plugin side) | P1 | Recall ≥ 95% on the secret corpus; zero secrets persisted |
| Data protection | Content-free audit by default; local-first; encrypted transport; retention controls on server | audit, server | none | **Partial** | P1/P3 | Data-flow review; retention job tests |
| Access control | Guard path, host and tool policies; team policy distribution | guard, server | none | **Partial** | P1/P3 | Policy conformance tests |
| Audit logging | Hash-chained NDJSON per session; `codeneym audit verify`; upload to server | audit, guard, cli | none | **Yes** (local) | P1 | Tamper test detects modified/removed records |
| Trust boundaries | Documented boundary model; untrusted content tagging; tighten-only project config | injection, config | workspace trust (native) | **Partial** | P1 | Threat-model checklist complete |
| Tool execution restrictions | Bash command AST policy (rm -rf, curl \| sh, force-push, chmod 777, credential files...), MCP tool policy, WebFetch host policy | policy, guard | none | **Yes** | P1 | Destructive corpus 100%; false-positive rate ≤ 2% on benign corpus |
| Security policies | Profiles strict/standard/relaxed + custom rules; signed team policies | policy, server | none | **Yes** / **Partial** (team) | P1/P3 | Policy lint + test command |
| Prompt injection protection | PostToolUse sentinel on WebFetch/MCP/Read of untrusted sources → `additionalContext` warning + `classifierContext`; never auto-act on instructions in content; connector outputs wrapped with provenance | injection, guard, mcp-kit | auto mode classifier (native) | **Partial** | P1 | Injection corpus: ≥ 90% flagged; 0 policy bypasses via injected content |

## 6. User experience

| Capability | Implementation approach | Components | Dependencies | Native plugin support | Phase | Completion criteria |
|---|---|---|---|---|---|---|
| Terminal workflows | Skills, output style, status line (consented install), mod panes (optional) | all | none | **Yes** / **Partial** (status line) | P1 | Usability test with 5 tasks |
| IDE integration | Same plugins in VS Code/JetBrains; guard rules for `mcp__ide__*` tools; VS Code install link in docs | guard, docs | IDE extension | **Yes** | P1 | Verified on VS Code + JetBrains |
| Desktop and web compatibility | Surface matrix; no top-level `bin/`; HTTP team MCP for cloud; graceful skips (monitors not in `-p`, no plugins in WSL Desktop) | build rules, docs | per surface | **Partial** | P1/P4 | Surface matrix verified (see TESTING_STRATEGY) |
| Developer commands | `/codeneym-*:*` skills + `codeneym` CLI | skills, cli | none | **Yes** / **No** (CLI) | P1 | Command reference generated |
| Interactive workflows | AskUserQuestion-driven skills (`core:setup`, `flow:brainstorm`), elicitation from MCP for missing parameters | skills, MCP | none | **Yes** | P1 | Interactive flows covered by e2e with scripted answers |
| Configuration interfaces | `/config` rows from `userConfig`; CLI wizard; dashboard policy editor (P3) | manifests, cli, dashboard | none | **Partial** | P1/P3 | All options documented |
| Setup and troubleshooting experiences | `setup`, `doctor`, `troubleshoot`, `explain-block` | core, guard | none | **Yes** | P1 | Doctor + troubleshoot cover top 20 documented errors |
| Helpful documentation | Starlight site, per-skill references, ADRs | docs | none | **No** (site) | P1–P4 | Docs build with link check |

## 7. Additional capabilities found in research

| Capability | Approach | Native plugin support | Phase |
|---|---|---|---|
| LSP code intelligence | Depend optionally on official LSP plugins, not re-implement | **Yes** | P1 |
| Monitors | `test-watch`, `ci-status`, `runner-jobs` (start on skill invoke) | **Yes** (not in `-p`) | P1/P2 |
| Channels | `notify` channel to push runner/CI events into a session | **Partial** (research preview, allowlist) | P2 (experimental) |
| Mods | `codeneym-ui`: panes, `tool.check`, `agent.spawn`, notifications | **Yes** (blockable) | P2 |
| Themes | One accessible high-contrast theme | **Yes** | P4 |
| Plugin evals | `claude plugin eval` suites per plugin | **Yes** | P1 |
| Headless / GitHub Action | Templates + runner image | **Partial** | P2 |
| Cross-session messaging | Runner posts completion messages via the documented socket when available | **Partial** | P2 |
| Elicitation | `connect` asks for missing parameters via MCP elicitation; guard `Elicitation` hook audits | **Yes** | P2 |
| Code Mode (REPL) | Guard handles `REPL` and inner tool names (`code-mode`) | **Yes** | P1 |
| Hosted review products | Out of scope to control; `REVIEW.md` and approvals templates via `ci-setup` | **No** (native, hosted) | P4 |

## 8. Explicitly not implemented (and why)

| Item | Reason |
|---|---|
| Custom permission engine / replacement for prompts | Native-only; bypassing it is an anti-goal |
| Shipping Claude Code settings inside plugins | Not a documented mechanism |
| Plugin-shipped keybindings | Not documented |
| Embeddings / vector search at launch | No Anthropic embeddings; privacy and cost (TECH_STACK §4.10) |
| Hosted Claude access or credential brokering | Legal terms; BYO Claude |
| Relying on `holdsTools`/`rewakeMessage` hook fields | Undocumented (seen only in official code) |
