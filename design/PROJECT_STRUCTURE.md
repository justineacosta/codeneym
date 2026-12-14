# codeneym: Project Structure

> Stage 2 design deliverable 4 of 9. Status: **draft for approval**. Date: 2026-12-14.
> One pnpm + Turborepo monorepo (this repository). Shipped plugins are **build outputs**: source
> lives in `plugins/<name>/` and `packages/`, and the build writes self-contained plugin
> directories to `dist/marketplace/`.

## 1. Full file tree

```text
codeneym/
├── .claude/                              # Settings for developing THIS repo with Claude Code (not shipped)
│   ├── settings.json                     # project permissions/sandbox for contributors
│   └── skills/                           # repo-maintenance skills (release, new-plugin scaffolder)
├── .github/
│   ├── workflows/
│   │   ├── ci.yml                        # lint, typecheck, unit/integration, build, plugin validate
│   │   ├── e2e.yml                       # headless claude -p end-to-end (nightly + label-triggered)
│   │   ├── evals.yml                     # claude plugin eval for skill triggering (nightly)
│   │   ├── security.yml                  # dependency audit, SAST, secret scan, injection corpus
│   │   ├── release.yml                   # changesets → build → tag → marketplace publish → images
│   │   └── docs.yml                      # Starlight build + deploy
│   ├── CODEOWNERS
│   └── renovate.json                     # pinned SDK updates in lockstep with engines floor
├── docs/                                 # Starlight docs site (user + admin + developer guides)
│   ├── astro.config.mjs
│   └── src/content/docs/
│       ├── getting-started/              # install, first run, doctor
│       ├── plugins/                      # one page per plugin (skills, hooks, config)
│       ├── security/                     # threat model, policy reference, audit
│       ├── admin/                        # managed-settings recipes, marketplace mirroring
│       ├── runner/                       # job spec reference, CI recipes
│       ├── server/                       # self-host guide, API reference (OpenAPI)
│       └── contributing/                 # architecture, ADRs, testing
├── design/                               # these Stage 2 design documents (ADRs live here too)
├── research/                             # Stage 1 research (read-only reference)
│
├── packages/                             # Shared libraries, bundled into consumers
│   ├── shared/                           # types, Zod schemas (hook I/O, config), CodeneymError, error catalogue
│   │   └── src/{schemas,errors,ids}/
│   ├── hook-kit/                         # stdin→validate→handle→stdout/exit-code runtime, fail-mode wrapper, timeouts
│   ├── policy/                           # pure policy engine: rule DSL, bash command parser, path/host/MCP matchers
│   │   ├── src/{parse,match,decide,explain}/
│   │   └── policies/                     # built-in profiles: strict.json, standard.json, relaxed.json
│   ├── secrets/                          # detectors (prefix/regex/entropy), redaction, env allowlisting
│   ├── injection/                        # untrusted-content heuristics, provenance tags, warning templates
│   ├── audit/                            # hash-chained NDJSON writer, rotation, verify, spool/upload client
│   ├── config/                           # load/merge user+project+team config (tighten-only), JSON Schemas
│   ├── mcp-kit/                          # MCP SDK v2 server helpers: annotations, _meta, errors, limits, audit
│   ├── connectors/                       # connector spec (YAML) + HTTP runtime (auth, retry, rate limit, breaker)
│   ├── telemetry/                        # pino factory with redaction, OTel bootstrap, metric names
│   ├── prompts/                          # (ref review) single-source prompt assets: router.md, modes/, lean.md,
│   │                                     # finding-format.md, briefs/{implementer,task-review,final-review,pr-review,plan-check}.md
│   └── test-kit/                         # hook fixtures runner, fake MCP client, claude -p harness, corpora loaders
│
├── plugins/                              # Plugin SOURCE (one dir per shipped plugin; see COMPONENT_CATALOG)
│   ├── codeneym-core/
│   │   ├── .claude-plugin/plugin.json    # name, version, engines, userConfig, mcpServers
│   │   ├── skills/{mode,remember,recall,handoff,context-budget,setup,doctor}/SKILL.md
│   │   ├── hooks/hooks.json              # SessionStart, SubagentStart, PreCompact, PostCompact, InstructionsLoaded
│   │   ├── output-styles/codeneym-focused.md
│   │   ├── src/hooks/{session-start,subagent-start,pre-compact,post-compact,instructions-loaded}.ts
│   │   ├── src/map/                      # budgeted codebase map for SessionStart (regex index, cached)
│   │   ├── src/mcp/memory/               # memory MCP server (store, index, tools, resources)
│   │   └── evals/
│   ├── codeneym-guard/
│   │   ├── .claude-plugin/plugin.json    # no dependencies (standalone)
│   │   ├── skills/{explain-block,policy,audit-log}/SKILL.md
│   │   ├── hooks/hooks.json              # PreToolUse(onFailure:block), PermissionRequest, PermissionDenied,
│   │   │                                 # PostToolUse, PostToolUseFailure, UserPromptSubmit, PreSkillShellCommand,
│   │   │                                 # ConfigChange, Elicitation, SessionStart, SessionEnd
│   │   ├── src/hooks/*.ts
│   │   ├── fixtures/                     # golden hook-event JSON in/out cases
│   │   └── evals/
│   ├── codeneym-flow/                    # (ref review) development lifecycle
│   │   ├── .claude-plugin/plugin.json    # dependencies: codeneym-core, codeneym-agents
│   │   ├── skills/{brainstorm,write-plan,worktree,build,tdd,debug,verify,
│   │   │          request-review,receive-review,finish,parallel,diagnose}/SKILL.md
│   │   ├── skills/build/references/      # ledger format, fix loop, final review, resuming after compaction
│   │   ├── skills/brainstorm/references/ # design doc template, builder check brief
│   │   ├── hooks/hooks.json              # PostToolUse (change tracking), Stop (verify gate)
│   │   ├── src/{hooks,ledger,briefs}/    # ledger + brief generators called by skills via node
│   │   ├── evals/
│   │   └── pressure/                     # pressure scenarios for discipline skills (tdd, verify, build)
│   ├── codeneym-agents/
│   │   ├── .claude-plugin/plugin.json
│   │   ├── agents/{architect,planner,plan-checker,implementer,test-engineer,debugger,
│   │   │          task-reviewer,final-reviewer,reviewer,pr-reviewer,security-auditor,
│   │   │          doc-writer,researcher,release-manager}.md
│   │   ├── workflows/{feature,review-fanout,bug-hunt,release-audit,docs-sync,audit-fanout}.js
│   │   ├── skills/{delegate,orchestrate,team-up}/SKILL.md
│   │   ├── hooks/hooks.json              # SubagentStart/Stop, TaskCreated/Completed, TeammateIdle
│   │   ├── monitors/monitors.json        # runner-jobs (on-skill-invoke:orchestrate)
│   │   ├── src/hooks/*.ts
│   │   └── evals/
│   ├── codeneym-dev/
│   │   ├── .claude-plugin/plugin.json    # optionalDependencies (verify in P0): official LSP plugins
│   │   ├── skills/{lean,scaffold,refactor,test,review,audit,debt,document,explain,perf,troubleshoot}/SKILL.md
│   │   ├── monitors/monitors.json        # test-watch (on-skill-invoke:test)
│   │   ├── src/{mcp/repo,monitors/test-watch,debt}/
│   │   ├── evals/
│   │   └── pressure/                     # pressure scenarios for lean discipline
│   ├── codeneym-git/
│   │   ├── .claude-plugin/plugin.json    # dependencies: core, dev, agents, flow
│   │   ├── skills/{commit,branch,pr,review-pr,task-to-pr,release,changelog,ci-setup,ci-fix,resolve-conflicts}/SKILL.md
│   │   ├── skills/task-to-pr/references/ # GitHub review/thread API recipes, round protocol
│   │   ├── skills/ci-setup/templates/    # GitHub Actions / GitLab CI templates the skill renders
│   │   ├── monitors/monitors.json        # ci-status (on-skill-invoke:ci-fix)
│   │   ├── src/{monitors/ci-status,pr}/  # PR thread collector (gh graphql), round bookkeeping
│   │   └── evals/
│   ├── codeneym-observe/
│   │   ├── .claude-plugin/plugin.json
│   │   ├── skills/{usage,board,statusline-setup,telemetry-setup}/SKILL.md
│   │   ├── hooks/hooks.json              # async metrics hooks
│   │   └── src/{hooks,statusline}/       # statusline.ts also appends cost/context rows to metrics
│   ├── codeneym-integrations/
│   │   ├── .claude-plugin/plugin.json    # network.hosts, userConfig (sensitive tokens), channels
│   │   ├── skills/{integrate,connector-new}/SKILL.md
│   │   ├── connectors/                   # built-in connector specs (YAML): github-rest, jira, slack-webhook, http-generic
│   │   └── src/mcp/{connect,notify-channel}/
│   ├── codeneym-ui/                      # mod plugin (optional)
│   │   ├── .claude-plugin/plugin.json    # types: ./dist/codeneym-ui.d.ts
│   │   ├── hooks/hooks.json              # { "modules": ["./dist/mod.mjs"] }
│   │   ├── src/mod/{index,band,panes,tool-check,agent-spawn}.ts
│   │   └── tests/                        # claude plugin test cases
│   └── codeneym-team/                    # Phase 3 client (public)
│       ├── .claude-plugin/plugin.json    # mcpServers: team (http, OAuth)
│       ├── skills/{team-status,share-memory}/SKILL.md
│       ├── hooks/hooks.json              # SessionStart (policy pull), SessionEnd (audit upload)
│       └── src/hooks/*.ts
│
├── apps/
│   ├── cli/                              # `codeneym` CLI (published to npm; NOT inside plugins)
│   │   ├── src/commands/{setup,doctor,mode,policy,audit,statusline,marketplace,mcp,board,bench,runner,login,uninstall}.ts
│   │   └── src/board/                    # local board: static page (Vite build) served on 127.0.0.1 with a token
│   ├── runner/                           # Agent SDK orchestration service
│   │   ├── src/{jobs,spec,permissions,hooks,session-store,budget,modes}/
│   │   ├── jobs/examples/                # nightly-review.yaml, dependency-audit.yaml, multi-repo-refactor.yaml
│   │   └── Dockerfile
│   └── (server and dashboard live in the private repo codeneym-cloud; see §5)
│
├── marketplace/
│   └── marketplace.template.json         # source for generated .claude-plugin/marketplace.json
├── deploy/
│   └── runner/                           # runner container compose/k8s examples (public)
├── scripts/
│   ├── build-plugins.ts                  # esbuild bundles → assemble dist/marketplace/<plugin>/
│   ├── check-plugin-contract.ts          # name lengths ≤128, schema draft-2020-12, no bin/, exec-form hooks, budgets
│   ├── measure-context.ts                # skill listing + SessionStart/SubagentStart token budget check
│   ├── check-prompt-copies.ts            # (ref review) generated prompt copies match packages/prompts sources
│   ├── check-skill-size.ts               # (ref review) SKILL.md ≤ 5,000 tokens, critical rules in first 1,500; no dev files in skills
│   └── publish-marketplace.ts            # push dist/marketplace to release branch, tag <plugin>--v<version>
├── tests/
│   ├── e2e/                              # headless claude -p scenarios (stream-json assertions)
│   ├── security/                         # injection corpus, destructive-command corpus, secret corpus
│   ├── triggers/                         # (ref review) explicit + multi-turn skill-request scenarios (incl. cheap-model run)
│   ├── platform/                         # (ref review) Windows/Git Bash hook invocation, broken-PATH startup, UTF-8 stdin, atomic writes
│   └── perf/                             # hook latency, MCP latency benchmarks
├── benchmarks/                           # (ref review) agentic A/B harness: with vs without codeneym
│   ├── tasks/                            # task specs + fixture repos + hidden checks
│   ├── arms/                             # baseline (no plugins), codeneym default install, codeneym strict
│   └── results/                          # dated result reports (committed)
├── dist/                                 # build output (gitignored)
│   └── marketplace/{.claude-plugin/marketplace.json, codeneym-*/...}
├── biome.json · knip.json · lefthook.yml · turbo.json · tsconfig.base.json
├── pnpm-workspace.yaml · package.json
├── CLAUDE.md                             # contributor instructions for Claude Code in this repo
├── SECURITY.md · LICENSE · NOTICE · README.md   # NOTICE credits adapted ideas (superpowers, ponytail; MIT)
└── .changeset/
```

