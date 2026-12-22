# Getting started

- [What you need](#what-you-need)
- [Install](#install)
- [Check the installation](#check-the-installation)
- [Set it up](#set-it-up)
- [First use](#first-use)
- [Common setup problems](#common-setup-problems)

## What you need

| | Needed for |
|---|---|
| **Claude Code 2.1.346 or newer** | everything. Only 2.1.346 itself has been tested. Older versions may still load the plugin from a local folder, with a warning |
| **Node.js 22 or newer** on your PATH | hooks and the helper CLI. Without it the skills and agents still work, but nobody records whether checks really ran |
| **git** | review packages, and noticing files that shell commands changed |
| GitHub CLI (`gh`), optional | pull requests |

codeneym is made for Windows, macOS and Linux; the
[compatibility table](TROUBLESHOOTING_AND_RELEASE.md#compatibility) says what was tested where. Plugins don't load
in Claude Desktop's WSL sessions.

## Install

**From GitHub.** While the repository is private, your git login must have access to it.

```text
/plugin marketplace add justineacosta/codeneym
/plugin install codeneym@codeneym
/plugin install codeneym-guard@codeneym
```

The guard is optional: it asks before risky commands. The same works in a terminal with
`claude plugin marketplace add …` and `claude plugin install …`.

**From a folder or a release archive.** Unpack or clone it, then:

```powershell
claude plugin marketplace add ./codeneym
claude plugin install codeneym@codeneym
claude plugin install codeneym-guard@codeneym
```

**For one session, without installing:**

```powershell
claude --plugin-dir ./codeneym/plugins/codeneym --plugin-dir ./codeneym/plugins/codeneym-guard
```

Start a new session afterwards, so the hooks load.

## Check the installation

Send any first message in the new session, then run:

```text
/codeneym:doctor
```

It checks Node, the plugin's data folder, whether the hooks ran in this session, and the project's configuration.

## Set it up

Nothing has to be configured. To change your own options, open `/plugin`, choose **codeneym**, then **Configure**:

| Option | Values | Default | Effect |
|---|---|---|---|
| Evidence gate | off, advise, enforce | advise | what happens when Claude stops with code changes that no passing check covers |
| Debug log | on, off | off | a local log of hook activity, with secrets removed |
| Evidence retention | 1 to 365 days | 30 | when old session records are deleted |

For a team, `/codeneym:setup` proposes a `.codeneym/config.json` and writes it after you agree. It can make codeneym
stricter for everyone, never looser. All settings: [Configuration](USER_GUIDE.md#configuration).

codeneym ships no MCP server, so there's none to configure. It can use the ones you already have:
[Integrations](USER_GUIDE.md#integrations-and-mcp).

## First use

Work as usual. Small requests are simply done. For a larger one, Claude says how much process it gets, for example
`TRACK: standard (3 files, new endpoint)`, agrees on what "done" means, writes tests first, runs them and has the
change reviewed by a separate agent.

If Claude stops while code is unchecked, you see a note like
`codeneym: 2 code edits since the last passing check. Not verified: run pnpm test, or ask Claude to verify`.

| Command | For |
|---|---|
| `/codeneym:help` | a reference card |
| `/codeneym:status` | where the work stands |
| `/codeneym:release` | finishing a branch |

More: [User guide](USER_GUIDE.md).

## Common setup problems

| You see | Do |
|---|---|
| no `codeneym:` entries after typing `/` | check with `claude plugin list` that it's installed and enabled, then start a new session |
| `doctor`: "no ledger for this session" | start a new session and send one message first; check `node --version` |
| "could not clone" or "authentication failed" while adding the marketplace | sign in to GitHub with an account that can read the repository, or install from a folder |

Everything else: [Troubleshooting](TROUBLESHOOTING_AND_RELEASE.md#troubleshooting).
