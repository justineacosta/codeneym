# codeneym: Technology Stack Analysis

> Stage 2 design deliverable 2 of 9. Status: **finalized for approval** (refined after the
> reference review). Date: 2026-12-14.
> Library versions were checked on the npm registry on 2026-12-14 (`npm view <pkg> version`).
> Claude Code facts were checked against the live docs the same day. No benchmark numbers here
> are measured; any performance target is a requirement to verify in the Phase 0 spikes.

## 1. Definitive stack (summary)

| Area | Choice | Version (2026-12-14) | Alternative kept on file |
|---|---|---|---|
| Language | **TypeScript** (strict, ESM only) | `typescript` 7.0.2 | none |
| Runtime (shipped code) | **Node.js**, runtime floor **24 LTS**, developed on 26 | dev machine `node` v26.7.0 | Bun (only if the Phase 0 latency spike fails) |
| Package manager (dev) | **pnpm** workspaces | 12.29.0 | npm workspaces |
| Monorepo task runner | **Turborepo** | 2.11.14 | Nx |
| Bundler for shipped runtime | **esbuild** (single-file ESM bundles) | 0.28.2 | tsdown 0.23.10 |
| Type checking | `tsc --noEmit` per package | 7.0.2 | none |
| Lint and format | **Biome** | 2.6.11 | ESLint 10.17 + Prettier |
| Dead code and dependency hygiene | **Knip** | 6.56.0 | none |
| Validation | **Zod 4** | 4.6.7 | Ajv 8.20 (for raw JSON Schema checks) |
| MCP servers and clients | **MCP TypeScript SDK v2**: `@modelcontextprotocol/server`, `@modelcontextprotocol/client` (S2/S3 verified) | 2.5.0 | v1 `@modelcontextprotocol/sdk` 1.32.2 (deprecated by the Agent SDK) |
| Command parsing (guard) | Own lexical pre-filter + **`sh-syntax`** (WASM of mvdan/sh) for risky commands (S5, TD-039) | 0.8.7 | none |
| Hook-path validation | **`zod/mini`** (no zod classic, no pino in hook bundles; S1, TD-037) | zod 4.6.7 | hand-written checks |
| Agent orchestration | **Claude Agent SDK (TypeScript)** `@anthropic-ai/claude-agent-sdk` | 0.3.346 (in step with Claude Code 2.1.346) | Python SDK (rejected, see §4.6) |
| CLI framework | **commander** + **@clack/prompts** | 15.1.0 / 1.9.0 | oclif |
| Backend HTTP | **Hono** on `@hono/node-server`, OpenAPI through `@hono/zod-openapi` | 5.0.3 / 2.1.11 / 1.6.4 | Fastify 5.12.9 |
| ORM and migrations | **Drizzle ORM + drizzle-kit** | 0.45.4 / 0.31.11 | Kysely |
| Database (local and personal) | **SQLite** via built-in **`node:sqlite`** + FTS5 (S4, TD-038) | Node ≥ 24 | `better-sqlite3` 13.2.0 (fallback if Drizzle or Node 24 needs it) |
| Database (team and SaaS) | **PostgreSQL** (≥ 16) with `pg` | 8.23.1 | none |
| Vector store | **None at launch.** SQLite FTS5 / Postgres full-text search | n/a | pgvector, opt-in later (§4.10) |
| Backend auth | **Better Auth** (sessions, orgs, OIDC SSO) | 1.7.30 | Auth.js, Keycloak |
| Local secrets (CLI, runner) | **OS keychain** through `@napi-rs/keyring` | 2.1.2 | `keytar` 7.9.0 (no release since 2022) |
| Plugin secrets | **Claude Code credential store** through `userConfig.sensitive` (native) | n/a | none |
| Logging | **pino** (JSON lines) | 10.4.0 | none |
| Telemetry | **OpenTelemetry**: `@opentelemetry/api`, `sdk-node`, OTLP HTTP exporter | 1.10.0 / 0.302.0 | none |
| Retry and concurrency | **p-retry**, **p-limit** | 9.0.0 / 7.3.3 | bottleneck 2.19.5 |
| Subprocess | **execa** (argument arrays, never a shell) | 10.2.1 | `node:child_process` |
| Unit and integration tests | **Vitest** | 5.1.2 | none |
| Property and fuzz tests | **fast-check** | 4.11.0 | none |
| HTTP mocking | **MSW** | 3.0.10 | nock |
| Browser end-to-end (dashboard) | **Playwright** | 1.66.0 | none |
| Claude Code plugin QA | `claude plugin validate` / `test` / `eval`, headless `claude -p` | Claude Code ≥ 2.1.346 | none |
| Dashboard | **React 19 + Vite 8 + TanStack Router/Query** | 19.3.1 / 8.4.2 / 1.171.0 / 5.108.7 | none |
| Docs site | **Astro Starlight** | 0.43.3 (Astro 7.5.1) | TypeDoc 0.28.20 for API reference only |
| Versioning and changelogs | **Changesets** | 3.2.0 | none |
| Git hooks (repo) | **Lefthook** | 2.3.3 | none |
| CI/CD | **GitHub Actions**, including `anthropics/claude-code-action` for agent jobs | n/a | GitLab CI (documented by Claude Code) |
| Containers | Docker image (distroless Node), published to GHCR | n/a | none |
| Deployment | Self-host: Docker Compose / Helm. SaaS (Phase 5): AWS ECS Fargate + RDS Postgres | n/a | Fly.io |
| Plugin distribution | Our own **git marketplace** (`.claude-plugin/marketplace.json`), then Anthropic directory submission | n/a | npm-source marketplace entries |

