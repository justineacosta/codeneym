# Getting started

## Requirements

| Need | Version | Without it |
|---|---|---|
| Claude Code | 2.1.346 or newer | the plugin isn't supported |
| Node | 22 or newer, on `PATH` | hooks and the CLI don't run; skills still work, evidence is self-reported |
| git | any recent | no work items, review packages, verdicts or shell-edit detection |
| `gh` | optional | pull request features fall back to local branches |

## Install

From a clone of the repository (this is what `scripts/smoke-install.ts` exercises):

```bash
claude plugin marketplace add ./
claude plugin install codeneym@codeneym
claude plugin install codeneym-guard@codeneym   # optional
```

Or from GitHub, inside Claude Code:

```text
/plugin marketplace add justineacosta/codeneym
/plugin install codeneym@codeneym
/plugin install codeneym-guard@codeneym
```

Start a new session afterwards so that the hooks load.

To try a working copy for one session without installing:

```bash
claude --plugin-dir plugins/codeneym --plugin-dir plugins/codeneym-guard
```

An installed plugin runs from Claude Code's plugin cache, not from your clone.

## Check the installation

```text
/codeneym:doctor
```

It reports Node, git, the plugin data folder, whether hooks have run, project config, `worktree.baseRef`, `gh` and
optional integrations. `hooks: no ledger` usually means the session started before the plugin was enabled: restart it.

## Choose your settings

In `/plugin` → codeneym → configure:

| Option | Default | Effect |
|---|---|---|
| Evidence gate | `advise` | what happens when Claude stops with unchecked code changes |
| Debug log | off | local redacted log of hook activity |
| Evidence retention | 30 days | when old session ledgers are deleted |

Optionally run `/codeneym:setup` in a project to create `.codeneym/config.json` for your team. It suggests the checks it finds
in your project's files.

### Show the evidence state all the time

A plugin can't set Claude Code's status line, but you can point it at codeneym. `/codeneym:setup` gives you the setting with the
right path; it goes into `~/.claude/settings.json` and replaces a status line you already have:

```json
{ "statusLine": { "type": "command", "command": "node \"<plugin data>/statusline.mjs\"" } }
```

It shows, for example, `codeneym: verified`, `codeneym: 3 edits unchecked` or `codeneym: pnpm test failed`.

## First tasks

### Fix a bug

Describe the bug. `debug` can start by itself: it reproduces the problem, states a hypothesis, tests it, writes a failing
test, fixes the root cause and verifies. You can also type `/codeneym:debug <symptom>`.

### Add a feature

```text
/codeneym:define add rate limiting to the login endpoint
/codeneym:plan
/codeneym:build
/codeneym:verify
/codeneym:review
```

### Hand over a large request

```text
/codeneym:orchestrate migrate the settings screen to the new API and add tests
```

Claude answers with a `ROUTE:` line saying how much coordination it chose and why. Later, `/codeneym:orchestrate continue`
resumes.

### See where things stand

```text
/codeneym:status
```

## Turn it off

- Set the evidence gate to `off`, or disable the plugin in `/plugin`.
- A project can raise the gate with `enforcement.floor`, and you can't lower it below that floor from your own options.
