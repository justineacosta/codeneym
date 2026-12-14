# codeneym: Technical Decisions (ADR log)

> Stage 2 design deliverable 9 of 9. Status: **draft for approval**. Date: 2026-12-14.
> Format: context → decision → alternatives → consequences → sources. Status values: Proposed
> (awaiting your approval), Spike (to confirm in P0/P3), Accepted (decided with you in Stage 2
> conversation).
> Doc paths are relative to https://code.claude.com/docs/en/.

| ID | Title | Status |
|---|---|---|
| TD-001 | Modular plugin suite + monorepo (Approach B) | Accepted |
| TD-002 | Audience phasing: Personal → Team → Public → Commercial | Accepted |
| TD-003 | Bring-your-own-Claude commercial model | Accepted |
| TD-004 | Mods as an optional add-on layer | Accepted |
| TD-005 | TypeScript + Node (floor 24) for all shipped code | Proposed / Spike S1 |
| TD-006 | Bundle runtime code with esbuild; no runtime installs | Proposed |
| TD-007 | Tighten-only configuration merge | Proposed |
| TD-008 | Guard never returns `allow` (strict/standard) | Proposed |
| TD-009 | Fail closed on destructive hook paths (`onFailure:"block"`) | Proposed |
| TD-010 | MCP SDK v2 (`@modelcontextprotocol/server`/`client`) | Proposed / Spike S2 |
| TD-011 | Agent SDK (TypeScript) runner as a separate app | Proposed |
| TD-012 | No vector database at launch | Proposed |
| TD-013 | Hono + Drizzle + Postgres/SQLite + Better Auth for the backend | Proposed / Spike S3 |
| TD-014 | Tool deferral by default; `alwaysLoad` only by eval evidence | Proposed |
| TD-015 | No top-level `bin/` in plugins; separate npm CLI | Proposed |
| TD-016 | Content-free audit by default, hash-chained | Proposed |
| TD-017 | Own git marketplace with relative-path sources + version tags | Proposed |
| TD-018 | Settings changes only through consented CLI/skill flows | Proposed |
| TD-019 | Experimental features behind flags (agent teams, channels, Code Mode) | Proposed |
| TD-020 | `engines.claude-code >= 2.1.346` floor + weekly drift checks | Proposed |
| TD-021 | Open-core: public Apache-2.0 repo + private `codeneym-cloud` | Accepted |
| TD-022 | Shared state in XDG dirs, not `${CLAUDE_PLUGIN_DATA}` | Proposed |
| TD-023 | Guard has no hard dependencies | Proposed |
| TD-024 | Eval/e2e budget about $150/month with tiered cadence | Accepted |
| TD-025 | Own lifecycle plugin `codeneym-flow`, adapted from superpowers (MIT, rewritten) | Accepted |
| TD-026 | Compact router + modes (off/lite/standard/strict) | Accepted |
| TD-027 | Mode-dependent test rule | Accepted |
| TD-028 | Adopt ponytail-inspired lean discipline, review/audit format, debt, task-to-PR, band + board, A/B benchmarks | Accepted |
| TD-029 | Claude Code only (host-neutral skill text) | Accepted |
| TD-030 | Subagent context through SubagentStart | Proposed |
| TD-031 | Skill size and invocation classes | Proposed |
| TD-032 | Execution ledger + rulings + caps | Proposed |
| TD-033 | Metrics only from documented sources (no transcript parsing) | Proposed |
| TD-034 | Single-source prompt assets with drift check | Proposed |
| TD-035 | Private repos through P3; public + npm at P4 | Accepted |
| TD-036 | Review-round settlements (flow test detection, risky heuristic, user-only handoff, superpowers coexistence) | Proposed |
| TD-037 | Hook bundles exclude zod classic and pino (zod/mini + tiny logger) | Accepted (S1) |
| TD-038 | `node:sqlite` + FTS5 replaces `better-sqlite3` for local SQLite | Accepted, provisional on Node 24 CI (S4) |
| TD-040 | CI runs on Linux only (Ubuntu, Node 24 + 26); Windows/macOS verified manually before releases | Accepted |
| TD-039 | Two-tier command analysis: lexical pre-filter + `sh-syntax` | Proposed (S5; pre-filter rates and latency measured in Plan 2) |

