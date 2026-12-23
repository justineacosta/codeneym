# Orchestration Autonomy and Recovery

> **Archived record, kept as written.** Approved and built. The CLI counts rounds and failures; paths and permissions of a contract are rules for Claude. Current: [Autopilot](../../USER_GUIDE.md#autopilot).

> Stage 3.1 design deliverable 10 · 2026-12-20 · Status: **design, awaiting approval**.

## 1. Controlled autonomy: when

| Appropriate | Human supervision required |
|---|---|
| A goal with a **checkable completion predicate** (e.g. `pnpm test` passes and `pnpm lint` clean; benchmark under X ms; all tasks in `run.json` VERIFIED) | goals without a predicate ("make it better") |
| Work inside the working tree on paths the user scoped | anything touching shared systems, deployment, credentials, money |
| Reversible steps (edits, local commits on a work branch with the user's yes) | always-human actions (security doc §4) |
| Explicitly armed (`/codeneym:autopilot`) | inferred from "just do it" |

Autonomy never bypasses permission prompts, sandboxing, guard decisions or approval rules. A request
for autonomy is not permission for irreversible actions. [R]

## 2. Autonomy contract (`run.json` → `autonomy`)

```json
{
  "goal": "All tasks in the plan VERIFIED",
  "predicate": { "type": "command", "run": "pnpm check", "expect": "exit 0" },
  "scope": ["src/**", "tests/**"],
  "limits": { "max_iterations": 20, "max_consecutive_failures": 3, "deadline": null },
  "ceiling": { "commits": "work-branch-only-with-yes", "push": false, "install": false, "network": false },
  "stop_conditions": ["always-human action needed", "scope exceeded", "3 consecutive failures", "predicate unverifiable", "user says stop"]
}
```

`autopilot` shows this contract and needs one clear yes. The CLI validates it (`run autonomy validate`).

## 3. Execution model (Claude Code-native, no background service)

- **In-session:** `orchestrate continue` runs one iteration: pick the smallest next unit, execute it
  via its playbook steps, verify, checkpoint and journal, then evaluate the predicate by **running
  it**. Repeat while turns allow.
- **Unattended pacing:** the user may start `/loop /codeneym:orchestrate continue` (Claude Code
  feature; only model-invocable skills run under `/loop` [V], hence `orchestrate` stays
  model-invocable). Each fire resumes from `run.json`.
- **Stop gate interplay:** the existing Stop hook still enforces evidence. Autonomy adds no new
  block, so there are no loops beyond the existing cap of 2 per generation.
- **Background delegation:** workers run as background subagents (default); the lead collects
  results each iteration.

## 4. Checkpoints, pausing, pickup

| Mechanism | What | Implementation |
|---|---|---|
| Checkpoint | after each phase/iteration: statuses, last verified generation, next unit, journal line | `cli run checkpoint` (atomic write) |
| Safe pause | `/codeneym:pickup pause` or "pause": finish the current atomic step, no new dispatch, checkpoint, resume note; `wip:` commit only with a yes | pickup skill |
| Session pickup | new session: digest shows active run → `pickup` reads run/journal/git, re-verifies inherited claims (ledger is per session), names the resume point | pickup skill + CLI |
| Recovery after interruption | uncommitted changes + `IN_PROGRESS` tasks → treated as IMPLEMENTED_NOT_VERIFIED; re-verify before continuing | recover.md |

## 5. Recovery and replanning (`recover.md`)

| Failure | Response | Limit |
|---|---|---|
| Task verification fails | re-dispatch with the failure (fresh agent) | 3 attempts, then BLOCKED + user |
| Agent error / no result | retry once; then main-thread fallback (labelled) | 1 retry |
| Unavailable capability (agent, tool, web, `gh`) | fallback path from the routing table; mark NOT CHECKED where nothing substitutes | no loops |
| Integration conflict | serialise the conflicting tasks; re-dispatch the later one with the conflict | 1 re-dispatch, then user |
| Plan invalidated (new facts) | replan via `plan`; record the change in the journal; re-approve if full track | approval rules |
| Predicate unverifiable | stop autonomy; report | — |
| 3 consecutive failed iterations | pause and report | — |

Incomplete work is always reported with exact statuses (never "mostly done").
