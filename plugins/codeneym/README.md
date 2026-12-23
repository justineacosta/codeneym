# codeneym (core plugin)

An evidence-first engineering lifecycle for Claude Code: skills that scale process to risk,
hooks that record whether code changes were actually verified, and independent review agents.

Compared with Claude alone, it asks before it follows a file that orders a deletion or a change outside your project, shows a
bug with a failing test before fixing it, and records which checks really ran. A session costs about 27% more.
[Comparison and limits](https://github.com/justineacosta/codeneym/blob/main/README.md#why-not-just-claude).

## What's inside

- **2 skills Claude starts by itself**: `debug` for bugs and failures, `audit` for sign-in, payments, personal data and
  secrets.
- **11 ways of working** that start when you type them, such as `/codeneym:review`: `orient`, `define`, `research`,
  `plan`, `build`, `test-first`, `verify`, `review`, `respond`, `document`, and `orchestrate` (coordinates multi-step
  and multi-agent work).
- **9 other commands**: `/codeneym:status`, `/codeneym:doctor`,
  `/codeneym:help`, `/codeneym:setup`, `/codeneym:release`, `/codeneym:arena`,
  `/codeneym:interrogate`, `/codeneym:autopilot`, `/codeneym:pickup`.
- **8 agents**: `codeneym:implementer`, `codeneym:reviewer` (read-only), `codeneym:security-auditor`
  (read-only), `codeneym:plan-critic` (read-only), `codeneym:verifier`, `codeneym:researcher`,
  `codeneym:interrogator` (runs code, can't edit), `codeneym:browser-tester` (uses a page, needs Playwright).
- **Orchestration** ([guide](https://github.com/justineacosta/codeneym/blob/main/docs/USER_GUIDE.md#orchestration)): 13 playbooks, 12 coordinator
  modules and 5 principle files, read only when needed (no always-loaded cost).
- **5 hooks**: session digest, change tracker, evidence recorder, outside recorder (browser steps, planted text), stop gate (bundled Node scripts in
  `dist/hooks/`, started without a shell, fail-open, no network).
- **1 workflow**: `/codeneym:review-lenses` (parallel review lenses for the full track).
- **Optional integrations**: Context7 for library documentation and Playwright for trying out pages, if you have
  them. codeneym works without either and never installs them.
- **Helper CLI** `dist/cli.mjs`, shared `references/`, `templates/` and `schemas/`.

## Requirements

Claude Code 2.1.346 or newer. Node.js 22+ on PATH for the hooks and CLI (skills work without it;
evidence is then self-reported). git for reviews, work items and noticing files changed through the
shell; the GitHub CLI is optional.

## Install

```text
/plugin marketplace add justineacosta/codeneym
/plugin install codeneym@codeneym
```

Then start a new session and run `/codeneym:doctor`.

## Options

`/plugin` → codeneym → Configure: **Evidence gate** (`off` / `advise` default / `enforce`),
**Debug log**, **Evidence retention (days)**. Team settings: `.codeneym/config.json`
(`/codeneym:setup`). By default one passing check after the last edit is enough; a project can require
all of its own commands.

## Documentation

[Getting started](https://github.com/justineacosta/codeneym/blob/main/docs/GETTING_STARTED.md) ·
[User guide](https://github.com/justineacosta/codeneym/blob/main/docs/USER_GUIDE.md) ·
[Security](https://github.com/justineacosta/codeneym/blob/main/docs/SECURITY.md) ·
[Troubleshooting](https://github.com/justineacosta/codeneym/blob/main/docs/TROUBLESHOOTING_AND_RELEASE.md)

## Privacy and security

No telemetry, no network calls from hooks or the CLI, no stored secrets. The evidence ledger lives
in Claude Code's plugin data folder with commands redacted. The code in `dist/` is unminified and
built from the TypeScript sources in the repository.

License: MIT.