---

### TD-001: Modular plugin suite + monorepo
- **Context:** the brief asks for maximum capability, maintainability, security and modularity,
  and to compare architectures (single plugin, components, MCP ecosystem, SDK service, CLI,
  backend, dashboard, combination).
- **Decision:** Approach B. Nine focused plugins in our own marketplace, shared packages bundled
  in, local MCP servers, CLI, Agent SDK runner, optional self-hostable backend and dashboard.
- **Alternatives:** A, a monolith (context bloat, all-or-nothing); C, service-centric (hosting for
  personal use, latency, credential and legal risk).
- **Consequences:** more release units, handled by changesets plus a single pipeline. Each plugin
  can be force-enabled or blocked by org policy on its own.
- **Sources:** `plugins`, `plugins/components`, `plugins/dependencies`, `plugins/org`; Stage 1
  research A.25.

### TD-002 / TD-003 / TD-004: Phasing, BYO Claude, optional mods
- **Decided with you in the Stage 2 conversation.** BYO Claude follows from
  `legal-and-compliance` (no reselling or brokering of users' Claude access; no collecting or
  storing users' claude.ai credentials or tokens). Mods stay optional because Team/Enterprise
  guards and `allowManagedModsOnly` can block them (`plugins/mods/admin`).

### TD-005: TypeScript + Node (floor 24)
- **Context:** mods must be JS/TS; the TS Agent SDK leads the Python one; the MCP SDK is
  TypeScript-first.
- **Decision:** TypeScript everywhere; shipped code targets Node ≥ 24.
- **Alternatives:** Python (SDK gaps, no mods), Go or Rust hooks (fast, but a second language),
  Bun-compiled binaries (fallback only).
- **Consequences:** a Node-on-PATH requirement (doctor + fail-closed); per-call process cost
  measured in Spike S1.
- **Sources:** `plugins/mods/overview`, `agent-sdk/typescript`, `agent-sdk/python`; npm
  `engines` of `@anthropic-ai/claude-agent-sdk`.

### TD-006: Bundle runtime code
- **Context:** plugin npm installs need an npm or Bun lockfile, exact registry pins, and no
  workspace, git or folder dependencies; pnpm and Yarn lockfiles are skipped (`plugins/loading`).
  `${CLAUDE_PLUGIN_ROOT}` changes per version.
- **Decision:** esbuild single-file ESM bundles for every hook, server, monitor and mod. Plugins
  ship without `package.json` or `node_modules`.
- **Consequences:** no native modules inside plugins (see TD-012, Spike S4); install is instant
  and deterministic.

### TD-007: Tighten-only configuration merge
- **Context:** repos are untrusted input; team policy must not be weakened locally.
- **Decision:** user ⊕ project ⊕ team. Deny/ask rules take the union; allowlists intersect; limits
  take the minimum. Project and team can only tighten.
- **Consequences:** a user who wants a looser rule for a specific repo must do it in user scope.
- **Sources:** `permissions#settings-precedence` (deny wins at any level, the same spirit).

### TD-008: Guard never returns `allow`
- **Context:** a hook `allow` can't override deny/ask rules anyway, and allowing from content-led
  decisions widens the injection surface.
- **Decision:** in the strict and standard profiles, guard emits only deny, ask or no decision.
  The relaxed profile may auto-allow a fixed list of read-only commands (opt-in).
- **Sources:** `permissions#extend-permissions-with-hooks`, `hooks#pretooluse-decision-control`.

### TD-009: Fail closed on destructive paths
- **Decision:** `onFailure: "block"` on guard PreToolUse for Bash, PowerShell, Write, Edit,
  NotebookEdit, WebFetch, `mcp__*` and REPL. Advisory hooks fail open.
- **Sources:** `hooks` (`onFailure`, v2.1.295+ for command and HTTP hooks).

### TD-010: MCP SDK v2
- **Context:** the Agent SDK deprecated the v1 peer dependency in favour of
  `@modelcontextprotocol/server ^2.3.0` (TS changelog 0.3.340). MCP revision 2026-07-28 is
  stateless and breaking. v2 is at 2.5.0 (npm, 2026-12-14).
- **Decision:** build on v2 through the `@codeneym/mcp-kit` adapter.
- **Spike S2** confirms the schema adapter, structured output and transport APIs.

### TD-011: Agent SDK runner as a separate app
- **Decision:** `apps/runner` owns headless, CI, scheduled and multi-repo jobs. It loads our
  plugins through the `plugins` option and applies policy through `canUseTool` + hook callbacks;
  `settingSources` is explicit. A destructive `ask` becomes deny without a human.
- **Note:** `settingSources: []` doesn't fully isolate (managed policy, `~/.claude.json`, auto
  memory still load), so multi-tenant runs use a per-job `CLAUDE_CONFIG_DIR` and
  `CLAUDE_CODE_DISABLE_AUTO_MEMORY=1` (`agent-sdk/claude-code-features`, `agent-sdk/hosting`).

