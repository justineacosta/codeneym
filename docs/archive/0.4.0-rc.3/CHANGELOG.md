# Changelog

> **Archived record, kept as written** (only link targets were adjusted). Current: [changelog](../../../CHANGELOG.md).

Each plugin has its own version. The details are in the changelogs of
[codeneym](../../../plugins/codeneym/CHANGELOG.md) and [codeneym-guard](../../../plugins/codeneym-guard/CHANGELOG.md).

## codeneym 0.4.0-rc.3 and codeneym-guard 0.2.0-rc.2

Pre-release of 2026-12-23, the first version published on GitHub.

- **Skills:** only `debug` and `audit` start by themselves; the others wait for their command.
- **Orchestration:** the CLI checks what workers really changed, and copies their files into your working tree.
- **Context7 and Playwright** are used if you have them, with a new agent for trying out pages.
- **Guard:** asks before Playwright opens a page that isn't on your computer.

## codeneym 0.4.0-rc.2

Release candidate of 2026-12-23, not published. The guard stays at 0.2.0-rc.1.

- **Status:** `/codeneym:status` shows your own evidence level and counts edits made through the shell.

## codeneym 0.4.0-rc.1 and codeneym-guard 0.2.0-rc.1

Release candidate of 2026-12-22, not published.

- **Orchestration:** levels, 13 playbooks, task contracts, safe parallel work, and the commands `arena`, `interrogate`,
  `autopilot` and `pickup`.
- **Evidence:** edits through the shell count; a failed check stays open until it passes; review diffs no longer miss
  quick edits on Linux and macOS; projects reached through a symlink or short name work.
- **Guard:** covers nested shells, `cd`, `find`, stashes and forced checkouts, and asks before deleting files git has
  no copy of.

## codeneym 0.3.0 and codeneym-guard 0.1.0

Tagged locally on 2026-12-20 at the end of Stage 3, never published: skills, agents, hooks, guard and CLI.
