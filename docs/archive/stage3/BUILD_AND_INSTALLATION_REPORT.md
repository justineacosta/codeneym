# Build and Installation Report

> **Archived record, kept as written.** Building, packaging and installing were tested again in Stage 4. Current: [Installation](../../../reports/STAGE_4_REPORT.md#13-installation-and-user-experience) · [Setup](../../DEVELOPMENT_AND_TESTING.md#setup).

Environment: Windows 11 Pro 10.0.26300, Node v26.7.0, pnpm 11.5.0, git, Claude Code 2.1.346.
Results below are from commands actually run on 2026-12-15 and 2026-12-20.

## 1. Setup

```powershell
pnpm install          # dev dependencies only: typescript 7.0.2, esbuild 0.28.2, @biomejs/biome 2.6.11, @types/node 22.20.8
```

esbuild's install script is disabled (`pnpm-workspace.yaml` `allowBuilds: esbuild: false`); it
works from its prebuilt platform package. Shipped plugins contain no `package.json`, lockfile or
`node_modules`, so Claude Code never installs anything for users.

## 2. Build

```powershell
pnpm build            # node scripts/build.ts
```

| Bundle | Size |
|---|---|
| `plugins/codeneym/dist/hooks/session-digest.mjs` | 23.4 KB |
| `plugins/codeneym/dist/hooks/change-tracker.mjs` | 19.4 KB |
| `plugins/codeneym/dist/hooks/evidence-recorder.mjs` | 28.6 KB |
| `plugins/codeneym/dist/hooks/stop-gate.mjs` | 20.5 KB |
| `plugins/codeneym/dist/cli.mjs` | ~43 KB |
| `plugins/codeneym-guard/dist/hooks/bash-guard.mjs` | 29.4 KB |
| `plugins/codeneym-guard/dist/hooks/write-guard.mjs` | 17.9 KB |

All bundles are under the 150 KB budget, unminified, ESM, target `node22`, with zero runtime
dependencies. `pnpm check:dist` rebuilds into a temporary folder and confirms the committed `dist/`
matches: **fresh**.

## 3. Checks and tests (actual results)

| Command | Result |
|---|---|
| `pnpm lint` (Biome) | pass (one informational notice about a deprecated config key) |
| `pnpm typecheck` (tsc 7, strict) | pass |
| `pnpm check:contract` | OK (2 plugins) |
| `pnpm check:skills` | OK (17 skills) |
| `pnpm check:agents` | OK (6 agents) |
| `pnpm check:context` | OK: listing 2,094/2,400 chars; worst-case digest 1,297 chars (~325 tokens) |
| `pnpm check:links` | OK (after the Stage 3 reports were added) |
| command reference freshness | current |
| `pnpm test` | **212 passed, 0 failed**, three consecutive runs. One earlier run had a single failure while bundles were being rebuilt in parallel; not reproduced |
| Hook latency (25 runs per bundle) | p95 54–103 ms, median 46–62 ms |

## 4. Installation tests

### 4.1 Plugin validation

```powershell
claude plugin validate .
claude plugin validate plugins/codeneym
claude plugin validate plugins/codeneym-guard
```

Result: **Validation passed** for all three.

### 4.2 Isolated marketplace install (`pnpm smoke`)

`scripts/smoke-install.ts` sets `CLAUDE_CONFIG_DIR` to a throwaway folder, so your Claude Code
settings are untouched. No model calls.

| Step | Result |
|---|---|
| `claude plugin marketplace add <repo>` | added |
| `claude plugin install codeneym@codeneym` | installed (scope user; "3 userConfig options not yet set": defaults apply) |
| `claude plugin install codeneym-guard@codeneym` | installed |
| `claude plugin details codeneym@codeneym` | Skills (17), Agents (6), Hooks (4) SessionStart/PostToolUse/PostToolUseFailure/Stop; always-on ~1,051 tokens |
| `claude plugin details codeneym-guard@codeneym` | Hooks (1) PreToolUse; always-on ~0 tokens |

**SMOKE PASS.**

### 4.3 Runtime in a real Claude Code session (headless, `--plugin-dir`)

| Test | Result |
|---|---|
| Init event with the core plugin | 6 agents and the `review-lenses` workflow registered; no `plugin_errors` |
| Stop gate, enforce mode, on a scratch project | Blocked the first stop with the codeneym reason; Claude fixed a real ESM/CommonJS bug, ran `npm test` (PowerShell), the ledger recorded the pass at gen 2, and the second stop was silent |
| Spikes (a)–(g) | see `docs/architecture/DELTAS.md` §3 |

## 5. Local installation procedure

```powershell
git clone https://github.com/justineacosta/codeneym.git
cd codeneym
claude plugin marketplace add .
claude plugin install codeneym@codeneym
claude plugin install codeneym-guard@codeneym
```

Start a new session and run `/codeneym:doctor`. For development, run a working copy without
installing:

```powershell
claude --plugin-dir plugins/codeneym --plugin-dir plugins/codeneym-guard
```

## 6. Not tested

- macOS and Linux (CI is defined but hasn't run, because nothing has been pushed).
- Installing from the GitHub marketplace source (`justineacosta/codeneym`), and `engines`
  enforcement for remote sources.
- Claude Code versions other than 2.1.346 (2.1.347 is current).
- Interactive (non-headless) sessions, IDE extensions, Desktop, cloud sessions.
- Live behavioural evals (`pnpm evals`).