### TD-012: No vector DB at launch
- **Decision:** full-text search (file index in plugins; SQLite FTS5 / Postgres in apps).
  pgvector is evaluated in P4 if recall < 0.8 on memory evals.
- **Reason:** Anthropic offers no embeddings API, so a third-party provider would be required
  (credential, privacy, cost).

### TD-013: Backend stack
- **Decision:** Hono + `@hono/zod-openapi`, Drizzle (Postgres for team/SaaS, SQLite for local),
  Better Auth (SSO, orgs, RBAC). Streamable HTTP MCP in the same process.
- **Spike S3 (P0):** MCP v2 HTTP transport on Hono. **OAuth spike (start of P3):** Better Auth as the OAuth 2.1 authorisation server
  for MCP (fallback: Keycloak/OIDC in self-host).

### TD-014: Tool deferral by default
- **Decision:** all our MCP tools are deferred by tool search, except up to 3 memory tools if
  evals show a ≥ 10-point triggering gain. Each tool's `alwaysLoad` cost is measured by the
  context budget.
- **Sources:** `mcp` (`anthropic/alwaysLoad`), `prompt-caching`.

### TD-015: No top-level `bin/`; separate CLI
- **Context:** claude.ai and Cowork won't install plugins with a top-level `bin/`
  (`plugins/manifest-reference#standard-layout`).
- **Decision:** plugin entry points live in `dist/`, invoked through `node`; user-facing commands
  come through skills and the npm-published `codeneym` CLI.

### TD-016: Content-free, hash-chained audit
- **Decision:** audit stores action metadata and redacted arguments only; a SHA-256 chain per
  session file; `codeneym audit verify`. Content capture is an explicit opt-in.

### TD-017: Own marketplace, relative paths + tags
- **Decision:** a dedicated marketplace repo holding built plugins; relative-path entries; tags
  `<plugin>--v<version>` for dependency semver resolution; `version` always set and bumped.
- **Sources:** `plugins/marketplace-reference`, `plugins/dependencies`, `plugins/loading`.

### TD-018: Consent-only settings changes
- **Context:** plugins can't ship Claude Code settings; status line and keybindings are user
  files.
- **Decision:** the `codeneym setup` / `statusline install` / `setup` skill show a diff and write
  only after confirmation. The `ConfigChange` hook audits all changes.

### TD-019: Experimental features behind flags
- **Decision:** agent teams (`CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS`), channels (research
  preview, allowlist), Code Mode, MCP-served skills: supported only behind our own feature flags,
  never on critical paths.

### TD-020: Version floor + drift checks
- **Decision:** `engines.claude-code: ">=2.1.346"` (the field needs v2.1.323+). A weekly CI job
  diffs `llms.txt` and key reference pages and runs e2e on the latest Claude Code.
- **Sources:** `plugins/manifest-reference` (engines), `changelog`.

### TD-021: Open-core licensing (decided with you)
- Plugins, packages, CLI, runner and docs are Apache-2.0 in this repo, so users can audit the
  plugin code that runs unsandboxed. Server, dashboard and SaaS IaC go in private
  `codeneym-cloud`, consuming `@codeneym/*` from npm. The `codeneym-team` client plugin stays
  public.

