# Getting started with codeneym

## Requirements

- **Claude Code 2.1.346 or newer.** Older versions aren't supported. (The plugins declare this in
  `engines`, but Claude Code only warns, and still loads them, when they come from a local folder.)
- **Node.js 22 or newer on your PATH** for the hooks and the helper CLI. Without Node, the skills
  and agents still work; evidence is then self-reported instead of recorded.
- **git** for review packages. The **GitHub CLI** (`gh`) is optional, for pull-request features.
- Windows (native), macOS or Linux. Plugins don't load in Claude Desktop's WSL sessions.

## Install from GitHub

In Claude Code:

```text
/plugin marketplace add justineacosta/codeneym
/plugin install codeneym@codeneym
/plugin install codeneym-guard@codeneym      (optional safety guardrails)
```

Or from a terminal:

```powershell
claude plugin marketplace add justineacosta/codeneym
claude plugin install codeneym@codeneym
claude plugin install codeneym-guard@codeneym
```

Start a new session afterwards so the hooks load.

## Install from a local clone

```powershell
git clone https://github.com/justineacosta/codeneym.git
claude plugin marketplace add ./codeneym
claude plugin install codeneym@codeneym
```

To try a working copy for one session without installing anything:

```powershell
claude --plugin-dir ./codeneym/plugins/codeneym --plugin-dir ./codeneym/plugins/codeneym-guard
```

## Check the installation

```text
/codeneym:doctor
```

`doctor` checks Node, the plugin data folder, whether the hooks have run in this session and the
project config. Run it after your first prompt in a new session (hooks write their first record at
session start).

## Configure

Open `/plugin`, select **codeneym**, and choose **Configure** (or use the `/config` panel):

| Option | Values | Default | Effect |
|---|---|---|---|
| Evidence gate (`enforcement`) | off, advise, enforce | advise | What happens when Claude stops with code changes no passing check covers |
| Debug log (`debugLog`) | on/off | off | Local, redacted JSONL log of hook activity |
| Evidence retention (`ledgerRetentionDays`) | 1–365 | 30 | Days before old session ledgers are deleted |

Team settings go in `.codeneym/config.json`; see [configuration.md](configuration.md) or run
`/codeneym:setup`.

## First use

Just work as usual. codeneym's lifecycle skills engage when your request matches them: ask for a
feature and `define` and `plan` help shape it; ask Claude to implement it and `build`, `test-first`
and `verify` keep it proven; `review` gets an independent check. You'll see one line like
`TRACK: standard (3 files, new endpoint)` saying how much process the change gets. See
[tracks.md](tracks.md) and [workflows.md](workflows.md).

Useful commands: `/codeneym:status` (where things stand), `/codeneym:help` (reference card),
`/codeneym:release` (finish a branch). The full list is in [commands.md](commands.md).

## Uninstall

```text
/plugin uninstall codeneym@codeneym
/plugin uninstall codeneym-guard@codeneym
```

Project files codeneym created live in `.codeneym/` (delete it if you no longer want it) and, for
full-track work, `docs/specs`, `docs/plans` and `docs/adr`.
