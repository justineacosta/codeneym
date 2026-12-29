---
name: autopilot
description: Arm a controlled autonomous run - a goal with a checkable completion predicate, a path scope, iteration limits and a permission ceiling - after one clear yes.
disable-model-invocation: true
argument-hint: "<goal>"
license: MIT
metadata:
  category: coordinate
  phase: any
  since: 0.4.0
---

# Autopilot

Let codeneym keep working on a goal without check-ins, inside limits the user approved. Autonomy
never bypasses permissions, the guard, approvals or the evidence gate.

Notation: `cli` = `node "${CLAUDE_PLUGIN_ROOT}/dist/cli.mjs"`;
`<ledger>` = `--data-dir "${CLAUDE_PLUGIN_DATA}" --session "${CLAUDE_SESSION_ID}"`.

**Other skills named here:** only `debug` and `audit` can be started with the Skill tool. For any other, read
`${CLAUDE_PLUGIN_ROOT}/skills/<name>/SKILL.md` and follow it. In files read that way, CLAUDE_PLUGIN_ROOT, CLAUDE_PLUGIN_DATA
and CLAUDE_SESSION_ID stand for `${CLAUDE_PLUGIN_ROOT}`, `${CLAUDE_PLUGIN_DATA}` and `${CLAUDE_SESSION_ID}`.

## Procedure

1. **Project policy:** `cli config validate --json`; if `effective.orchestration.autonomy` is `off`,
   say the project switched autonomy off and stop (the CLI refuses to arm it anyway).
   **Goal** from `$ARGUMENTS`. Find a **checkable predicate**: a command that passes when the goal
   is met (`pnpm check`, a benchmark under a number), or "all tasks in the run VERIFIED". No
   predicate → explain why autonomy needs one and stop.
2. **Work item and run:** `cli workspace init --title "<goal>"` and
   `cli run init --work <id> --level 4 --playbook autonomous-run` (or reuse the active run).
3. **Contract:** write `.codeneym/run/<id>/autonomy.json`:
   ```json
   {
     "goal": "<goal>",
     "predicate": { "type": "command", "run": "<command>", "expect": "exit 0" },
     "scope": ["<paths the run may change>"],
     "limits": { "max_iterations": 10, "max_consecutive_failures": 3, "deadline": null },
     "ceiling": { "commits": "none", "push": false, "install": false, "network": false },
     "stop_conditions": ["always-human action needed", "scope exceeded", "predicate unverifiable", "user says stop"]
   }
   ```
   Then `cli run autonomy set --work <id> --file .codeneym/run/<id>/autonomy.json`. Fix anything it
   reports.
4. **Show the contract** in plain words (goal, predicate, scope, limits, what it will never do:
   push, publish, install, delete outside scope, change settings) and ask for **one clear yes**.
   A hedged answer is not a yes.
5. On yes: `cli run autonomy arm --work <id>`. Then run iterations with
   the orchestrate skill's step "Continue" (it follows the autonomy loop step). For unattended pacing the user can
   start the line under Pacing below themselves. `/loop` runs only skills that Claude may start, so it needs this text and
   not the command.
6. **Stop** when `cli run autonomy tick` prints STOP (also when files outside the scope changed), when the predicate passes, or when an
   always-human action is needed. The user can stop any time: `cli run autonomy disarm --work <id>`.

## Output contract

```text
AUTOPILOT armed · goal: <goal>
Predicate: `<command>` (expect exit 0) · Scope: <paths> · Limits: <n> iterations, <m> consecutive failures
Never: push, publish, install, network, settings, deletes outside scope
Pacing: /codeneym:orchestrate continue, or unattended:
/loop Continue the armed codeneym run: read ${CLAUDE_PLUGIN_ROOT}/skills/orchestrate/SKILL.md and do its step "Continue" (CLAUDE_PLUGIN_ROOT is ${CLAUDE_PLUGIN_ROOT}, CLAUDE_PLUGIN_DATA is ${CLAUDE_PLUGIN_DATA})
```

Before the end: an independent review of the whole change, then `cli run check --work <id> <ledger>`.

At the end: predicate state (shown by running it), iterations, units kept and discarded, evidence,
and what needs the user.