### TD-022: Shared state outside plugin data dirs
- **Context:** Claude Code deletes `${CLAUDE_PLUGIN_DATA}` when a plugin is uninstalled from the
  last place it's installed, unless `--keep-data` is used (`plugins/manifest-reference`,
  `plugins/cli-reference`). Several consumers (guard, mod, runner, CLI) need one policy cache.
- **Decision:** `~/.config/codeneym/` (config, effective-policy cache) and
  `~/.local/share/codeneym/` (audit, memory, metrics), honouring `XDG_*`; `%APPDATA%` /
  `%LOCALAPPDATA%` on Windows. `${CLAUDE_PLUGIN_DATA}` holds only disposable caches and logs.
- **Consequence:** `codeneym uninstall --purge` is the explicit way to delete user data.

### TD-023: Guard is standalone
- **Context:** under `allowManagedHooksOnly`, only force-enabled plugins' hooks run
  (`settings-reference`), so the minimal admin recipe should be "force-enable guard".
- **Decision:** guard has no hard dependencies; it owns policy loading and its own SessionStart
  health check. Core is optional for it.

### TD-024: Eval budget and cadence (decided with you)
- About $150/month on a dedicated key: nightly evals for changed plugins, weekly full suite, e2e
  nightly on a cheaper model tier, default model weekly and pre-release. Jobs skip rather than
  overrun.

### TD-025 to TD-029: Decided in the reference-review conversation
- **TD-025:** our own `codeneym-flow` lifecycle, built on our guard, memory, ledger and evals;
  credited in `NOTICE`. Coexistence with superpowers is defined in TD-036.
- **TD-026:** a ≤ 300-token router at SessionStart + SubagentStart; modes set by `core:mode`.
- **TD-027:** strict = full TDD; standard = test-first for risky logic; lite = on request; off.
- **TD-028:** see COMPONENT_CATALOG (`dev:lean`, `dev:review`, `dev:audit`, `dev:debt`,
  `git:task-to-pr`, band, board, `codeneym bench`).
- **TD-029:** no multi-host adapters; skills avoid Claude-only phrasing where cheap, so ports stay
  possible.

### TD-030: SubagentStart propagation
- **Context:** SessionStart context reaches only the main thread; SubagentStart can return
  `additionalContext` (`hooks#subagentstart`); plugin agents can't carry their own hooks.
- **Decision:** core injects router + mode + scoped memory into each subagent (≤ 400 tokens),
  scoped by anchored, plugin-scoped `agent_type` patterns (e.g. `^codeneym-agents:reviewer$`).

### TD-031: Skill size and invocation classes
- **Context:** compaction re-attaches the first 5,000 tokens of each skill (25,000 total);
  `disable-model-invocation` skills put no description in context (`skills`).
- **Decision:** SKILL.md ≤ 5,000 tokens with critical rules in the first 1,500; side-effecting
  commands are user-only; knowledge skills are `user-invocable: false`; description ≤ 180
  characters.

### TD-032: Execution ledger, rulings, caps
- **Decision:** a per-plan ledger in `.codeneym/runs/` (git-ignored), trusted after compaction;
  autonomous rulings logged; stops only on guard-`ask` classes; fix loop ≤ 3, PR review rounds
  ≤ 10.

### TD-033: Documented metric sources only
- **Decision:** metrics come from our hooks, the status line stdin JSON and the mod's
  `$.session.usage`. The transcript JSONL is never parsed (internal format, `sessions`).
  `flow:diagnose` may read `transcript_path` best-effort, labelled unstable.

### TD-034: Single-source prompts
- **Decision:** `packages/prompts/` is the only place the router, modes, lean ladder, finding
  format and briefs are written; the build generates copies; CI fails on drift.

### TD-035: Distribution timeline (decided with you)
- The source repo and marketplace stay private through P3 (git-auth install). The CLI is
  installed from the repo or a GitHub release. At P4 both repos go public under Apache-2.0, and
  the CLI and `@codeneym/*` packages go to npm with provenance.

### TD-036: Settlements from the second builder check
- **Flow independence:** flow has its own check-command detector; `repo.tests` is used when dev
  is installed.
- **Risky heuristic** (standard mode): a branch or loop token added to a source diff, sensitive
  path globs, or a `bugfix` task label. Deterministic, fixture-tested; false positives accepted.
