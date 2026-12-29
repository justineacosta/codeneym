# Troubleshooting

Start with `/codeneym:doctor`.

## Installation and hooks

| Symptom | Likely cause | Fix |
|---|---|---|
| `hooks: no ledger` | plugin enabled mid-session, hooks disabled by policy, Node missing, or a surface without plugin hooks | restart the session; check Node and settings |
| Evidence "unknown" in status | no data dir or session, or hooks inactive | `/codeneym:doctor` |
| data folder not writable | permissions | fix folder permissions |
| Changes to the plugin have no effect | the installed copy runs from the cache | use `--plugin-dir`; rebuild |

## Evidence

| Symptom | Cause | Fix |
|---|---|---|
| Tests passed but still "unverified" | piped, `;`, `\|\|`, background, or unknown runner | run the command directly |
| "passed, but no test has run on this code" | only a linter or type checker ran | run the tests; without tests, list your checks in `verify.commands` |
| Tests passed but aren't recorded | the output says no test ran, or a flag such as `--passWithNoTests` allows that | run them without the flag, and check the filter |
| "not run yet on this code" names a package's check | that package is an area and was edited | run it, or a check of the whole project |
| Not sure why something doesn't count | | `cli explain --command "…"` |
| Your command is never recorded | not on the built-in list, or `verify.commands` is set and doesn't include it | add it to `verify.commands` |
| Built-in runners stopped counting | `verify.commands` replaces the list | list every check |
| Verified, then stale | a later edit, including by a formatter or script | run the check again |
| `failed` although another check passed | a failure clears only when the same check passes | make that one pass |
| Editing docs never needs checks | `**/*.md` and `docs/**` are ignored by default | set `evidence.ignore` if you want otherwise |
| `CN_LEDGER_SESSION_UNKNOWN` | CLI run by hand | pass `--session` |

## Orchestration

| Message | Meaning | Do |
|---|---|---|
| `CN_TASK_DEPENDENCIES` | a dependency isn't VERIFIED | finish it first |
| `CN_TASK_OVERLAP` | files overlap or aren't listed | list files; serialize |
| `CN_TASK_SERIAL` | parallel not allowed | checkpoint and worktrees, or wait |
| `CN_TASK_ATTEMPTS` | three attempts used | decide: new task or change the plan |
| `CN_TASK_SCOPE` | files outside the task changed | `task scope --decision accept\|drop` |
| `CN_TASK_UNVERIFIED` | no current passing check | run the named checks |
| `CN_TASK_REVIEW_REQUIRED` | no current independent approval, or the named agent never finished | get a review of the current files |
| `STOP: changed outside the scope` | an autopilot run changed files its contract doesn't name | look at them; undo them, or arm a new contract |
| `CN_INTEGRATE_CONFLICT` | main tree changed the same files | merge by hand or re-dispatch |
| `CN_VERDICT_STALE` | code changed since the review | review again |
| `CN_BAR_LOWERED` | new skips, suppressions or deleted tests | justify or undo |
| `CN_RUN_UNFINISHED` | closing with an open condition | `run check` says what to do; `--reason` closes with open points |
| `CN_TASK_STALE` | a task it builds on changed after VERIFIED | verify that one again |
| `CN_TASK_UNAPPROVED` | full track, no approval of this contract | after your yes, `run approve` |
| `CN_TASK_UNDECIDED` | the last attempt left a decision open | decide, then `task dispatch --decision` |
| `CN_TASK_NOT_INTEGRATED` | the worktree's changes aren't in your tree | `task integrate`, or `--by-hand` |
| `run check` says `unknown` for `checks` | a check ran where its result can't be read, or the ledger options are missing | run it by itself, with `--data-dir` and `--session` |
| `CN_POLICY_DISABLED` | project switched arena or autonomy off | respect it or change the config |
| A worker says code is missing | its worktree started from the default branch | set `worktree.baseRef` to `head`, or run serially |

## Guard

| Symptom | Fix |
|---|---|
| Asked too often about one kind of command | add the rule's name, in brackets in the question, to `skipRules` |
| Asked about every address | add hosts to `browserHosts` |
| A test fixture key is blocked | it asks in test and fixture paths; elsewhere use an environment variable |
| Broad delete denied | delete specific paths; this one can't be configured away |
| Guard never fires | check it's installed (`claude plugin list`) and Node is on `PATH` |

## Debugging

Turn on **Debug log**, reproduce, then read `<plugin data>/logs/codeneym.jsonl`. `ledger show --json` prints the whole
ledger.
