# Getting started

> **Archived record, kept as written** (0.4.0-rc.3; only link targets were adjusted). Current: [documentation](../../02-getting-started.md).

- [What you need](#what-you-need)
- [Install](#install)
- [Check the installation](#check-the-installation)
- [First use](#first-use)
- [Set it up](#set-it-up)
- [Common setup problems](#common-setup-problems)

## What you need

| | Needed for |
|---|---|
| **Claude Code 2.1.346 or newer** | everything. [What was tested with which version](TROUBLESHOOTING_AND_RELEASE.md#compatibility) |
| **Node.js 22 or newer** on your PATH | hooks and the helper CLI. Without it the skills and agents still work, but nothing records whether checks really ran |
| **git** | reviews, work items, and noticing files that shell commands changed |
| GitHub CLI (`gh`), optional | pull requests |

codeneym is made for Windows, macOS and Linux; the
[compatibility table](TROUBLESHOOTING_AND_RELEASE.md#compatibility) says what was tested where. Plugins don't load
in Claude Desktop's WSL sessions.

## Install

**From GitHub**, inside Claude Code:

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

After installing, start a new session so that the hooks load.

## Check the installation

Send any first message in the new session, then run:

```text
/codeneym:doctor
```

It checks Node, git, the plugin's data folder, whether the hooks ran in this session, and the project's settings. Without
problems it ends with `No problems found.`

## First use

Work as usual. There is nothing to learn first. What you gain over Claude alone is in the
[README](../../../README.md#why-not-just-claude).

- **A request** is simply done, and the tests are run.
- **A bug** is reproduced with a failing test before it's fixed.
- **A change to sign-in, payments, personal data or secrets** gets a security audit.
- **A large request**: Claude may suggest `/codeneym:orchestrate` in one line. It plans the parts, has the result reviewed by a
  separate agent and reports what was checked. It costs more, and in our tests so far it made no visible difference for work that
  fits into one session. So you decide.

If Claude stops while code is unchecked, you see a note like
`codeneym: 2 code edits since the last passing check. Not verified: run pnpm test, or ask Claude to verify`.

| Command | For |
|---|---|
| `/codeneym:help` | a reference card |
| `/codeneym:review` | a review of your change by a separate agent |
| `/codeneym:orchestrate` | a large request with several parts |
| `/codeneym:status` | where the work stands |
| `/codeneym:release` | finishing a branch: pull request, merge, keep or tag |

More: [User guide](USER_GUIDE.md).

## Set it up

Nothing has to be configured. To change your own options, open `/plugin`, choose **codeneym**, then **Configure**:

| Option | Values | Default | Effect |
|---|---|---|---|
| Evidence gate | off, advise, enforce | advise | what happens when Claude stops with code changes that no passing check covers |
| Debug log | on, off | off | a local log of hook activity, with secrets removed |
| Evidence retention | 1 to 365 days | 30 | when old session records are deleted |

**For a team**, `/codeneym:setup` proposes a `.codeneym/config.json` and writes it after you agree. It can make codeneym
stricter for everyone, never looser. The most useful setting is the list of your check commands:

```json
{ "version": 1, "verify": { "commands": ["pnpm test", "pnpm lint"], "required": "all" } }
```

Without it, any one well-known test, lint or type-check command counts as a check. All settings:
[Configuration](USER_GUIDE.md#configuration).

codeneym ships no MCP server, so there's none to configure. Two plugins make it better and are optional: **Context7** for
library documentation and **Playwright** for trying out pages. How to get them, and what happens without them:
[Integrations](USER_GUIDE.md#integrations-and-mcp).

## Common setup problems

| You see | Do |
|---|---|
| no `codeneym:` entries after typing `/` | check with `claude plugin list` that it's installed and enabled, then start a new session |
| `doctor`: "no ledger for this session" | start a new session and send one message first; check `node --version` |
| "could not clone" or "authentication failed" while adding the marketplace | check your connection and your git login, or install from a folder |

Everything else: [Troubleshooting](TROUBLESHOOTING_AND_RELEASE.md#troubleshooting).
