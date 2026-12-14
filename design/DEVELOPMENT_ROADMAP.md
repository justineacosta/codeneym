# codeneym: Development Roadmap

> Stage 2 design deliverable 8 of 9. Status: **draft for approval**. Date: 2026-12-14.
> Audience order (decided): Personal → Team → Public → Commercial.
> Effort is given in **engineer-weeks (ew)** for one experienced TypeScript engineer working with
> Claude Code. These are planning estimates, not commitments; P0 recalibrates them.

> **Refined 2026-12-14** after the reference review of obra/superpowers and DietrichGebert/ponytail
> (REFERENCE_PROJECTS_REVIEW.md); changes marked *(ref review)*.

## Phase overview

```mermaid
gantt
  title codeneym phases (relative, engineer-weeks)
  dateFormat X
  axisFormat %s
  section Foundations
  P0 Spikes + skeleton          :p0, 0, 3
  section Personal
  P1 Core, guard, flow, dev, git, observe :p1, after p0, 13
  section Orchestration
  P2 Task-to-PR, workflows, runner, band, board, bench :p2, after p1, 10
  section Team
  P3 Server, dashboard, team plugin :p3, after p2, 10
  section Public
  P4 Hardening + directory :p4, after p3, 5
  section Commercial
  P5 SaaS                  :p5, after p4, 8
```

Total ≈ 49 ew to commercial readiness (+5 ew for the ref-review additions). Personal value lands
after about 16 ew (P0 + P1).

## Prioritised implementation order (P0–P1, task-level plan follows approval)

| # | Milestone | Contents | Why this order |
|---|---|---|---|
| 1 | P0 factory + spikes | Monorepo, build, contract/size/prompt-copy checks, spikes S1–S5 (S1 now includes Windows/broken-PATH) | Removes the riskiest unknowns |
| 2 | Guard MVP | Policy engine (Bash AST, PowerShell ask-by-default), PreToolUse fail-closed, audit chain, secrets | Safety before autonomy |
| 3 | Core activation | Router + modes, SessionStart + **SubagentStart**, memory MCP, setup/doctor | Every other skill depends on activation |
| 4 | Flow lifecycle | brainstorm, write-plan, worktree, build + **ledger**, tdd, debug, verify + **gate**, review pair, finish; new agents | Highest daily value; uses guard + core |
| 5 | Dev craft | lean (bg), review/audit (finding format), debt, test, scaffold, refactor, document, explain, troubleshoot; repo MCP | Uses the lifecycle and shared prompts |
| 6 | Git + observe + CLI | commit/pr/release/CI skills, metrics hooks, status line, CLI commands | Completes the personal loop |
| 7 | P1 gate | Evals, pressure scenarios, e2e, perf, surface matrix (CLI + VS Code) | Exit criteria |
| 8 | P2 | task-to-PR, workflows, runner, band (mod), board, bench, diagnose, integrations | Builds on a stable P1 |

## Planning depth (decided)

The implementation plan written after approval details **P0 and P1 at task level**. P2–P5 stay
at this roadmap's level and are re-planned after P1, using the spike results and real latency,
context and eval measurements.

## P0: Foundations and spikes (≈ 3 ew)

**Goal:** remove the riskiest unknowns and set up the factory.

| Work item | Output |
|---|---|
| Monorepo skeleton | pnpm + Turborepo + Biome + Vitest + tsc + esbuild + changesets + lefthook; CI workflow |
| `scripts/build-plugins.ts`, `check-plugin-contract.ts`, `measure-context.ts` | Build a "hello" plugin that passes `claude plugin validate` |
| **Spike S1: hook latency** | Bundled Node exec-form PreToolUse p95/p99 on 3 OSes → keep Node, or trigger the fallback plan (TECH_STACK §4.2) |
| **Spike S2: MCP SDK v2** | stdio server with Zod 4 schemas, annotations, `_meta`, structured output; validated through the client SDK and inside Claude Code |
| **Spike S3: HTTP MCP on Hono** | Streamable HTTP transport only. The OAuth 2.1 authorization-server spike moves to the start of P3 (TECH_STACK §4.11) |
| **Spike S4: storage** | `node:sqlite` on Node 24 vs file-based store for the memory server |
| **Spike S5: bash parser** | Choose the command parser; run the seed destructive corpus |
| Shared packages v0 | `shared`, `hook-kit`, `telemetry` |

