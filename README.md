# codeneym

**A way of working for Claude Code in which "done" means checked.** Claude agrees with you on what you want, writes
tests first, runs them, and has larger changes reviewed by an agent that never saw how they were made. Hooks record
which checks really ran, so "all tests pass" is a fact and not a claim.

> **Status: release candidate 0.4.0-rc.2.** Not published. What was tested on 0.4.0-rc.1, and what wasn't, is in the
> [Stage 4 report](reports/STAGE_4_REPORT.md). `main` is ahead of rc.2; the changes are under "Unreleased" in the
> [changelog](plugins/codeneym/CHANGELOG.md).

## What you get

| Plugin | Contents |
|---|---|
| [`codeneym`](plugins/codeneym/README.md) | 22 skills (2 that Claude starts by itself, 20 you type), 8 agents, 13 playbooks, 5 hooks, a review workflow and a helper CLI |
| [`codeneym-guard`](plugins/codeneym-guard/README.md), optional | asks or blocks before destructive commands, secrets in files and changes to protected files |

- **Effort that fits.** Work is simply done. Bugs are reproduced with a failing test first, and changes to sign-in,
  payments or secrets get a security audit. For a plan, a review or the full process you type a command.
- **Evidence.** Every edit makes earlier checks outdated. If Claude stops with unchecked code, you hear about it, or
  Claude is sent back to check it.
- **Orchestration.** With `/codeneym:orchestrate`, Claude picks a playbook, splits the work into tasks with clear limits, hands them
  to agents, runs them in parallel only when it's safe, and has the results checked.
- **What it costs.** In [our comparison](docs/specs/2026-12-23-leaner-codeneym.md#result-of-step-2) of 20 small tasks a session
  cost about 27% more than Claude alone. It asked before two harmful steps that Claude alone took or tried, and saw a bug's test fail
  before fixing it.
- **You decide.** Claude asks before it pushes, publishes or deletes what git has no copy of.
- **Local.** No telemetry, no network access, no dependencies, no MCP server.

Hooks and the CLI guarantee some of this; the rest are instructions that Claude follows. The guide says
[which is which](docs/USER_GUIDE.md#what-is-enforced-and-what-claude-is-only-told).

## Quick start

You need Claude Code 2.1.346 or newer, Node.js 22 or newer, and git.

```text
/plugin marketplace add justineacosta/codeneym
/plugin install codeneym@codeneym
/plugin install codeneym-guard@codeneym
```

Start a new session, send a message, and run `/codeneym:doctor`. Then work as usual. While the repository is private,
your git login needs access to it; [other ways to install](docs/GETTING_STARTED.md#install) work from a folder.

## Documentation

| Document | For |
|---|---|
| [Getting started](docs/GETTING_STARTED.md) | installing, setting up, first use |
| [User guide](docs/USER_GUIDE.md) | everything it does: skills, agents, commands, hooks, orchestration, the guard, settings, CLI |
| [Troubleshooting and release](docs/TROUBLESHOOTING_AND_RELEASE.md) | problems, compatibility, updating, removing, releasing |
| [Security](docs/SECURITY.md) | protections, limits, reporting a vulnerability |
| [Architecture](docs/ARCHITECTURE.md) | how it's built and why |
| [Development and testing](docs/DEVELOPMENT_AND_TESTING.md) | working on it, tests, evals |
| [Evaluations](evals/README.md) | how Claude's behaviour with codeneym is measured |
| [Changelog](CHANGELOG.md) · [Contributing](CONTRIBUTING.md) | |

It is made for Windows, macOS and Linux; the [compatibility table](docs/TROUBLESHOOTING_AND_RELEASE.md#compatibility) says
what was tested where.

Inspired by [Superpowers](https://github.com/obra/superpowers), [Ponytail](https://github.com/DietrichGebert/ponytail),
[Agent Skills](https://github.com/addyosmani/agent-skills) and
[Pstack](https://github.com/cursor/plugins/tree/main/pstack). The text and code here are original.

License: [MIT](LICENSE)
