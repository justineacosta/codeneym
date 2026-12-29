# CLI reference

```bash
node <plugin>/dist/cli.mjs <command> [options] [--json]
```

Skills use it; it is safe to run by hand. `--project <dir>` sets the repository (default: git root of the current
directory). With `--json`, errors are `codeneym.error/1` objects.

## Work items

| Command | Does |
|---|---|
| `workspace init --title <t> [--work <id>] [--track quick\|standard\|full]` | create `.codeneym/run/<id>/` |
| `workspace update --work <id> [--phase] [--track] [--status] [--spec] [--plan] [--tasks <n>] [--task-done <n>] [--reason] [--data-dir] [--session]` | update it. Closing a run with an open condition needs `--reason` |
| `workspace list` | list items |

Phases: orient, define, plan, build, verify, review, release, done. Statuses: active, done, abandoned.

## Plans and reviews

| Command | Does |
|---|---|
| `brief --plan <path> --task <n> --work <id>` | write `task-<n>-brief.md`; warns if the recorded plan changed |
| `review-package --base <ref> [--head <ref>] --work <id> [--paths a,b]` | write `review-<n>.md`: contract, commits, stat, redacted diff (truncated at 400,000 characters; new files included) |
| `decisions add --work <id> --finding <id> --decision rejected\|intended\|deferred\|fixed --reason <t>` | record a ruling |
| `decisions list --work <id>` | show rulings |

## Evidence and health

| Command | Does |
|---|---|
| `ledger show --data-dir <dir> [--session <id>]` | state, generation, last records |
| `ledger summary --data-dir <dir> [--session <id>] [--work <id> --base <ref> [--head <ref>]]` | evidence as Markdown, for a pull request |
| `ledger waive --data-dir <dir> [--session <id>] --reason <15+ chars>` | waive the current generation |
| `status [--data-dir] [--session]` | enforcement, evidence, work items |
| `doctor [--data-dir] [--session]` | health checks |
| `config validate` | check `.codeneym/config.json` |
| `config detect` | suggest `verify.commands` and `verify.areas` from the project's files; writes nothing |
| `explain --command <text>` | why a command counts as a check or doesn't (exit 1) |
| `statusline --data-dir <dir>` | the setting that shows the evidence state in the status line |
| `integrations` | outside tools and overlapping plugin skills; changes nothing |

## Runs

| Command | Does |
|---|---|
| `run init --work <id> --level 0-4 --playbook <name> [--goal <t>] [--request <t>] [--type <t>] [--risk <a,b>] [--track <t>] [--reason <t>]` | start a run; on an existing one, record a change of level, type, risk or track |
| `run approve --work <id> --note <t>` | record the user's yes to the tasks as they are |
| `run check --work <id> [--data-dir] [--session]` | every condition for calling the run finished; changes nothing |
| `run show [--work <id>]` | state, ready tasks, journal tail |
| `run checkpoint --work <id> --note <t> [--next <t>]` | snapshot statuses |
| `run throughput --work <id> --blocking <t> --streams <n> --shared <t> --worth yes\|no` | allow or refuse parallel work |
| `run handoff --work <id> --playbook <name> [--reason <t>] [--data-dir] [--session]` | move to another playbook; with the ledger options a finished phase moves the base |
| `run decline --work <id> --action <t>` | record a user's "no" |
| `run autonomy validate\|set --file <json>` | check or store a contract |
| `run autonomy arm\|disarm\|show --work <id>` | control it |
| `run autonomy tick --work <id> --outcome pass\|fail\|done [--data-dir] [--session]` | count an iteration |

## Tasks

| Command | Does |
|---|---|
| `task new --work <id> --id T<n> --title <t> [--owner] [--depends T1,T2] [--files a,b] [--isolation none\|worktree] [--arena <name>] [--skills] [--objective] [--verify <cmd>]` | write a contract |
| `task import --work <id> --plan <path>` | contracts from plan tasks |
| `task validate --work <id> [--id]` | find errors and unfilled template text |
| `task dispatch --work <id> --id T<n> [--decision <t>] [--data-dir] [--session]` | start a task |
| `task collect --work <id> --id T<n> [--from <worktree>] [--category <c>]` | take in the result |
| `task scope --work <id> --id T<n> --decision accept\|drop --reason <t>` | decide on out-of-scope files |
| `task integrate --work <id> --id T<n> [--by-hand --reason <t>]` | copy a worktree task's files, or record a merge by hand |
| `task set-status --work <id> --id T<n> --status <S> [--reason] [--category <c>] [--data-dir] [--session]` | change status |
| `task graph\|conflicts --work <id>` | dependency order; file overlaps |

