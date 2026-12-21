---
name: status
description: Show codeneym's current work state for this project: active work items, phase, task progress, evidence (verified or not), waivers and the enforcement level.
disable-model-invocation: true
allowed-tools: Read Grep Glob Bash(node "${CLAUDE_PLUGIN_ROOT}/dist/cli.mjs" status *) Bash(node "${CLAUDE_PLUGIN_ROOT}/dist/cli.mjs" run show*)
license: MIT
metadata:
  category: operate
  phase: any
  since: 0.1.0
---

# Status

Summarise where the work stands, from files and the evidence ledger rather than from memory.

## Procedure

1. Run:
   `node "${CLAUDE_PLUGIN_ROOT}/dist/cli.mjs" status --data-dir "${CLAUDE_PLUGIN_DATA}" --session "${CLAUDE_SESSION_ID}" --json`
2. If an active work item has a plan (`artifacts.plan`), read it and list the tasks with their state
   (done per the work item, or the next unchecked task).
3. If an orchestration run is active, add its view:
   `node "${CLAUDE_PLUGIN_ROOT}/dist/cli.mjs" run show` (level, playbook, task statuses, ready tasks,
   last checkpoint, autonomy state).
4. If the evidence state is `unknown`, say hooks may be inactive and suggest `/codeneym:doctor`.
5. Don't change anything; this command only reports.

## Output contract

```text
Enforcement: <level> · Evidence: <state> (<edits> edit(s) since last pass; last pass: <runner>)
Minimum tracks: <paths> → <track>   (only when the project sets them)
Active work: <id> · <track> · phase <phase> · tasks <done>/<total>
Run: L<n> · playbook <name> · T1 VERIFIED, T2 IN_PROGRESS, … · ready: <ids>   (only when a run exists)
Next: <first unfinished task or suggested skill>
```

No active work → say so and mention `/codeneym:help`.
