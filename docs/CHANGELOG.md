# Documentation and change log

Tracks changes to the plugins, skills, agents, playbooks, orchestration, principles, hooks, guard, CLI, scripts and
evaluations, and the documents updated with them. Newest first.

What users of a release need to know also goes into the changelogs of [codeneym](../plugins/codeneym/CHANGELOG.md),
[codeneym-guard](../plugins/codeneym-guard/CHANGELOG.md) or the [repository](../CHANGELOG.md).

Format of an entry:

```text
## YYYY-MM-DD
- <area>: <what changed and why> (documents: <files updated, or "none needed: reason">)
```

## 2026-12-29

- release: codeneym 0.4.0-rc.4 and codeneym-guard 0.2.0-rc.3; the package test upgrades from the rc.3 and rc.2 tags
  (documents: `17-release.md`, `README.md`)
- guard: `#` is skipped only in Bash commands; skipping it by Bash's rules hid the rest of some PowerShell lines
  (documents: `10-guard.md`)
- CI: the test jobs may take 40 minutes, not 20, because the new CLI tests are slow on Windows runners; a worktree test
  expands short Windows paths (documents: none needed: no document states the limit)
- hooks, CLI, shell reading: eight faults from a code review fixed (worktree checks, `$'…'` and `[[ ]]`, approval coverage,
  tasks with many files, heredoc apostrophes, output options, joined words, refused closing) (documents:
  `04-orchestration.md`, `09-hooks-and-evidence.md`)

## 2026-12-28

- CLI, hooks, orchestration: VERIFIED and "done" hold for the code as it is: files per check are recorded, stale tasks, `run check`,
  closing, phases, approvals, audits, worktree and decision rules; unreadable checks show as unknown; fixes to how shell lines are
  read, which the guard shares; the CLI is five files (documents: `03-architecture.md`, `04-orchestration.md`,
  `09-hooks-and-evidence.md`, `10-guard.md`, `11-cli-reference.md`, `12-configuration-and-state.md`, `15-troubleshooting.md`,
  `SECURITY.md`)

- hooks: `commit-gate`, `agent-recorder` and a status line; `change-tracker` reports edits outside an armed run's scope (documents:
  `01-overview.md`, `02-getting-started.md`, `03-architecture.md`, `09-hooks-and-evidence.md`, `SECURITY.md`, the READMEs)
- CLI: `ledger summary`, `explain`, `config detect`, `statusline`; areas; reviews are compared with the agents that ran; autopilot's
  scope is checked; the orchestration commands are a folder (documents: `03-architecture.md`, `04-orchestration.md`,
  `09-hooks-and-evidence.md`, `11-cli-reference.md`, `12-configuration-and-state.md`, `15-troubleshooting.md`)
- workflow, skills, orchestration, playbooks: review lenses run as reading agents; `setup`, `release`, `review`, `help`, `autopilot`,
  `verify.md` and `harden.md` name the new commands (documents: `05-skills.md`, `06-agents.md`)
- guard: `explain.mjs` (documents: `10-guard.md`)
- evaluations: the cases for skills that wait for the user name the command, dataset version 20; CI also tries the newest Claude Code (documents:
  `13-development.md`, `14-evaluations.md`)
- evaluations: runs that never started are errors, and `run-evals.ts` exits with 2 for them; the nightly workflow sets up a sandbox,
  runs only valid cases with a spending limit, and is off until the owner switches it on (documents: `13-development.md`,
  `14-evaluations.md`)
- CLI, scripts: `cli.mjs` split into three files; `build` checks each file's size, and `check:dist` also finds files that the build
  doesn't know (documents: `01-overview.md`, `03-architecture.md`, `13-development.md`)
- guard: rules for infrastructure, container data, databases, hosting sites, deployments, disks, secrets sent away, unknown delete
  targets and uncommitted files; option `skipRules`; more kinds of secrets, also for redaction; words such as `then` and `timeout`
  no longer hide a command (documents: `03-architecture.md`, `10-guard.md`, `15-troubleshooting.md`, `SECURITY.md`, the guard's
  README)

## 2026-12-27

- hooks: linters alone no longer verify code; edits during a check and runs without tests don't count; more test commands are
  recognised; new hook `waiver-gate` with the setting `stopGate.waivers` (documents: `01-overview.md`, `03-architecture.md`,
  `09-hooks-and-evidence.md`, `12-configuration-and-state.md`, `15-troubleshooting.md`, `SECURITY.md`, the READMEs)
- references: `evidence.md` and one line of the session digest say what counts now (documents: `09-hooks-and-evidence.md`)
- CLI: `ledger show` and the refusal of VERIFIED name a linter that was the only check (documents: none needed: the commands are
  the same)
- documentation: rewritten from the code with Mermaid diagrams; the earlier documents and root changelog moved to
  [the archive](archive/README.md) (documents: all of `docs/`, the READMEs, CONTRIBUTING)
- orchestration: `delegate.md` links `principles/delegation.md` (documents: none needed: a pointer only)
- scripts: `gen-command-reference` writes into `05-skills.md`; the eval reference links `14-evaluations.md`
  (documents: `05-skills.md`)
- repository: `CLAUDE.md` recreated, with a rule to keep these documents and this log current (documents: this file,
  `README.md`)
