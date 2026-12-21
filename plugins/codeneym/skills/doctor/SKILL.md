---
name: doctor
description: Diagnose codeneym installation and policy problems (Node, plugin data folder, hook activity, project config, optional GitHub CLI) and explain fixes.
disable-model-invocation: true
allowed-tools: Read Grep Glob Bash(node "${CLAUDE_PLUGIN_ROOT}/dist/cli.mjs" doctor *) Bash(node --version)
license: MIT
metadata:
  category: operate
  phase: any
  since: 0.1.0
---

# Doctor

Check that codeneym's hooks and helper can run here, and explain likely causes and fixes for
anything wrong. Make no changes without the user's consent.

## Procedure

1. Run `node --version`. If it fails, Node isn't on PATH: hooks and the CLI can't run, skills still
   work, and evidence becomes self-reported. Explain how to install Node 22 or newer, then stop.
2. Run:
   `node "${CLAUDE_PLUGIN_ROOT}/dist/cli.mjs" doctor --data-dir "${CLAUDE_PLUGIN_DATA}" --session "${CLAUDE_SESSION_ID}"`
   Exit 0 = healthy, 5 = problems found.
3. Explain each WARN/FAIL with its likely cause:
   - **hooks: no ledger** → the plugin was enabled after the session started (restart the session),
     hooks are disabled (`disableAllHooks`), only managed hooks are allowed
     (`allowManagedHooksOnly`), Node is missing, or this surface doesn't run plugin hooks (Desktop
     WSL sessions; some SSH setups).
   - **data-dir not writable** → permissions on the Claude Code plugin data folder.
   - **config problems** → run `node "${CLAUDE_PLUGIN_ROOT}/dist/cli.mjs" config validate` and fix
     the listed keys, or use `/codeneym:setup`.
   - **worktree-base** (information, not a problem) → parallel tasks in worktrees see your current
     commits only when the user's settings have `"worktree": { "baseRef": "head" }`.
   - **gitignore** → `.codeneym/.gitignore` should contain `run/`.
4. Mention the Claude Code version requirement (2.1.346 or newer) and that `claude plugin list`
   shows whether `codeneym-guard` is installed.
5. Offer fixes; apply none without a clear yes.

## Output contract

The doctor report lines (`OK`/`WARN`/`FAIL`/`INFO`), then for each problem: cause → fix. End with
"No problems found." or the number of problems and the most important next step.