## 2. Shipped plugin layout (build output)

What a user's Claude Code actually installs, for example `dist/marketplace/codeneym-guard/`:

```text
codeneym-guard/
├── .claude-plugin/plugin.json        # version set, engines >=2.1.346, no dependencies (TD-023)
├── skills/{policy,audit-log,explain-block}/SKILL.md
├── hooks/hooks.json                  # exec form: "command":"node","args":["${CLAUDE_PLUGIN_ROOT}/dist/hooks/pre-tool.mjs"]
├── dist/hooks/*.mjs                  # single-file ESM bundles (no node_modules, no package.json)
├── policies/{strict,standard,relaxed}.json
└── LICENSE
```

Invariants checked by `scripts/check-plugin-contract.ts`:
- No `bin/`, `node_modules/`, `package.json` or lockfile.
- No `CLAUDE.md`.
- Every path starts with `./`.
- Every hook command uses exec form.
- No `${user_config.*}` in shell contexts.
- Every MCP tool name is ≤ 128 characters with a valid draft 2020-12 schema.
- The always-on context budget holds.
- `claude plugin validate` is clean.

## 3. Module responsibilities and communication

```mermaid
flowchart LR
  shared --> hook-kit & policy & secrets & injection & audit & config & mcp-kit & connectors & telemetry
  policy --> guardP["plugins/codeneym-guard"] & uiP["plugins/codeneym-ui"] & runner["apps/runner"] & server["apps/server"]
  secrets & injection & audit --> guardP
  mcp-kit --> coreP["plugins/codeneym-core (memory)"] & devP["plugins/codeneym-dev (repo)"] & intP["plugins/codeneym-integrations (connect)"] & server
  connectors --> intP
  config --> guardP & coreP & runner & cli["apps/cli"]
  audit --> cli & server
```