**Exit gate:** all spikes have written answers (ADR updates); CI green; hello plugin installs
from a local marketplace.

## P1: Personal core (≈ 13 ew)

**Goal:** a daily-driver suite for one developer, local-first.

| Track | Scope |
|---|---|
| codeneym-core | router + modes (`mode`), SessionStart + SubagentStart injection, remember/recall + memory MCP, codebase map, context-budget, handoff, setup, doctor, PreCompact/PostCompact, output style |
| codeneym-flow *(ref review)* | brainstorm, write-plan, worktree, build (subagent-driven + inline, execution ledger, rulings, caps), tdd (mode rule), debug, verify + Stop gate, request/receive review, finish, parallel (bg) |
| codeneym-guard | policy engine + profiles, PreToolUse (Bash AST; PowerShell common-destructive parser + ask-by-default; paths, MCP, WebFetch, REPL), PostToolUse secrets + injection sentinel, UserPromptSubmit secret detection, PreSkillShellCommand, ConfigChange, audit chain, `explain-block`, `policy`, `audit-log` skills |
| codeneym-dev | lean (bg), scaffold, refactor, test, review + audit (finding format), debt, document, explain, troubleshoot; repo MCP; test-watch monitor |
| codeneym-git | commit, branch, pr, review-pr, release, changelog, ci-setup, ci-fix, resolve-conflicts; ci-status monitor |
| codeneym-agents | all agents except `pr-reviewer`; `delegate` (bg); SubagentStart/SubagentStop audit hooks |
| codeneym-observe | metrics hooks, usage skill, status line (CLI-installed with consent) |
| apps/cli | setup, doctor, mode, policy, audit, statusline, mcp probe, marketplace build/validate/publish, uninstall --purge |
| Distribution (decided) | **Private** source repo and private marketplace repo through P3 (installed with git auth); CLI installed from the repo or a GitHub release, **not npm**, until P4; public Apache-2.0 release at P4 |
| Docs | getting started, per-plugin pages, security model |

**Exit gate:** TESTING_STRATEGY §12 P1 gate. You use it daily for 2 weeks with no blocking issues.

## P2: Orchestration, runner, integrations, mod (≈ 10 ew)

| Track | Scope |
|---|---|
| codeneym-agents | `pr-reviewer`; 6 workflows; `orchestrate`, `team-up`; team gate hooks; `runner-jobs` monitor |
| codeneym-observe | `telemetry-setup`, `board` |
| codeneym-git | **task-to-PR** with fresh `pr-reviewer` rounds *(ref review)* |
| codeneym-observe + ui | **band** (mod), **local board**, `flow:diagnose` *(ref review)* |
| benchmarks | **agentic A/B harness** (`codeneym bench`) *(ref review)* |
| apps/runner | job spec, SDK integration with plugins + policy `canUseTool`, budgets, session store, CI mode, container image, GitHub Action recipe |
| codeneym-integrations | connect MCP + connector runtime + 4 built-in connectors, `network.hosts`, elicitation, `notify` channel (experimental flag) |
| Guard | PowerShell parser parity with Bash |
| codeneym-ui (mod) | tool.check (shared policy), panes (audit feed, agent board, policy band), agent.spawn routing; `claude plugin test` suite |
| Observability | OTel in the runner; trace correlation guide |

**Exit gate:** P2 gate; nightly runner job runs 14 days unattended within budget.

## P3: Team (≈ 10 ew)

