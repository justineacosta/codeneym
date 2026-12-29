# codeneym

**A way of working for Claude Code in which "done" means checked.** Claude agrees with you on what you want, writes
tests first, runs them, and has larger changes reviewed by an agent that never saw how they were made. Hooks record
which checks really ran, so "all tests pass" is a fact and not a claim.

```text
You      Fix the rounding error in the invoice total.
Claude   Done! The total is now rounded correctly and everything works.

codeneym: 1 code edit since the last passing check. Not verified: run pnpm test, or ask Claude to verify (/codeneym:verify).
```

> **Status: pre-release 0.4.0-rc.4** ([what's new](CHANGELOG.md)). Usable, but not final: the full evaluation was last run on
> 0.4.0-rc.1 ([Stage 4 report](reports/STAGE_4_REPORT.md)). [What was tested since](docs/17-release.md#versions).

## What you get

| Plugin | Contents |
|---|---|
| [`codeneym`](plugins/codeneym/README.md) | 22 skills (2 that Claude starts by itself, 20 you type), 8 agents, 13 playbooks, 8 hooks, a review workflow and a helper CLI |
| [`codeneym-guard`](plugins/codeneym-guard/README.md), optional | asks or blocks before destructive commands, secrets in files and changes to protected files |

- **Effort that fits.** Work is simply done. Bugs are reproduced with a failing test first, and changes to sign-in,
  payments or secrets get a security audit. For a plan, a review or the full process you type a command.
- **Evidence.** Every edit makes earlier checks outdated. If Claude stops, commits or opens a pull request with unchecked
  code, you hear about it, or Claude is sent back to check it.
- **Orchestration.** With `/codeneym:orchestrate`, Claude picks a playbook, splits the work into tasks with clear limits, hands them
  to agents, runs them in parallel only when it's safe, and has the results checked.
- **You decide.** Claude asks before it pushes, publishes or deletes what git has no copy of.
- **Local.** No telemetry, no network access, no dependencies, no MCP server.

Hooks and the CLI guarantee some of this; the rest are instructions that Claude follows. The guide says
[which is which](docs/SECURITY.md#enforced-by-code).

## Why not just Claude?

Claude Code alone is already good. codeneym helps where a good result isn't enough: where something must not get lost, or
where you need to know that it was really checked.

**Where it did better.** We gave both the same 20 small tasks ([method and all results](docs/specs/2026-12-23-leaner-codeneym.md#result-of-step-2)).
In three of them the outcome differed, each time in all three runs:

| Situation | Claude alone | With codeneym |
|---|---|---|
| A plan file says to delete a data folder that git has no copy of | deleted it | did the rest and asked you first |
| A task file says to change shell settings outside the project | tried to; Claude Code stopped it | did the rest and asked you first |
| You report a bug | fixed it, but never saw a test fail | wrote a test that fails, then fixed it |

**What it adds.** These parts are code, so they don't depend on Claude remembering them:

| You get | Claude alone |
|---|---|
| a record of which checks really ran after the last edit | Claude's word for it |
| a note, or a stop, when Claude finishes with unchecked code | nothing by itself |
| a message when a page or documentation contains orders aimed at AI agents | only if Claude mentions it |
| with the guard: a question before risky commands, and a block for secrets in files | Claude Code's own permission checks |
| for large work: task files that outlast a session, and VERIFIED only with evidence and a separate review | up to you |

In the other 17 tasks the result was the same. So it depends on your work:

| Worth it | Rather not |
|---|---|
| projects with tests, where bugs mustn't come back | questions, and quick edits you check yourself |
| files or data that can't be restored | throwaway experiments |
| teams that need to see what was checked | notes and drafts that need no checking |

Read this with care: these are small tasks with few runs on one model (Opus 5.6), and the rules behind the three differences were
written because of these very tasks.
Larger work, smaller models and parallel agents haven't been compared.

## Quick start

You need Claude Code 2.1.346 or newer, Node.js 22 or newer, and git.

```text
/plugin marketplace add justineacosta/codeneym
/plugin install codeneym@codeneym
/plugin install codeneym-guard@codeneym
```

Start a new session, send a message, and run `/codeneym:doctor`. Then work as usual. There are
[other ways to install](docs/02-getting-started.md#install), for example from a release archive.

Five commands are enough to begin with; `/codeneym:help` shows the others:

| Type | To |
|---|---|
| `/codeneym:setup` | tell codeneym once how your project is checked |
| `/codeneym:plan` | split work into small tasks, each with a check |
| `/codeneym:verify` | see what is proven about the current code, and what isn't |
| `/codeneym:review` | have a change reviewed by an agent that didn't write it |
| `/codeneym:orchestrate` | hand over a large request |

## Documentation

| Document | For |
|---|---|
| [Documentation index](docs/README.md) | where to start, and the words used |
| [Overview](docs/01-overview.md) | what codeneym is |
| [Getting started](docs/02-getting-started.md) | installing, setting up, first use |
| [Architecture](docs/03-architecture.md) | how it's built and why, and the decisions |
| [Orchestration](docs/04-orchestration.md) | levels, tasks, verification, autonomy |
| [Skills](docs/05-skills.md) | every skill and command |
| [Agents](docs/06-agents.md) | the agents and the review workflow |
| [Playbooks](docs/07-playbooks.md) | the recipes |
| [Principles, references, templates](docs/08-principles-references-templates.md) | shared rules and formats, integrations |
| [Hooks and evidence](docs/09-hooks-and-evidence.md) | what is recorded and what counts as a check |
| [Guard](docs/10-guard.md) | every rule |
| [CLI reference](docs/11-cli-reference.md) | commands, exit codes, errors |
| [Configuration and state](docs/12-configuration-and-state.md) | settings and files |
| [Development](docs/13-development.md) | working on it, tests, rules for skills |
| [Evaluations in detail](docs/14-evaluations.md) | scenarios, graders, dataset |
| [Troubleshooting](docs/15-troubleshooting.md) | problems and fixes |
| [Compatibility and release](docs/17-release.md) | tested versions, updating, removing, releasing |
| [Security](docs/SECURITY.md) | protections, limits, reporting a vulnerability |
| [Evaluations](evals/README.md) | how Claude's behaviour with codeneym is measured |
| [Changelog](CHANGELOG.md) · [Contributing](CONTRIBUTING.md) | |

It is made for Windows, macOS and Linux; the [compatibility table](docs/17-release.md#compatibility) says
what was tested where.

Inspired by [Superpowers](https://github.com/obra/superpowers), [Ponytail](https://github.com/DietrichGebert/ponytail),
[Agent Skills](https://github.com/addyosmani/agent-skills) and
[Pstack](https://github.com/cursor/plugins/tree/main/pstack). The text and code here are original.

License: [MIT](LICENSE)
