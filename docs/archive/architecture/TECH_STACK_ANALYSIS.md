# codeneym: Technology Stack Analysis

> **Archived record, kept as written.** Built with this stack, but without Ajv, `yaml`, markdownlint and Changesets (D-06, D-14). Current: [Setup](../../DEVELOPMENT_AND_TESTING.md#setup).

> Stage 2 deliverable 4 of 19 · 2026-12-15 · Status: for review
> Labels: [V] verified · [A] assumption · [R] recommendation · [U] unresolved.

## 1. Constraints that drive the stack

| Constraint | Source |
|---|---|
| Runs natively on Windows, macOS and Linux without bash/WSL | User decision; F-19 |
| Hooks spawned in exec form; on Windows `command` must be a real executable | F-19 [V-today] |
| No runtime package installs on the user's machine | F-06 (auto-install only with package.json + lockfile; we avoid it) |
| Plugin root changes per version; state elsewhere | F-03 |
| Hooks must be fast (they run on every edit and Stop) | ARCHITECTURE §8 |
| Official tooling exists for validation and evals | F-32 |
| Supply-chain minimalism (hooks run with the user's privileges) | F-24 |

## 2. Decisions

### 2.1 Plugin implementation: native Claude Code plugin components
- **Selected:** Markdown skills and agents, JSON manifests and hook config, a JavaScript workflow
  script, and Node ESM bundles for hooks and the CLI.
- **Purpose:** use only documented extension mechanisms (P1).
- **Alternatives:** an MCP server as the core (rejected: policy can disable it, cache impact,
  attack surface; ADR-011); a mod-based core (rejected: blockable, external API; ADR-012); Agent
  SDK host app (rejected: a separate application is a non-goal).
- **Trade-offs:** + works everywhere plugins load; + no servers. − Enforcement is limited to what
  hooks can observe.
- **Maintenance:** follow the Claude Code changelog for hook and skill changes. A compatibility
  test suite pins `engines`.

### 2.2 Hook and CLI runtime: Node.js (≥ 22), single-file ESM bundles
- **Selected:** Node.js, exec form `node <bundle>.mjs`. Bundle target `node22`. Tested on Node 22,
  24 and 26.
- **Reason:** the official docs' own exec-form example runs a bundled Node script ([V-today]
  hooks#exec-form-and-shell-form); `node` is a real executable on Windows (unlike `.cmd` shims);
  one code path for all OSes; most Claude Code users who develop software have Node available
  [A].
- **Alternatives considered:**

| Option | Pros | Cons | Verdict |
|---|---|---|---|
| POSIX shell scripts | No runtime needed on macOS/Linux | Needs Git Bash on Windows (shell form falls back to PowerShell without it); quoting bugs; the references document many shell pitfalls (SP `docs/windows/polyglot-hooks.md`) | Rejected |
| Dual sh + PowerShell scripts | Native everywhere | Two implementations of every rule; drift | Rejected |
| Python | Common | Not guaranteed installed; Windows `python` alias issues; packaging | Rejected |
| Compiled binaries (Go/Rust) per OS | No runtime dependency | Per-OS/arch builds; signing; large artefacts; Ponytail warns users about impersonating `.exe` copies (PT README) | Deferred (revisit if Node absence is common, R-01) |
| **Node ESM bundle** | One code path; fast startup with small bundles; strong stdlib | Node isn't guaranteed (Claude Code's native installer doesn't require it, G-07) | **Selected**, with fail-open + `doctor` |

- **Version floor:** Node 22. Node 20 reached end of life in April 2026 [A]; 22 is the oldest
  maintained line in Dec 2026 [A]. Re-evaluate yearly.
- **Maintenance:** the bundle target follows the floor. A CI matrix covers the floor and the
  current LTS lines.

### 2.3 Source language: TypeScript (strict, erasable-only syntax)
- **Selected:** TypeScript with `strict: true`, `erasableSyntaxOnly` style (no enums, no
  namespaces, no parameter properties), so sources can run directly with Node's type stripping in
  dev scripts and tests [A: Node ≥ 22.18 strips types by default], and are bundled by esbuild for
  shipping.
- **Alternatives:** plain JavaScript + JSDoc (− weaker refactoring safety); TS with full emit via
  `tsc` (− needs a build for every test run).
- **Maintenance:** `tsc --noEmit` in `pnpm check`.

### 2.4 Bundler: esbuild
- **Selected:** esbuild → one `.mjs` per hook, plus the CLI. Not minified (auditable by users,
  ADR-020). Bundle-size budget per hook (≤ 150 KB) enforced in CI.
- **Alternatives:** Rollup (slower, more config), tsup (wrapper over esbuild; extra dep), Bun build
  (adds a runtime to the toolchain).
- **Reason:** fast, single dependency, mature ESM output, target pinning.

### 2.5 Configuration and metadata formats

| Artifact | Format | Validation |
|---|---|---|
| `plugin.json`, `marketplace.json` | JSON (official schemas) | `claude plugin validate`; codeneym contract checker (paths start `./`, `engines` set, no unknown keys) |
| `hooks/hooks.json` | JSON (official hooks schema) | contract checker (exec form, string matchers, timeouts) |
| Skills/agents | Markdown + YAML frontmatter | `check-skills`, `check-agents` |
| Project config | JSON (`.codeneym/config.json`) + published JSON Schema 2020-12 | runtime validator + schema tests |
| Ledger | JSON, versioned (`codeneym.ledger/1`) | unit tests, schema |
| Workflow | JavaScript (workflow script API) | static API allowlist check |

Runtime validation is **hand-written and dependency-free**, to keep bundles small. Schema files
are the source of truth, and tests prove the runtime validator agrees with the schema (via Ajv,
dev-only). [R]

### 2.6 Scripts and automation (dev-time)
- **Selected:** TypeScript scripts run with Node (`node scripts/<name>.ts`). No task runner beyond
  `package.json` scripts.
- **Alternatives:** Make (poor Windows story), Turborepo/Nx (unnecessary for one package
  workspace).

### 2.7 Package manager: pnpm (dev only)
- **Selected:** pnpm workspace for dev dependencies. The **shipped plugins contain no
  `package.json` or lockfile**, so Claude Code never triggers dependency installs (F-06).
- **Alternatives:** npm (fine; slower, weaker strictness), Bun (adds a runtime).

### 2.8 Lint and format: Biome
- **Selected:** Biome (one tool for lint + format of TS/JSON).
- **Alternatives:** ESLint + Prettier (two tools, more config, more deps).
- **Markdown:** `markdownlint-cli2` for docs and skills formatting (dev-only), plus codeneym's own
  skill linter for semantics.

### 2.9 Testing: Node built-in test runner
- **Selected:** `node:test` + `node:assert`, coverage via Node's built-in test coverage [A: flag
  name per Node version].
- **Alternatives:** Vitest (nicer DX, but adds a dependency tree); Jest (heavy).
- **Reason:** zero runtime deps, runs TS sources directly via type stripping, identical on all
  OSes.

### 2.10 Evaluation: official `claude plugin eval` + headless Claude Code
- **Selected:** `claude plugin eval` cases (two arms with and without the plugin, graders
  `tool_used`, regex, llm) ([V-today] plugin-evals), plus a small headless harness (`claude -p
  --output-format stream-json --plugin-dir`) for hook and gate scenarios.
- **Isolation lessons adopted:** separate arms; no plugin hooks leaking into baselines; disable
  CLAUDE.md and auto memory in eval runs; run outside a real repo history (PT
  `benchmarks/agentic/README.md`). Pinned Claude Code version and model per reported number (AS
  `evals/README.md`).
- **Cost control:** structural checks on every PR; live evals nightly and on release branches with
  a repository secret, never on fork PRs.

### 2.11 Documentation
- **Selected:** Markdown in the repo (`docs/`), Mermaid diagrams, a generated command reference
  (from skill frontmatter) to avoid drift.
- **Alternatives:** a docs site generator (later, optional).

### 2.12 Packaging and distribution
- **Selected:** the repository is the marketplace (`.claude-plugin/marketplace.json` at the root)
  with relative plugin sources (`./plugins/codeneym`, `./plugins/codeneym-guard`). **Built `dist/`
  is committed** because marketplace installs copy the repo content without running a build [A:
  no build step on install is documented]. CI fails if `dist/` is stale.
- **Alternatives:** npm-sourced plugins (adds npm publishing and install-time dependency
  handling); a separate release branch with build output (more moving parts).

### 2.13 Versioning
- **Selected:** SemVer per plugin, with an explicit `version` in each `plugin.json` (the computed
  version uses the manifest first, F-04). Git tags `<plugin>--v<version>` (the format plugin
  dependency resolution uses, F-04). `engines.claude-code: ">=2.1.346"` initially.
- **Schema versions** (ledger, config, CLI JSON) are independent integers.

### 2.14 Release management
- **Selected:** Changesets for change notes and version bumps (dev-only), plus a small release
  script that creates `<plugin>--v<ver>` tags and GitHub Releases with notes and eval deltas.
- **Alternatives:** release-please (opinionated tag formats; a custom format needs extra config),
  manual bumps (error-prone).

### 2.15 CI/CD
- **Selected:** GitHub Actions. Actions pinned by commit SHA; `permissions: contents: read` by
  default.
- **Matrix:** `ubuntu-latest`, `macos-latest`, `windows-latest` × Node 22/24/26 for unit and
  process tests; a single Linux job for `claude plugin validate`, local marketplace install smoke,
  and (nightly) live evals.
- **Alternatives:** other CI providers. GitHub Actions is chosen for marketplace proximity and
  common use.

### 2.16 Development tooling summary

| Tool | Purpose | Shipped? |
|---|---|---|
| TypeScript, esbuild, Biome, markdownlint-cli2, Ajv, yaml, Changesets | Build, check, release | No (dev only) |
| Claude Code CLI (pinned in CI) | validate, eval, smoke install | No |
| Node | Runtime for hooks/CLI | Required on the user's machine for hooks/CLI features; skills work without it |

## 3. Dependency budget

| Category | Budget |
|---|---|
| Runtime dependencies inside shipped bundles | **0 third-party packages** (all code first-party, bundled) [R] |
| Dev dependencies | ≤ 12 direct |
| Network at runtime | none |

## 4. Compatibility matrix (target)

| Dimension | Supported |
|---|---|
| Claude Code | ≥ 2.1.346 (engines floor; re-check each release) |
| OS | Windows 10/11 (native), macOS 13+, Linux x64/arm64 [A for minor versions] |
| Node (for hooks/CLI) | 22, 24, 26 |
| Surfaces | CLI, VS Code/JetBrains, Desktop local & SSH (hooks may drop on SSH), cloud sessions (if enabled on claude.ai); not Desktop WSL sessions (F-31) |
| Git | ≥ 2.30 for CLI review packages [A] |

## 5. Maintenance implications

- Small, first-party code base; no transitive runtime CVE exposure.
- The main maintenance load is **tracking Claude Code changes** (hook payloads, skill budgets,
  plugin manifest fields). Mitigations: contract tests derived from documented examples; a
  scheduled CI job against the latest Claude Code release; `engines` bumps when relying on new
  features.
- Eval cost is the main recurring expense. It is budgeted per release.