| Track | Scope |
|---|---|
| Repo | Create private `codeneym-cloud` repo (open-core); publish `@codeneym/*` packages to npm |
| apps/server | Hono API, Drizzle/Postgres, Better Auth (SSO, orgs, RBAC), audit ingest, signed policies, shared memory, job records, Streamable HTTP MCP with OAuth |
| apps/dashboard | audit explorer, policy editor (with lint/test), runs, usage, onboarding |
| codeneym-team | team MCP, policy pull, audit upload, share-memory |
| Deploy | docker compose, Helm chart, backup/restore docs |
| Admin docs | managed settings recipes (force-enable guard, marketplace allowlist, mirror) |

**Exit gate:** P3 gate; a pilot team of ≥ 3 developers uses it for 2 weeks.

## P4: Public hardening (≈ 5 ew)

- Full surface matrix verification; accessibility theme; docs completeness; examples.
- External security review / pentest of plugins and server; fix all high/critical issues.
- Make the source and marketplace repos public (Apache-2.0); publish the CLI and `@codeneym/*` packages to npm with provenance; Anthropic directory submission (claude.ai/directory/manage),
  including the listing fields `icon`, `documentationUrl`, `supportUrl`, `privacyPolicyUrl` and
  `termsOfServiceUrl`.
- Semver and deprecation policy; support channels; telemetry opt-in review.

**Exit gate:** P4 gate; directory listing accepted.

## P5: Commercial SaaS (≈ 8 ew)

- AWS deployment (ECS Fargate, RDS, CloudFront), multi-tenant hardening, billing for **our**
  features only (BYO Claude), usage metering, SLOs and on-call, SOC 2 readiness controls, DPA and
  privacy policy, data-residency option.

**Exit gate:** P5 gate.

## Estimated complexity by module

| Module | Complexity | Notes |
|---|---|---|
| Policy engine + command parser | **High** | Security-critical; obfuscation handling; false-positive tuning |
| Guard hooks (latency + fail-safety) | High | Per-call process cost; cross-OS behaviour |
| Workflows + runner | High | Non-determinism, budgets, SDK churn |
| Memory MCP | Medium | Storage, search quality, secret filtering |
| Connectors + SSRF defences | Medium-high | Security edge cases |
| Mod (codeneym-ui) | Medium | API surface documented only through `claude-code.d.ts` |
| Server + auth + OAuth MCP | High | Multi-tenant security |
| Dashboard | Medium | Standard SPA |
| Skills / agents content | Medium | Eval-driven tuning takes iteration |
| Build / marketplace pipeline | Medium | One-time, then stable |

## Major risks and mitigations

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Fast-moving Claude Code (multiple releases weekly; 2.1.x up to .346) breaks assumptions | High | Medium-high | `engines` floor; weekly drift job (docs + e2e on latest); pin SDK; small adapters around hook I/O |
| Hook latency too high with Node | Medium | Medium | Spike S1; mod `tool.check` path; slim bundles |
| Admins block mods, channels or plugin MCP | Medium | Medium | Core never depends on them; documented degradation |
| MCP SDK v2 / protocol revision churn | Medium | Medium | `mcp-kit` adapter layer; protocol tests against two revisions |
| False positives annoy users → guard uninstalled | Medium | High | Benign corpus FP ≤ 2%; `explain-block`; `relaxed` profile; per-rule overrides at user scope |
| Experimental features (agent teams, channels, Code Mode) change or vanish | High | Low-medium | Behind feature flags; not on critical paths |
| Context bloat as skills grow | Medium | Medium | CI budget gate; merge or retire skills by eval data |
| Legal and commercial constraints | Low | High | BYO Claude; no credential handling; legal review before P5 |
| Single-maintainer bus factor | Medium | High | ADRs, docs, two-person release rule once a team exists |

## Future improvements (post-P5)
- Semantic memory with pgvector (opt-in): **evaluated in P4** against memory evals (TD-012) and
  built later only if recall < 0.8.
- Policy recommendation from audit analytics ("you approve X 50×/week; add a rule?").
- Additional connectors and an open connector registry.
- JetBrains/VS Code companion views if IDE extension APIs open up.
- Org-wide skill analytics and A/B testing of skill descriptions using evals.
- Python runner bindings once the Python Agent SDK reaches parity.
