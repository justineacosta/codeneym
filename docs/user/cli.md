# Helper CLI reference

`plugins/codeneym/dist/cli.mjs` is a single bundled Node script with no dependencies. codeneym's
skills call it for deterministic work (work items, task briefs, review packages, the evidence
ledger). You can run it by hand too:

```powershell
node <plugin root>/dist/cli.mjs help
```

Inside skills the path is written as `${CLAUDE_PLUGIN_ROOT}/dist/cli.mjs`, which Claude Code
substitutes. The plugin data folder (`--data-dir`) and session id (`--session`) are substituted the
same way. If `--session` is missing, or still reads `${CLAUDE_SESSION_ID}`, the CLI falls back to
`.codeneym/run/.session`, which the session hook writes when `.codeneym/run/` exists.

| Command | Purpose | Exit codes |
|---|---|---|
| `workspace init --title <text> [--work <id>] [--track quick\|standard\|full]` | Create `.codeneym/run/<id>/` with `state.json`, and `.codeneym/.gitignore` | 0 · 2 not a git repo or bad args |
| `workspace update --work <id> [--phase] [--track] [--status] [--spec] [--plan] [--tasks <n>] [--task-done <n>]` | Update the work item | 0 · 1 unknown work item · 2 bad value |
| `workspace list` | List work items | 0 |
| `brief --plan <path> --task <n> --work <id>` | Extract global sections + task *n* into `task-<n>-brief.md` | 0 · 1 task not found · 2 malformed plan or path outside the repo |
| `review-package --base <ref> [--head <ref>] --work <id> [--paths a,b]` | Write `review-<n>.md` (commits, diff stat, diff with 10 lines of context, contract pointers; secrets redacted) | 0 · 1 empty diff · 3 invalid range |
| `decisions add --work <id> --finding <id> --decision rejected\|intended\|deferred\|fixed --reason <text>` | Append to `decisions.md` | 0 · 2 bad value |
| `decisions list --work <id>` | Print decisions | 0 |
| `ledger show --data-dir <dir> [--session <id>]` | Evidence state, generation and recent records | 0 · 4 no ledger (hooks inactive) |
| `ledger waive --data-dir <dir> [--session <id>] --reason <text>` | Record a waiver (≥ 15 characters) for the current generation | 0 · 2 reason too short · 4 no ledger |
| `status [--data-dir <dir>] [--session <id>]` | Enforcement, evidence and active work | 0 |
| `doctor [--data-dir <dir>] [--session <id>]` | Health checks | 0 healthy · 5 problems |
| `config validate` | Validate `.codeneym/config.json` | 0 · 6 invalid |

## Orchestration commands (0.4.0)

Used by the `orchestrate` skill and its playbooks ([orchestration guide](orchestration.md)). Exit
codes: 7 stale verdict or bar lowered · 8 refused by orchestration rules · 9 invalid contract,
result or autonomy file.

| Command | Purpose | Exit codes |
|---|---|---|
| `run init --work <id> --level 0-4 --playbook <name> [--goal <text>]` | Start (or reuse) the run for a work item | 0 · 1 no work item · 2 bad level |
| `run show [--work <id>]` | Level, playbook chain, task statuses, ready tasks, last checkpoint, autonomy | 0 · 1 no active run |
| `run checkpoint --work <id> --note <text> [--next <text>]` | Record a checkpoint with all statuses | 0 |
| `run throughput --work <id> --blocking <t> --streams <n> --shared <none\|resolved: …> --worth yes\|no` | Record the throughput checkpoint; parallel dispatch is allowed only when it passes | 0 |
| `run handoff --work <id> --playbook <name> [--reason <text>]` | Hand off to the next playbook; a repeat needs a reason | 0 · 8 repeat without reason |
| `run decline --work <id> --action <text>` | Record an action you declined; later contracts list it | 0 |
| `run autonomy validate\|set --file <json> [--work <id>]` | Validate or store an autonomy contract (stored unarmed) | 0 · 9 invalid |
| `run autonomy arm\|disarm\|show --work <id>` | Arm after your yes, disarm, show | 0 · 1 no contract · 8 switched off by config |
| `run autonomy tick --work <id> --outcome pass\|fail\|done` | Count an iteration; prints STOP at a limit | 0 |
| `task new --work <id> --id T<n> --title <t> [--owner] [--depends] [--files] [--isolation] [--arena] [--skills] [--objective] [--verify]` | Write a task contract | 0 · 8 unknown dependency or cycle, arena switched off |
| `task import --work <id> --plan <path>` | Contracts from a plan's `### Task <n>` sections (`Files:`, `Depends on:`, `Owner:`, `Verify:`) | 0 · 2 plan missing or malformed |
| `task validate --work <id> [--id T<n>]` | Check contracts (fields, sections, placeholders, dependencies) | 0 · 9 invalid |
| `task dispatch --work <id> --id T<n> [--data-dir] [--session]` | Mark IN_PROGRESS; refuses duplicates, unmet dependencies, overlapping files (a folder covers its contents), an implementer without files beside other tasks, parallel work without a checkpoint or worktree, the project's `maxParallel`, a fourth attempt | 0 · 8 refused |
| `task collect --work <id> --id T<n>` | Read the result file; reports files changed outside `files_owned` | 0 · 1 no result · 9 invalid result |
| `task set-status --work <id> --id T<n> --status <S> [--reason] [--data-dir] [--session]` | Change status; VERIFIED needs ledger evidence (and at L3+ an approving verdict by someone other than the owner; the latest such verdict decides, for the task's files as reviewed; the lead's own approval doesn't count once it changed those files after collecting them) | 0 · 8 refused |
| `task graph\|conflicts --work <id>` | Dependency order and ready tasks; file ownership overlaps | 0 · 8 cycle |
| `journal add\|show --work <id> …` | Append to or read `journal.md` | 0 |
| `verdict add --work <id> --kind review\|interrogate\|arena --result approve\|changes\|reject --base <ref> [--head] [--task] [--by]` | Record a verdict bound to the diff's `git patch-id` | 0 · 1 empty diff · 8 arena switched off |
| `verdict check --work <id> --base <ref> [--head] [--kind] [--task]` | Is there an approving verdict for exactly this diff? Without `--head`, new untracked files count | 0 current · 7 stale |
| `check-bar --base <ref> [--head <ref>]` | Flag new skipped tests, suppressions, deleted tests, fewer assertions. Without `--head`, new untracked files count | 0 clean · 7 findings |
| `capabilities --level <0-4> --playbook <name> --reason "<text>" [--track <t>] [--plugin-root <dir>]` | The `ROUTE:` line, then the routing index built from skill, agent, playbook and module files. L0 and L1 need no playbook. `--unrouted` prints the index alone | 0, 2 without a usable route |

Common flags: `--project <dir>` (default: the git root of the current directory) and `--json`
(machine-readable output with a `schema` field such as `codeneym.status/1`).

Errors go to stderr as one line starting with a code, for example `CN_PLAN_TASK_NOT_FOUND: …`.
The CLI never uses the network and writes only inside `.codeneym/` and the data folder. Git runs
without a shell, with argument arrays; refs that look like options are rejected.
