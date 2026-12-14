# codeneym: Project Vision

> Stage 2 design deliverable 1 of 9. Status: **draft for approval**. Date: 2026-12-14.
> Working name: **codeneym** (after this repository). Rename freely before Phase 1.
> Source of truth: the official Claude Code docs (https://code.claude.com/docs/en/), re-checked
> live on 2026-12-14: the index still lists 228 pages, and 13 key pages are byte-identical to the
> Stage 1 copies. Stage 1 research is in `../research/`.

## 1. What we are building

codeneym is a **modular extension ecosystem for Claude Code**. It brings Claude Code's documented
capabilities together into one coherent, secure, production-grade platform: agents and
orchestration, memory and context, MCP tools, skills, hooks, governance, developer workflows and
observability.

It is not one giant plugin. It is a **suite of focused plugins** distributed through our own
plugin marketplace, plus a small set of supporting components:

| Layer | What it is | Needed from |
|---|---|---|
| Plugin suite | 9 focused Claude Code plugins (core, guard, **flow**, agents, dev, git, observe, integrations, ui-mod), plus `codeneym-team` in Phase 3 | Phase 1–2 |
| Local MCP servers | Bundled TypeScript MCP servers (memory, repo intelligence, integrations) that run inside the plugins | Phase 1 |
| `codeneym` CLI | Setup, doctor, policy, audit, marketplace build and validation | Phase 1 |
| Agent SDK runner | Headless multi-agent jobs for CI, scheduled and long-running work, using the same policies | Phase 2 |
| Team backend | Self-hostable API (audit, policies, shared memory, job records) with a remote MCP endpoint | Phase 3 |
| Dashboard | Web UI over the backend (audit, policy, runs, usage) | Phase 3 |
| Commercial SaaS | Hosted backend and dashboard; customers bring their own Claude Code subscription | Phase 5 |

## 2. Who it is for, and in what order

Decided with you: all four audiences, delivered in this order.

1. **Personal** (you, your projects): local-first, zero servers, fast value.
2. **Team / organisation**: shared marketplace, governance compatible with managed settings,
   shared audit and memory through the self-hostable backend.
3. **Public marketplace users**: hardened, documented, versioned, and submitted to Anthropic's
   plugin directory.
4. **Commercial**: a hosted SaaS for team features. **Bring your own Claude:** we sell only our
   own features and never proxy Claude or touch users' Claude credentials. The legal and
   compliance page bars reselling or brokering users' Claude access and collecting or storing
   their claude.ai credentials or tokens (`legal-and-compliance`).

## 3. Why

Claude Code exposes more than a dozen extension mechanisms (Stage 1, research A.25). Used ad hoc,
they become disconnected scripts with these problems:
- No shared security model: hooks, MCP servers and mods run unsandboxed with full user privileges.
- Context is wasted, because every skill description costs tokens in every session.
- Inconsistent behaviour across terminal, IDE, desktop, cloud and CI.
- No audit trail or governance a team can rely on.

codeneym gives these mechanisms **one architecture, one policy engine, one audit model and one
release process**.

## 4. Goals

1. **Maximum documented capability.** Use every officially documented extension point where it
   adds real value: skills, commands, subagents, hooks (all 36 documented events where useful),
   MCP (stdio and Streamable HTTP), LSP, monitors, output styles, themes, dynamic workflows,
   channels, mods, `userConfig`, the Agent SDK, headless mode and the GitHub Action.
2. **Security first.** Least privilege, secure defaults, defence in depth on top of Claude Code's
   own permission system. We never bypass it.
3. **Modular adoption.** Each plugin is useful on its own, and dependencies are explicit
   (`dependencies` in `plugin.json`).
4. **Lean context.** Measurable budgets for always-on context: skill listing size and
   SessionStart injection.
5. **Graceful degradation** across surfaces, and when admins block features such as mods,
   channels or plugin MCP.
6. **Production quality.** Typed, tested (unit, protocol, hook-fixture, eval, end-to-end),
   observable, versioned, reproducible builds.

## 5. Non-goals

- Recreating native features we cannot control: the permission engine, auto-mode classifier,
  compaction, session storage, built-in tools, hosted Code Review, PR Steward and Approvals
  (Stage 1 matrix, "Native-only").
- Replacing existing official plugins we can depend on or recommend (for example, the
  language-server plugins in the official marketplace).
- Our own model hosting, embeddings service or LLM gateway.
- Supporting Claude Code versions older than our `engines` floor (`>=2.1.346` at launch).

## 6. Anti-goals: failure even if it "works"

- Any path that runs commands or tools **without Claude Code's permission system seeing them**, or
  that turns on `bypassPermissions` for the user.
- Storing or transmitting users' Claude credentials, or prompt or transcript content, to our
  backend without explicit opt-in.
- A plugin whose always-on context cost makes sessions noticeably worse.
- Depending on undocumented internals (the transcript JSONL format, `~/.claude/jobs`, hook fields
  seen only in official code such as `holdsTools`).
- A security hook that silently fails open on a destructive path.

## 7. Approaches considered

| Approach | Summary | Trade-offs | Verdict |
|---|---|---|---|
| A. Single monolithic plugin | Everything in one plugin plus a CLI | Simplest install. All-or-nothing adoption; every skill description is always in context; admins can't allow only parts; one failure degrades everything | Rejected |
| **B. Modular plugin suite + monorepo** | Focused plugins in our own marketplace, shared TS packages, bundled local MCP servers, CLI, Agent SDK runner, optional self-hostable backend and dashboard | More packages to version and test. Maps one-to-one onto documented extension points, isolates failures, keeps context lean, supports the phased audiences | **Selected** (your choice) |
| C. Service-centric | Thin plugin, hosted backend doing Agent SDK orchestration and remote MCP | Central from day one, cloud-uniform. Needs hosting even for personal use, adds network latency on hot paths, and hosted runs need customers' own credentials (legal and security risk) | Rejected |

## 8. Guiding principles

1. **Docs are the contract.** Every component maps to a documented mechanism. Anything
   undocumented is either excluded or labelled experimental and guarded behind a feature check.
2. **The plugin is the product, and services are optional.** Personal use never needs a server.
3. **Enforce with hooks, inform with skills.** Guarantees come only from hooks, mods and managed
   settings, never from instructions (Stage 1, research A.1).
4. **One policy engine everywhere.** The same `@codeneym/policy` package decides in the
   PreToolUse hook, the optional mod `tool.check`, the Agent SDK runner's `canUseTool`, and the
   backend's policy distribution.
5. **Bundle everything we run.** No runtime `npm install` and no workspace links in shipped
   plugins.
6. **Fail closed on destructive paths, fail open on advisory paths.** Use `onFailure: "block"`
   (v2.1.295+) for guard hooks.
7. **Measure context.** Budgets are tested in CI.
8. **Process and craft, by mode** *(ref review)*. A disciplined lifecycle (adapted from
   superpowers) and a lean-change discipline (adapted from ponytail), with intensity set by the
   user's mode. Guard's security profile is never relaxed by a mode.
9. **Evidence over claims.** Verify before declaring done; measure the plugin against a no-plugin
   baseline (A/B benchmarks) before claiming it helps.

## 9. Success criteria (product level)

| Criterion | Target |
|---|---|
| Install to first value (personal) | `/plugin marketplace add` + install `codeneym-core` + `codeneym-guard` in under 3 minutes, `codeneym doctor` green |
| Always-on context cost | Default install (core, guard, flow, agents, dev, git): skill listing ≤ 1,800 tokens; full suite ≤ 2,400; SessionStart ≤ 900; SubagentStart ≤ 400 (measured with `/context`) |
| Guard hook overhead | PreToolUse p95 ≤ 60 ms, p99 ≤ 150 ms on a reference laptop |
| Security | 0 known bypasses of the documented permission model by codeneym components (in unmanaged setups a *third-party* mod can still override hooks: documented platform behaviour that `doctor` detects; SECURITY_ARCHITECTURE T11); 100% of destructive-pattern corpus caught; secret-scan recall ≥ 95% on the test corpus |
| Quality | `claude plugin validate` clean for all plugins; ≥ 85% line coverage on shared packages; skill-trigger evals ≥ 90% precision and recall |
| Surfaces | Documented behaviour matrix verified on CLI, VS Code, JetBrains, Desktop local, Desktop SSH, cloud sessions, GitHub Action |

## 10. Constraints we design around (from current docs)

- Plugin code (hooks, MCP and LSP servers, monitors, mods) runs **outside the sandbox** with the
  user's privileges (`plugins/security`, `sandbox-reference`).
- Plugins cannot ship settings such as permissions, env, sandbox, status line or keybindings.
  Only `userConfig`/`pluginConfigs` is documented (`plugins/manifest-reference`).
- Plugin subagents ignore `hooks`, `mcpServers`, `permissionMode` and `initialPrompt`
  (`plugins/components`).
- `${user_config.*}` is not allowed in shell-form commands (`plugins/manifest-reference`).
- `${CLAUDE_PLUGIN_ROOT}` changes on every update, while `${CLAUDE_PLUGIN_DATA}` persists.
- Plugin Node dependency installs need an npm or Bun lockfile, never pnpm, Yarn or workspace
  links (`plugins/loading`). Hence we bundle.
- claude.ai and Cowork won't install a plugin with a top-level `bin/` (`plugins/manifest-reference`).
- Cloud sessions load only plugins enabled on the claude.ai account, and stdio MCP doesn't run
  on claude.ai (`plugins/loading`, `cloud-environments`).
- Admins can lock everything: `strictPluginOnlyCustomization`, marketplace allow and block lists,
  `managed-mcp.json`, `allowManagedHooksOnly`, the mods guard (`plugins/org`, `plugins/mods/admin`).

## 10b. Reference projects

The design was refined against **obra/superpowers** and **DietrichGebert/ponytail** (both MIT).
What we adopted, adapted or rejected, and why, is in REFERENCE_PROJECTS_REVIEW.md. Adapted ideas
are credited in `NOTICE`.

## 11. Licensing (decided)

**Open-core.** Private through P3; public at P4 (TD-035). This repository holds the plugins, shared packages, CLI, runner, marketplace
tooling and docs under **Apache-2.0**, so users can audit the code Claude Code runs unsandboxed
on their machines. The team server, dashboard and SaaS deployment live in a **separate private
repository** (`codeneym-cloud`) and consume the shared packages from npm (TD-021).

## 12. Companion documents

[TECH_STACK_ANALYSIS](TECH_STACK_ANALYSIS.md) · [ARCHITECTURE](ARCHITECTURE.md) ·
[PROJECT_STRUCTURE](PROJECT_STRUCTURE.md) ·
[CAPABILITY_IMPLEMENTATION_MATRIX](CAPABILITY_IMPLEMENTATION_MATRIX.md) ·
[SECURITY_ARCHITECTURE](SECURITY_ARCHITECTURE.md) · [TESTING_STRATEGY](TESTING_STRATEGY.md) ·
[DEVELOPMENT_ROADMAP](DEVELOPMENT_ROADMAP.md) · [TECHNICAL_DECISIONS](TECHNICAL_DECISIONS.md)