- **User-only handoff:** auto skills name the command for the user to type and never duplicate
  its side effects.
- **superpowers coexistence:** plugin skills can't be hidden per skill (`skillOverrides` doesn't
  apply to plugin skills; `settings-reference`). If both plugins are enabled, the router stops
  pointing at overlapping flow skills and `doctor` recommends keeping one lifecycle plugin
  enabled. The user chooses.
- **Agent rollout:** all agents ship in P1 except `pr-reviewer` (P2).
- **PermissionDenied** fires only for auto-mode classifier denials; guard audits its own denials
  in PreToolUse.

### P0 spike outcomes (2026-12-15; reports in `design/spikes/`)
- **TD-005 (Node hooks): stands provisionally** (thin 3 ms margin, one OS), with TD-037. Windows p95 for a policy-shaped hook: 56.8 ms with
  zod/mini (34 KB bundle) vs 94.6 ms with full zod and pino (918 KB). Bare Node startup is about
  47 ms p95. The fallback ladder (mod hot path, Bun binaries) is not needed.
- **TD-010 (MCP SDK v2): stands.** The recipe is confirmed in a client test and inside Claude
  Code 2.1.346 (`McpServer`, `registerTool(z.object)`, `serveStdio(factory)`). The negotiated
  protocol revision is checked in Plan 3.
- **TD-013 (Hono): stands.** The SDK's web-standard Streamable HTTP transport mounts on Hono 5
  with no bridging, and `localhostHostValidation()` rejects foreign Host headers. Claude Code
  connected and called a tool over HTTP.
- **TD-037: hook bundles must not contain zod classic or pino.** Hot-path hooks use `zod/mini`
  plus a tiny redacting NDJSON writer; a CI gate fails any hook bundle over 100 KB (excluding
  shipped `.wasm` assets).
- **TD-038: `node:sqlite` (built in) + FTS5** for the memory server and all local SQLite. Search
  p95 is 4.3 ms over 10k entries, with no lost writes across two concurrent writers. Removes the
  only native dependency (`better-sqlite3`). Provisional until the Node 24 CI run.
- **TD-039: two-tier command analysis.** A ~1 ms lexical pre-filter forwards risky or opaque
  commands to `sh-syntax`, about 115 ms cold, used only for those. Every structural parser saw
  60/60 destructive commands once "opaque program word → ask" is a policy rule. The pre-filter is
  gated at 100% routing of the destructive corpus.
- **Platform checks (Task 8):** `engines` and `optionalDependencies` work (TD-036's caution can be
  dropped); uninstall deletes `${CLAUDE_PLUGIN_DATA}` unless `--keep-data` (TD-022 confirmed);
  `defaultEnabled:false` also applies to `--plugin-dir`; `claude plugin validate` additionally
  wants `author`, `network.hosts` and, for the directory, a README (≥ 40 words) and an icon.

### TD-040: Linux-only CI (decided with you, 2026-12-15)
- `ci.yml`, `spikes.yml` and `smoke.yml` run on `ubuntu-latest` only, with Node 24 and 26. The
  Windows spaced-path smoke job was removed.
- **Consequence:** Windows-specific behaviour (exec-form paths with spaces, Git Bash/PowerShell
  hook spawning, broken-PATH startup, hook latency) and macOS behaviour are verified manually on
  a developer machine before each release, as part of the surface matrix (TESTING_STRATEGY §1).
  S1's Windows numbers stay the latency reference; Linux numbers come from `spikes.yml`.

### Note on status
TD-005 to TD-020, TD-022, TD-023, TD-030 to TD-034 and TD-036 are **Proposed**. Approving this document set accepts them,
except the Spike items, which P0 confirms or revises.

## Open questions for later phases
1. Exact MCP SDK v2 APIs (S2) and Hono transport integration (S3).
2. Whether `node:sqlite` is production-ready on the Node 24 floor (S4).
3. The bash parser library choice (S5).
4. Better Auth suitability as the MCP OAuth authorisation server (S3).
5. Which plugin components run in claude.ai cloud sessions: verify empirically in P4 (docs
   partly silent; Stage 1 research Part D).
