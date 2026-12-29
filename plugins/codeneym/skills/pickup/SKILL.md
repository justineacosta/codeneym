---
name: pickup
description: Resume earlier codeneym work in a new session (re-verifying inherited claims and naming the resume point), or pause an active run safely with "pause".
disable-model-invocation: true
argument-hint: "[pause] [--work <id>]"
license: MIT
metadata:
  category: coordinate
  phase: any
  since: 0.4.0
---

# Pickup

Continue where work stopped without trusting stale claims, or stop at a safe boundary so it can be
continued later.

Notation: `cli` = `node "${CLAUDE_PLUGIN_ROOT}/dist/cli.mjs"`;
`<ledger>` = `--data-dir "${CLAUDE_PLUGIN_DATA}" --session "${CLAUDE_SESSION_ID}"`.

**Other skills named here:** only `debug` and `audit` can be started with the Skill tool. For any other, read
`${CLAUDE_PLUGIN_ROOT}/skills/<name>/SKILL.md` and follow it. In files read that way, CLAUDE_PLUGIN_ROOT, CLAUDE_PLUGIN_DATA
and CLAUDE_SESSION_ID stand for `${CLAUDE_PLUGIN_ROOT}`, `${CLAUDE_PLUGIN_DATA}` and `${CLAUDE_SESSION_ID}`.

## Procedure

**Resume** (default):
1. `cli run show` (or `--work <id>` from `$ARGUMENTS`). No run → `cli status` and the active work
   item; no work at all → say so.
2. Read `cli journal show --work <id> --tail 15`, `git status` and `git log --oneline -10`.
3. List **done** (VERIFIED, with the evidence it had) vs **pending** (everything else). `run show` marks tasks whose
   files changed since (stale), why an open task waits, and how a closed run was closed.
4. **Re-verify inherited claims:** this session has a new evidence ledger. Run the project's checks
   (the `verify` skill) before building on earlier "done" work. A claim that now fails: set the task
   back with `cli task set-status --work <id> --id <T> --status FAILED --reason "fails after resume"`
   (also when it was VERIFIED), and tell the user. The CLI names the tasks that wait for it; don't
   start or trust those until it is verified again. A stale task that still passes is set VERIFIED again (no
   attempt is used). `cli run check --work <id> <ledger>` lists what is left.
5. Tasks still IN_PROGRESS from the old session: their agents are gone. Collect any result file
   (`cli task collect`); otherwise `set-status FAILED --reason "interrupted"` and re-dispatch later.
6. Name the **resume point** and hand back to `/codeneym:orchestrate continue`.

**Pause** (`$ARGUMENTS` contains `pause`):
1. Finish the current atomic step; dispatch nothing new. If autonomy is armed:
   `cli run autonomy disarm --work <id> --reason "paused by user"`.
2. `cli run checkpoint --work <id> --note "paused: <state>" --next "<first action on resume>"`.
3. Offer a `wip:` commit of uncommitted work; commit only on a clear yes. Never push.

## Output contract

```text
PICKUP <work-id> · L<n> · playbook <name>
Done (inherited): T1 VERIFIED, … · Re-verified: `<command>` → pass | fail
Pending: T3 NOT_STARTED, T4 BLOCKED (<why>)
Resume point: <task or step> · Next: /codeneym:orchestrate continue
```

Pause: `PAUSED <work-id> · checkpoint recorded · next: <first action> · wip commit: yes | no`.