Task ids look like `T3` or `T3.1`.

## Journal, verdicts, checks, routing

| Command | Does |
|---|---|
| `journal add --work <id> --event <t> [--actor] [--task] [--outcome]` | add an event |
| `journal show --work <id> [--tail <n>]` | read events |
| `verdict add --work <id> --kind review\|interrogate\|arena\|audit --result approve\|changes\|reject --base <ref> [--head] [--task] [--by] [--data-dir] [--session]` | record a verdict with its patch-id, and whether that agent was seen to finish |
| `verdict check --work <id> --base <ref> [--head] [--kind] [--task]` | is there a current approval of this exact diff by a non-author? |
| `check-bar --base <ref> [--head <ref>]` | find new test skips, lint or type suppressions, deleted tests, fewer assertions |
| `capabilities --level 0-4 --playbook <name> --reason <t> [--track]` | print the ROUTE line and routing index |

The patch-id (`git patch-id --stable`) survives a rebase that doesn't change the code; any code change alters it.

## Exit codes

| Code | Meaning |
|---|---|
| 0 | success |
| 1 | not found or empty |
| 2 | usage or environment |
| 3 | invalid git range |
| 4 | no ledger |
| 5 | doctor found problems |
| 6 | invalid config |
| 7 | stale verdict, bar lowered, or a run with open conditions |
| 8 | refused by orchestration rules |
| 9 | invalid contract, result or autonomy file |

## Error codes

| Area | Codes |
|---|---|
| Arguments | `CN_ARG_MISSING`, `CN_ARG_INVALID`, `CN_ARG_UNKNOWN_COMMAND`, `CN_ROUTE_MISSING`, `CN_PATH_OUTSIDE` |
| Git | `CN_GIT_NOT_A_REPO`, `CN_GIT_INVALID_RANGE`, `CN_GIT_EMPTY_DIFF`, `CN_GIT_FAILED` |
| Plan and work | `CN_PLAN_NOT_FOUND`, `CN_PLAN_MALFORMED`, `CN_PLAN_TASK_NOT_FOUND`, `CN_WORK_NOT_FOUND`, `CN_WORK_INVALID_ID` |
| Ledger | `CN_LEDGER_UNAVAILABLE`, `CN_LEDGER_SESSION_UNKNOWN`, `CN_LEDGER_LOCKED`, `CN_LEDGER_REASON_TOO_SHORT` |
| Config | `CN_CONFIG_INVALID`, `CN_CONFIG_UNREADABLE`, `CN_POLICY_DISABLED` |
| Run | `CN_RUN_NOT_FOUND`, `CN_RUN_CHAIN_REPEAT`, `CN_RUN_HANDOFF`, `CN_RUN_UNFINISHED`, `CN_STATE_UNREADABLE` (exit 9) |
| Task | `CN_TASK_NOT_FOUND`, `CN_TASK_INVALID`, `CN_TASK_TRANSITION`, `CN_TASK_DEPENDENCIES`, `CN_TASK_OVERLAP`, `CN_TASK_SERIAL`, `CN_TASK_ATTEMPTS`, `CN_TASK_UNVERIFIED`, `CN_TASK_REVIEW_REQUIRED`, `CN_TASK_SCOPE`, `CN_TASK_CYCLE`, `CN_TASK_STALE`, `CN_TASK_OWNER_UNKNOWN`, `CN_TASK_TRACK`, `CN_TASK_UNDECIDED`, `CN_TASK_UNAPPROVED`, `CN_TASK_NOT_INTEGRATED` |
| Result and autonomy | `CN_RESULT_MISSING`, `CN_RESULT_INVALID`, `CN_AUTONOMY_INVALID`, `CN_AUTONOMY_NOT_SET`, `CN_AUTONOMY_UNPROVEN`, `CN_INTEGRATE_CONFLICT` |
| Review | `CN_VERDICT_STALE`, `CN_BAR_LOWERED` |
| Other | `CN_INTERNAL` |