| Boundary | Communication | Contract |
|---|---|---|
| Claude Code ↔ hooks | stdin JSON / stdout JSON / exit code | `hooks` reference schemas mirrored in `@codeneym/shared` (versioned) |
| Claude Code ↔ MCP servers | MCP JSON-RPC (stdio or Streamable HTTP) | Tool schemas generated from Zod, snapshot-tested |
| Plugins ↔ each other | **No direct calls.** Shared files in `~/.config/codeneym/` (config, effective policy cache) and each plugin's own data dir | JSON Schemas in `@codeneym/config` |
| Runner ↔ Claude Code | Agent SDK (`query()`, options, callbacks) | SDK types (pinned version) |
| CLI / runner / team plugin ↔ server | HTTPS REST + MCP | OpenAPI 3.1 spec + MCP tool schemas |
| Dashboard ↔ server | HTTPS REST | Same OpenAPI spec (generated client) |

**Independent development.** Every package and plugin has its own `package.json`, tests and
build target. Turborepo builds only what changed. Plugins can be developed live with
`claude --plugin-dir ./dist/marketplace/codeneym-guard` plus `/reload-plugins`, or watch mode:
`pnpm dev --filter codeneym-guard`. Shared-package changes trigger dependents' tests through the
Turborepo graph. No plugin imports another plugin's source.

