---
name: setup
description: Create or update this project's codeneym configuration (.codeneym/config.json and .codeneym/.gitignore) for the team, after showing the proposal and getting approval.
disable-model-invocation: true
argument-hint: "[--enforcement off|advise|enforce]"
license: MIT
metadata:
  category: operate
  phase: any
  since: 0.2.0
---

# Setup

Propose a team configuration for codeneym in this repository and write it only after the user
approves it.

## Inputs and preconditions

- The repository root (a git repository). `$ARGUMENTS` may give a desired enforcement floor.
- The schema: `${CLAUDE_PLUGIN_ROOT}/schemas/config.schema.json` (fields, defaults, limits).

## Procedure

1. **Read the current state**: `.codeneym/config.json` if present (validate it with
   `node "${CLAUDE_PLUGIN_ROOT}/dist/cli.mjs" config validate`).
2. **Discover verify commands**: `node "${CLAUDE_PLUGIN_ROOT}/dist/cli.mjs" config detect` suggests them from
   package scripts, Makefile, `pyproject.toml`, `go.mod` and `Cargo.toml`, with `verify.areas` for
   workspace packages. Compare with the CI workflows. Prefer the commands CI runs. Avoid commands with side effects
   (deploy, publish, migrations).
3. **Ask briefly** (one message, defaults recommended): enforcement floor (default `off`, meaning each
   developer's own option applies; `advise`/`enforce` raise it for everyone); paths that need a
   minimum track (e.g. payments → full); extra protected branches for codeneym-guard.
4. **Show the proposal** as a JSON block or a diff against the existing file, and explain that a
   project config can only make codeneym stricter, never looser.
5. **Wait for a clear yes.** Then write `.codeneym/config.json` and ensure `.codeneym/.gitignore`
   contains `run/`. Validate again with `config validate`.
6. **Suggest (don't write)** a two-line note teammates could add to the project's CLAUDE.md, and
   remind the user to commit the config if the team should share it. The evidence state can be shown all
   the time: `node "${CLAUDE_PLUGIN_ROOT}/dist/cli.mjs" statusline --data-dir "${CLAUDE_PLUGIN_DATA}"` prints
   the setting for the user to add.
7. Never edit Claude Code `settings.json` files, user or project.

## Output contract

```text
Proposed .codeneym/config.json:
{ "version": 1, "verify": { "commands": [...] }, "enforcement": { "floor": "..." }, ... }
Validation: OK | <errors>
Written: yes (after approval) | no (waiting for approval)
Next: commit .codeneym/config.json and .codeneym/.gitignore if the team should share them
```

## Evidence and stop conditions

Done when the config validates and the user approved it. Stop if the user hasn't given a clear yes,
or if discovered commands have side effects you can't rule out (ask instead of guessing).
