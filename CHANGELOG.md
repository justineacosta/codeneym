# Changelog

What changed in the repository as a whole. Each plugin has its own version and its own changelog with the details:
[codeneym](plugins/codeneym/CHANGELOG.md) and [codeneym-guard](plugins/codeneym-guard/CHANGELOG.md).

## codeneym 0.4.0-rc.4 and codeneym-guard 0.2.0-rc.3 (pre-release, 2026-12-29)

- **codeneym: stricter evidence, a check before commits, evidence for pull requests**, see its [changelog](plugins/codeneym/CHANGELOG.md).
- **codeneym-guard: many more rules**, and an option to switch rules off, see its
  [changelog](plugins/codeneym-guard/CHANGELOG.md).
- **Documentation rewritten** from the code, with diagrams. Start at the [documentation index](docs/README.md). The
  earlier documents are in [the archive](docs/archive/README.md).
- `orchestration/delegate.md` links the delegation principles.

## codeneym 0.4.0-rc.3 and codeneym-guard 0.2.0-rc.2 (pre-release, 2026-12-23)

The first version published on GitHub.

### Changed

- Only `debug` and `audit` start by themselves. Every other skill waits for its command.
- The CLI checks which files workers really changed, and copies a worktree worker's files into your working tree.

### Added

- Context7 and Playwright are used if you have them. Neither is installed for you.
- The `browser-tester` agent, which tries out a running application.
- Guard: a question before Playwright opens a page that isn't on your computer.

## Earlier versions

0.4.0-rc.2, 0.4.0-rc.1 and 0.3.0, none of them published, are in the
[archived changelog](docs/archive/0.4.0-rc.3/CHANGELOG.md).