## 2. Selection criteria

Each choice was weighed against your priorities, in order: capability, security,
maintainability, modularity, performance, compatibility with official extension points. A
technology must also:
1. Interoperate cleanly with an official Claude Code mechanism.
2. Keep the shipped artifacts self-contained.
3. Have an active maintainer base.
4. Not drag in services we don't need.

## 3. The decisive constraint: what Claude Code runs on the user's machine

Our hooks, MCP servers, monitors and mods are executed **by Claude Code on the user's machine**:

- Hooks run as `command` processes (exec form with `args` preferred), `http` calls, `mcp_tool`
  calls, `prompt` or `agent` evaluations (`hooks`).
- MCP servers run as stdio child processes or remote HTTP endpoints (`mcp`).
- Mods run **inside** the Claude Code process as one JS/TS module (`plugins/mods/overview`).
- Plugin npm dependencies install only with an npm or Bun lockfile, registry-pinned, with no
  workspace or git dependencies (`plugins/loading`).

So the shipped code must be JavaScript/TypeScript that runs with no install step. That rules in
**TypeScript bundled to single-file ESM with esbuild** and rules out pnpm-workspace links at
runtime.

## 4. Area-by-area analysis

### 4.1 Language: TypeScript

- **Why:** first-class in every relevant official SDK. The Agent SDK's TypeScript edition is
  ahead of Python (34 vs 10 hook events, plus `applyFlagSettings`, `reloadPlugins`,
  `setMcpServers`; Stage 1 research A.15). The MCP SDK v2 is TypeScript-first. Mods are written
  only in JS/TS. One language covers plugins, MCP, SDK runner, CLI, backend and dashboard.
- **Advantages:** shared types and Zod schemas end to end; one toolchain.
- **Disadvantages:** Node startup cost for short-lived hook processes (see §4.2); fewer native
  security tools than Go or Rust.