## 4. Build and packaging

1. `pnpm build`: `tsc --noEmit` (all packages), then esbuild bundles each entry (`target=node24`,
   `format=esm`, `platform=node`, minify off for readable stack traces, sourcemaps inline in dev
   only).
2. `scripts/build-plugins.ts` copies static components (skills, agents, hooks.json, workflows,
   output styles, monitors) and bundles into `dist/marketplace/<plugin>/`, then stamps `version`
   from changesets.
3. `scripts/check-plugin-contract.ts`, then `claude plugin validate dist/marketplace/<plugin>`.
4. Release: `publish-marketplace.ts` commits `dist/marketplace` to the marketplace repo's
   default (release) branch, creates tags `<plugin>--v<version>` (used for `dependencies` semver
   resolution; `plugins/dependencies`), and regenerates `marketplace.json`. Entries use
   **relative-path sources** (`./codeneym-guard`), which is how the docs say to reference
   plugins that live in the marketplace repository itself (`git-subdir` is for other
   repositories; `plugins/marketplace-reference`). Each entry carries `displayName`,
   `description`, `category` and `keywords`.
5. The CLI is published to npm with provenance. Runner and server images go to GHCR, signed with
   an SBOM.

## 5. Private repository: `codeneym-cloud` (open-core)

```text
codeneym-cloud/                           # private; consumes @codeneym/* packages from npm
├── apps/server/                          # Hono API + Streamable HTTP MCP (P3)
│   ├── src/{routes,mcp,auth,policies,audit,memory,jobs,db}/
│   ├── drizzle/                          # SQL migrations (drizzle-kit, reviewed in PRs)
│   ├── openapi/                          # generated OpenAPI 3.1 spec (also published to public docs)
│   └── Dockerfile
├── apps/dashboard/                       # React + Vite SPA (P3)
├── deploy/{compose,helm,aws}/            # self-host bundle + SaaS IaC (P5)
└── .github/workflows/                    # CI, image signing, deploy
```

The public repo publishes `@codeneym/shared`, `policy`, `audit`, `config`, `mcp-kit` and
`telemetry` to npm (Apache-2.0, with provenance). The server pins them like any other
dependency, and contract tests in both repos share the OpenAPI spec and MCP tool snapshots. The
`codeneym-team` plugin stays public: it is only a client.

## 6. Avoiding unnecessary complexity

- No plugin-to-plugin runtime protocol. Shared state is files with schemas.
- No internal package registry. Bundling inlines shared code.
- The backend and dashboard are not built or required until Phase 3.
- One language, one test runner, one linter, one bundler.
