# codeneym (core plugin)

An evidence-first engineering lifecycle for Claude Code: skills that scale process to risk,
hooks that record whether code changes were actually verified, and independent review agents.

## What's inside

- **13 skills Claude uses when relevant** (you can also type them): `orient`, `define`,
  `research`, `plan`, `build`, `test-first`, `debug`, `verify`, `review`, `respond`, `audit`,
  `document`, and `orchestrate` (coordinates multi-step and multi-agent work).
- **9 commands** that run only when you type them: `/codeneym:status`, `/codeneym:doctor`,
  `/codeneym:help`, `/codeneym:setup`, `/codeneym:release`, `/codeneym:arena`,
  `/codeneym:interrogate`, `/codeneym:autopilot`, `/codeneym:pickup`.
- **7 agents**: `codeneym:implementer`, `codeneym:reviewer` (read-only), `codeneym:security-auditor`
  (read-only), `codeneym:plan-critic` (read-only), `codeneym:verifier`, `codeneym:researcher`,
  `codeneym:interrogator` (runs code, can't edit).
- **Orchestration** ([guide](https://github.com/justineacosta/codeneym/blob/main/docs/user/orchestration.md)): 13 playbooks, 11 coordinator
  modules and 5 principle files, read only when needed (no always-loaded cost).
- **4 hooks**: session digest, change tracker, evidence recorder, stop gate (bundled Node scripts in
  `dist/hooks/`, exec form, fail-open, no network).
- **1 workflow**: `/codeneym:review-lenses` (parallel review lenses for the full track).
- **Helper CLI** `dist/cli.mjs`, shared `references/`, `templates/` and `schemas/`.

## Requirements

Claude Code 2.1.346 or newer. Node.js 22+ on PATH for the hooks and CLI (skills work without it;
evidence is then self-reported). git for reviews; the GitHub CLI is optional.

## Install

```text
/plugin marketplace add justineacosta/codeneym
/plugin install codeneym@codeneym
```

Then start a new session and run `/codeneym:doctor`.

## Options

`/plugin` → codeneym → Configure: **Evidence gate** (`off` / `advise` default / `enforce`),
**Debug log**, **Evidence retention (days)**. Team settings: `.codeneym/config.json`
(`/codeneym:setup`).

## Documentation

Full documentation lives in the repository:
[getting started](https://github.com/justineacosta/codeneym/blob/main/docs/user/getting-started.md),
[commands](https://github.com/justineacosta/codeneym/blob/main/docs/user/commands.md),
[orchestration](https://github.com/justineacosta/codeneym/blob/main/docs/user/orchestration.md),
[workflows](https://github.com/justineacosta/codeneym/blob/main/docs/user/workflows.md),
[hooks](https://github.com/justineacosta/codeneym/blob/main/docs/user/hooks.md),
[configuration](https://github.com/justineacosta/codeneym/blob/main/docs/user/configuration.md),
[troubleshooting](https://github.com/justineacosta/codeneym/blob/main/docs/user/troubleshooting.md).

## Privacy and security

No telemetry, no network calls from hooks or the CLI, no stored secrets. The evidence ledger lives
in Claude Code's plugin data folder with commands redacted. The code in `dist/` is unminified and
built from the TypeScript sources in the repository.

License: MIT.