- **Compatibility:** maximal. Mods require it.
- **Maintenance:** strict mode, ESM only, and project references keep a large codebase tractable.
- **Rejected:** Python (Agent SDK lags, can't write mods); Go or Rust (fast hooks, but a second
  language; can't do mods or the SDK).

### 4.2 Runtime: Node.js (floor 24 LTS)

> **S1 result (2026-12-15):** Node exec-form hooks meet p95 ≤ 60 ms on Windows *only* when
> the bundle is slim (zod/mini, no pino): 56.8 ms vs 94.6 ms. See `design/spikes/S1-hook-latency.md`
> and TD-037.

- **Why:** the Agent SDK declares `engines.node >= 18.14.0` (npm metadata). Bundles targeting
  Node 24 run anywhere Claude Code users typically have Node. Node 24 is supported well past
  Node 22's end of life.
- **Advantages:** universal; the doctor can check `node --version`.
- **Disadvantages:** **Node is not guaranteed to be on PATH**, because Claude Code's native
  installer doesn't require it. Mitigations: `codeneym doctor`, a SessionStart check that
  reports a missing runtime once, and fail-closed guard semantics (see SECURITY_ARCHITECTURE §6).
- **Latency:** a hook spawns a fresh process on every tool call. Phase 0 includes a **latency
  spike** to measure cold-start p95 of the bundled guard hook against the 60 ms target. If it
  fails: (1) slim the bundle; (2) move hot-path checks into the optional mod's `tool.check`
  (in-process); (3) only then consider Bun-compiled binaries shipped outside `bin/` (bigger
  downloads, per-OS builds).
- **Rejected as primary:** Bun or Deno runtime (users would need to install them).

### 4.3 Package management and monorepo: pnpm + Turborepo

- **pnpm workspaces** give strict, fast, disk-efficient dependency isolation during development.
  Shipped plugins contain bundled JS only, so the restriction that installs need npm or Bun
  lockfiles never applies.
- **Turborepo** caches build, test and lint per package, and tasks follow the package graph.
- **Alternatives:** npm workspaces (slower, looser hoisting); Nx (more powerful, much heavier
  configuration).
- **Maintenance:** two well-supported tools; the remote cache is optional.

### 4.4 Build: esbuild + tsc

- **esbuild** produces single-file ESM bundles per entry point (each hook, MCP server, monitor,
  mod, CLI and runner), with `platform: node`, `target: node24` and tree-shaking. A small
  `scripts/build-plugins.ts` assembles plugin directories.
- **tsc --noEmit** type-checks, since esbuild doesn't.
- **Alternatives:** tsdown (Rolldown-based, nicer library DX, pre-1.0); tsup (largely
  superseded).
- **Risk:** native modules such as `better-sqlite3` can't be bundled. They are confined to the
  CLI, runner and backend, never to plugin runtime code (see §4.9).

### 4.5 MCP: TypeScript SDK v2

- **Why:** the Agent SDK changelog (0.3.340) deprecates the v1 peer dependency
  `@modelcontextprotocol/sdk` in favour of `@modelcontextprotocol/server ^2.3.0`, and MCP spec
  revision **2026-07-28** (stateless; per-request `_meta`, `server/discover`, Multi Round-Trip
  Requests) is supported by Claude Code's newer MCP runtime (Stage 1, research A.26). v2 2.5.0
  is current.
- **Advantages:** current protocol, aligned with the Agent SDK, Streamable HTTP and stdio
  transports.
- **Disadvantages:** v2 is a breaking line, so its exact schema adapter (Standard Schema / Zod 4)
  and HTTP transport integration with Hono must be confirmed in the **Phase 0 MCP spike**.
- **Our layer:** `@codeneym/mcp-kit` wraps the SDK with our conventions: tool annotations
  (`readOnlyHint`, `idempotentHint`, `destructiveHint`), `_meta` hints
  (`anthropic/maxResultSizeChars`, `anthropic/alwaysLoad` sparingly), structured errors, audit,
  rate limits.

### 4.6 Agent SDK: TypeScript

- **Use:** the runner (`apps/runner`) for headless, CI, scheduled and multi-repo jobs. It reuses
  our plugins through `plugins: [{ type: "local", path }]`, our policy through `canUseTool` and
  hook callbacks, and explicit `settingSources`.
- **Why not Python:** the gaps are listed above, and its `env` merges where TypeScript replaces
  it, so behaviour differs.
- **Maintenance:** the SDK version moves with Claude Code releases. Pin it exactly, and set
  Renovate to update in lockstep with our `engines` floor.

### 4.7 Validation: Zod 4

- The Agent SDK's `tool()` uses Zod schemas. Zod is the TypeScript ecosystem default with static
  inference. We use Zod 4 at every trust boundary: hook stdin, MCP tool inputs and outputs,
  config files, HTTP APIs, runner job specs.
- **Ajv** is kept for one job: validating raw JSON Schema (MCP tool schemas must be valid draft
  2020-12 JSON Schema, or the tool is silently dropped; `errors`).

### 4.8 Backend: Hono

- **Why:** Web-standard Request/Response, small, fast. It runs on Node, Bun, Deno and edge,
  keeping the SaaS hosting options open. `@hono/zod-openapi` generates an OpenAPI 3.1 spec from
  the same Zod schemas.
- **Alternative:** Fastify (mature plugin ecosystem and schema compilation). It would be
  preferable if we needed its plugin ecosystem; we don't.
- **The MCP endpoint** (team memory, policies, audit query) is served from the same process over
  Streamable HTTP. How it integrates with Hono is a Phase 0 spike item.

### 4.9 Database: SQLite (local) and PostgreSQL (team and SaaS) through Drizzle

> **S4 result (2026-12-15):** built-in `node:sqlite` with FTS5 replaces `better-sqlite3`
> (search p95 4.3 ms, safe concurrent writers via WAL, no native module). See
> `design/spikes/S4-storage.md` and TD-038.

- **Personal mode** needs no server, so the CLI, runner and optional local backend use SQLite
  files in the user's data directory. **Plugin MCP servers avoid native modules**: the memory
  server stores data in JSON/NDJSON files under `~/.local/share/codeneym/memory/` (not
  `${CLAUDE_PLUGIN_DATA}`, which is deleted on uninstall), with an in-process
  index. A Phase 0 spike checks whether `node:sqlite` (built into Node) is stable enough on the
  Node 24 floor to replace that.
- **Team and SaaS** use Postgres: multi-tenant, row-level security, mature operations.
- **Drizzle** offers one schema definition for both dialects, SQL-first, light, with typed
  migrations through drizzle-kit. The alternative, Kysely, is excellent but has no
  schema-to-migration tooling.

### 4.10 Vector database: not at launch (evaluated in P4)

- Anthropic provides no embeddings endpoint, so semantic memory search would need a third-party
  embedding provider: another credential, another data flow, another privacy review. Full-text
  search (SQLite FTS5 / Postgres `tsvector`) plus Claude's own reasoning over retrieved
  candidates covers the memory use cases.
- **Re-evaluate in Phase 4** with pgvector (in Postgres, no new service), opt-in per org, if
  recall metrics show full-text search isn't enough.

### 4.11 Authentication and authorisation

- **Backend and dashboard:** Better Auth (email, OIDC/SAML SSO through plugins, organisations,
  API keys). Self-hostable, TypeScript-native, Drizzle adapter.
- **Runner and CLI to backend:** scoped API tokens (org, project, scopes) stored in the OS
  keychain.
- **MCP remote endpoint:** the MCP spec requires OAuth 2.1 for HTTP authorization. Better Auth's
  suitability as the authorization server is a **Phase 3 spike**; the fallback is a dedicated
  OIDC provider such as Keycloak in self-host deployments.
- **Claude auth is never handled by us:** users sign in to Claude Code themselves; CI uses the
  documented long-lived OAuth token or an API key in the CI's own secrets.

### 4.12 Logging and observability

- **pino** JSON lines to `${CLAUDE_PLUGIN_DATA}/logs/` (rotated) for plugin processes; stdout for
  services.
- **OpenTelemetry** in the runner and backend (traces, metrics); `TRACEPARENT` propagation into
  the Claude Code CLI and Bash commands is documented for the Agent SDK (`agent-sdk/observability`).
- **Claude Code's native OTel** (`CLAUDE_CODE_ENABLE_TELEMETRY`, `OTEL_*`) covers session
  metrics. Our docs show how to point both at the same collector. OTEL variables aren't passed
  to hook or MCP subprocesses (`monitoring-usage`), so our components configure their own
  exporters from `userConfig`.

### 4.13 Testing

Vitest (unit and integration), fast-check (property-based tests for the policy parser and
secret scanner), MSW (external API mocking), the MCP client SDK in-memory and stdio transports
(protocol tests), `claude plugin validate`, `claude plugin test` (mods), `claude plugin eval`
(skill triggering), headless `claude -p --output-format stream-json` (end-to-end), Playwright
(dashboard). Details are in TESTING_STRATEGY.

### 4.14 Docs, CI/CD, packaging and distribution

- **Starlight** builds a fast static docs site from Markdown (shared with the skills' reference
  files); TypeDoc covers the package API reference.
- **GitHub Actions** for CI and release. `anthropics/claude-code-action` installs our marketplace
  and plugins (`plugin_marketplaces`, `plugins` inputs) for agent-driven CI jobs.
- **Changesets** version each plugin independently. The computed plugin version comes from the
  manifest `version` first (`plugins/loading`), so we always set `version` and bump it on every
  release.
- **Distribution:** the build writes `dist/marketplace/`, which is pushed to a dedicated
  marketplace repository. Entries use relative-path sources (plugins live in that repository),
  and every release also creates tags `<plugin>--v<version>`, the format dependency semver
  resolution expects (`plugins/dependencies`, `plugins/marketplace-reference`).
- **Images:** a multi-arch Docker image for the backend and runner on GHCR, signed with
  Sigstore cosign, with an SBOM.

### 4.15 Deployment platform

- **Self-host (Phase 3):** Docker Compose (backend + Postgres + static dashboard) and a Helm chart.
- **SaaS (Phase 5):** AWS ECS Fargate + RDS Postgres + CloudFront. Chosen for enterprise buyer
  expectations (VPC, data-residency regions, SOC 2-ready controls). Fly.io is simpler and would
  do for an MVP; the container image keeps us portable.

## 4.16 Additions from the reference review (no new runtime dependencies)

| Need | Choice | Why |
|---|---|---|
| Agentic A/B benchmark harness | Our own TypeScript harness in `@codeneym/test-kit` driving headless `claude -p --output-format stream-json` | ponytail uses Python + promptfoo; we stay single-language. stream-json already gives tokens, cost and tool calls |
| Local board UI | Static page built with **Vite** (already in the stack), vanilla TypeScript + a small charting module chosen in P2; served by the CLI on 127.0.0.1 | No React needed locally; the dashboard (P3) remains React |
| Codebase map for SessionStart | Regex index over `git ls-files` with a character budget (ponytail's approach); tree-sitter considered later | Zero native dependencies; fast; bundle-friendly |
| Prompt single-sourcing | Markdown sources + build-time generation + drift check | No templating dependency beyond the build script |
| Windows hook robustness | Exec-form `node` + tests on a Windows runner (Git Bash and PowerShell) | superpowers documents Windows and PATH pitfalls in startup hooks |

The stack table in §1 is otherwise **unchanged and final** for P0–P1. Spikes S1–S5 may revise
TD-005/010/013 only.

## 5. What we deliberately don't use

| Not used | Why |
|---|---|
| A message queue (Kafka, Redis queues) | Job volume fits Postgres-backed queues (`SKIP LOCKED`); avoid extra services |
| Redis | No cache that SQLite or Postgres plus in-process LRU can't serve, until load says otherwise |
| GraphQL | REST + OpenAPI is simpler for CLI, runner and dashboard clients |
| Kubernetes for personal or team | Compose suffices; Helm is optional for orgs that want it |
| LangChain or other agent frameworks | The Agent SDK is the official runtime; a second abstraction adds risk |

## 6. Version and compatibility policy

- `engines: { "claude-code": ">=2.1.346" }` in every plugin manifest (requires v2.1.323+ to read;
  `plugins/manifest-reference`).
- The Agent SDK and MCP SDK are pinned exactly and updated by Renovate PRs that must pass the
  full end-to-end suite.
- Each quarter, re-check the Claude Code changelog for deprecations that affect us (Stage 1
  changelog notes, section 3).
