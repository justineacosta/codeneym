# Orchestration

Orchestration coordinates work that needs several steps or several agents. It starts only when you type
`/codeneym:orchestrate`.

## The pieces

| Piece | Role |
|---|---|
| `skills/orchestrate/SKILL.md` | the coordinator |
| `orchestration/*.md` | 12 modules, each read when its stage is reached |
| `playbooks/*.md` | 13 recipes |
| `principles/*.md` | short rules the playbooks and modules point to |
| `agents/*.md` | the workers |
| CLI `run`, `task`, `verdict`, `journal`, `check-bar`, `capabilities` | state and refusals |

## Flow

```mermaid
%%{init: {"theme":"base","themeVariables":{"darkMode":true,"background":"#121314","primaryColor":"#202122","mainBkg":"#202122","primaryTextColor":"#cccccc","textColor":"#cccccc","primaryBorderColor":"#1f6a8f","nodeBorder":"#1f6a8f","lineColor":"#1f6a8f","clusterBkg":"#121314","clusterBorder":"#333333","titleColor":"#cccccc","edgeLabelBackground":"#121314"}}}%%
flowchart TD
  req(["Request"]) --> und["Understand<br/>goal, constraints, risks"]
  und -- "continues an active run" --> cont["Continue<br/>next ready unit"]
  und -- "new work" --> route["Route<br/>level, playbook, track"]
  route -- "L0 or L1" --> direct(["Do it, or one skill or agent"])
  route -- "L2 and up" --> pb["cli capabilities,<br/>open the playbook"]
  subgraph big["L3 and L4"]
    plan["Plan and decompose<br/>contracts, graph, checkpoint"]
    gate["Approval gate"]
    disp["Dispatch to agents"]
    coll["Collect and scope check"]
    integ["Integrate"]
    plan --> gate --> disp --> coll --> integ
  end
  pb -- "L3, L4" --> plan
  pb -- "L2: run the steps" --> ver
  integ --> ver["Verify<br/>evidence, check-bar, review"]
  cont --> ver
  ver -- "all tasks done" --> chk["run check<br/>every condition"]
  chk -- "open" --> rec
  chk -- "none open" --> rep
  ver -- "failure" --> rec["Recover<br/>at most 3 attempts"]
  rec --> disp
  rep(["Checkpoint, report, close"])
```

## Levels

The first matching row from the top wins, capped by what you asked for. The lowest level that does the job is preferred.

| Level | Name | Chosen when | Mechanics |
|---|---|---|---|
| L4 | Extended multi-phase | spans sessions or about a day or more; more than about 3 independent workstreams; armed autonomy; several PRs | phases, checkpoints, journal, pickup/pause |
| L3 | Multi-agent | 3+ sizeable independent tasks; you asked for agents, arena, interrogation or parallel review; full track with delegation | contracts, graph, ownership checks, independent verification |
| L2 | Coordinated | several skills in one session | playbook steps as todos; at most reviewer/verifier agents |
| L1 | Single specialist | one skill or agent fits | route to it |
| L0 | Direct | question, explanation, tiny edit, one small function with its test | answer or do it |

Escalation and de-escalation are announced with the reason, for example `ROUTE: L2 → L3 (plan has 5 independent tasks)`.

## The ROUTE line

```
ROUTE: L<n> · playbook <name> · track <track> (<reasons>)
```

L0 and L1 omit the playbook. `cli capabilities` refuses to print the routing index without a level, a playbook (L2+) and a
reason of at least a few words, and a hook shows you the line it prints.

## Routing overlaps

| Choice | Rule |
|---|---|
| orchestrate vs a specialist skill | one-purpose request → the specialist |
| feature vs refactor | behavior changes → feature; must not change → refactor |
| bug-fix vs investigate | should be fixed → bug-fix; understand only → investigate |
| performance vs bug-fix | measurably slow → performance; wrong result → bug-fix |
| harden vs review | several independent reviewers → harden; one → review |
| autonomous-run vs multi-phase | autonomy only when armed by `/codeneym:autopilot` |
| pickup vs status | report only → status; resume or pause → pickup |
| arena vs prototype | cheap variants → prototype; judged bake-off you agreed to → arena |

No playbook fits → custom phases, announced as `ROUTE: L3 · custom phases (<why>)`.

A playbook may hand off to one of its `next` playbooks. The CLI refuses a hand-off outside that list, or a repeat,
without `--reason`. Runs whose chain includes a level-4 playbook, or a custom one, may move freely.

## What a run keeps

`run init` records the commit the run starts from (the **base**), and, when given, the request, the task type, the reason for the
route and the risks. It names work that isn't committed yet, which is part of the run's change. The highest level and track the
run ever had count: lowering them later takes no condition away. Running `run init` again records such a change in the journal.

Runs made by 0.4.0-rc.3 or earlier have none of this. There the newer rules print a `WARNING:` instead of refusing, and what
isn't on record is `unknown`.

## Decompose

1. One task = one reviewable change with its own check.
2. A task depends on another only if it uses its output.
3. Every implementer task lists the files it may change. Lockfiles, generated files and shared config go to one integration task.
4. Owner: implementer (default), verifier, researcher, or `main`.
5. `task import` from the plan, fill the gaps, `task validate`.
6. **Throughput checkpoint** (only if parallel work is wanted): blocking first steps, number of independent streams, shared
   mutable state, whether splitting is worth it.

Parallel is allowed only when streams ≥ 2, worth is `yes`, and shared state is `none` or `resolved: …`.

## Delegate

1. Pick the agent; the contract's `owner` must match.
2. `task dispatch` first. It refuses:

| Refusal | Code |
|---|---|
| already in progress, or a transition not allowed | `CN_TASK_TRANSITION` |
| dependency cycle | `CN_TASK_CYCLE` |
| a dependency isn't VERIFIED | `CN_TASK_DEPENDENCIES` |
| a fourth attempt | `CN_TASK_ATTEMPTS` |
| `maxParallel` reached; two browser testers; parallel writers without checkpoint or worktrees | `CN_TASK_SERIAL` |
| overlapping or unlisted files | `CN_TASK_OVERLAP` |
| a task it builds on has changed since VERIFIED | `CN_TASK_STALE` |
| an agent or skill codeneym doesn't have | `CN_TASK_OWNER_UNKNOWN` |
| the project wants a stricter track for its files | `CN_TASK_TRACK` |
| blocked, or failed over permission, approval or security, and no `--decision` | `CN_TASK_UNDECIDED` |
| on the full track, no approval of the contract as it is | `CN_TASK_UNAPPROVED` |

3. The agent prompt is at most 15 lines: read `worker.md`, then the contract; where to write the result; the constraints.
4. `task collect` (with `--from <worktree>` for worktree workers) validates the result and compares the files that really
   changed with the task's files.

## Worker rules

The task contract is the whole task. Stay inside the listed files. Questions and approvals go back to the lead as
`BLOCKED`. Never push, publish, install, migrate or change settings. Run the verification and quote the outcome. Claim
only `IMPLEMENTED_NOT_VERIFIED`, `BLOCKED` or `FAILED`.

## Parallel work

Serial is the default. Read-only agents may run together. Parallel writers need all of: an allowing checkpoint, disjoint
listed files, `isolation: worktree`, and a worktree base that contains the current work. Claude Code builds agent
worktrees from the default branch unless your settings have `"worktree": { "baseRef": "head" }`.

## Integrate

- Decide every scope violation: `task scope --decision accept|drop`.
- `task integrate` copies a worktree task's own files into the main tree, committed or not. It commits nothing. If the
  main tree changed one of those files too, it writes nothing and names them.
- Run the main check after each integration.
- Contradictory reviews are ruled on with a reason (`decisions add`) or brought to you.

## Verify

| Situation | Review | Extra |
|---|---|---|
| L0–L1 | per the track | none |
| L2 quick | optional | none |
| L2 standard or full | `review` with `codeneym:reviewer` | `audit` if a risk escalator applies |
| L3 per task | reviewer, never the author | verifier for long suites |
| L3/L4 integrated change | review with lenses | `audit` if a risk escalator applies |
| contested, high-risk, or harden | as above | `interrogate` |

`task set-status --status VERIFIED` is refused unless:

1. any scope violation has been decided;
2. the ledger for this session says `verified` or `waived`, including the checks the contract names that codeneym
   recognizes (unrecognized ones are listed as not confirmed);
3. the ledger generation isn't older than the dispatch;
4. at L3+, the latest verdict by someone other than the owner approves;
5. the reviewed diff of the task's files equals their current content;
6. if the verdict names one of codeneym's agents and this session has a record, that agent finished after the task started.
   Where the record can't tell (another session, a person, the lens workflow), the reply calls the review unconfirmed.

A task whose result came from a worktree also needs its changes in the main tree (`task integrate`, or `task integrate
--by-hand --reason` after a merge by hand). A read-only task without files is accepted with `--reason` alone, and is always shown as
"accepted, no code".

The check counts only if it ran on the files as they are: codeneym records which files each check ran on. A check that rewrites
source files while it runs has to run once more.

VERIFIED holds for those files. When they change, `run show` marks the task **stale** and tasks that depend on it wait. Run the
checks (at L3+ get a new review) and set VERIFIED again; no attempt is used.

If the lead edits a worker's files after collecting them, the lead counts as an author and its approval doesn't count.
The level recorded at dispatch is used too, so lowering the run's level doesn't remove the review.

## Task states

```mermaid
%%{init: {"theme":"base","themeVariables":{"darkMode":true,"background":"#121314","primaryColor":"#202122","mainBkg":"#202122","primaryTextColor":"#cccccc","textColor":"#cccccc","primaryBorderColor":"#1f6a8f","nodeBorder":"#1f6a8f","lineColor":"#1f6a8f","clusterBkg":"#121314","clusterBorder":"#333333","titleColor":"#cccccc","edgeLabelBackground":"#121314"}}}%%
flowchart LR
  ns["NOT_STARTED"] --> ip["IN_PROGRESS"]
  ip --> inv["IMPLEMENTED_NOT_VERIFIED"]
  inv --> v(["VERIFIED"])
  ip --> bl["BLOCKED"]
  ip --> fa["FAILED"]
  inv --> fa
  inv --> ip
  v -- "check fails later" --> fa
  bl --> ip
  fa --> ip
  fa --> bl
  ns --> de["DEFERRED"]
  bl --> de
  fa --> de
  de --> ns
```

| From | To |
|---|---|
| NOT_STARTED | IN_PROGRESS, DEFERRED |
| IN_PROGRESS | BLOCKED, FAILED, IMPLEMENTED_NOT_VERIFIED |
| BLOCKED | IN_PROGRESS, DEFERRED |
| FAILED | IN_PROGRESS, BLOCKED, DEFERRED |
| IMPLEMENTED_NOT_VERIFIED | VERIFIED, FAILED, IN_PROGRESS |
| VERIFIED | FAILED (a check failed later) |
| DEFERRED | NOT_STARTED |

`IN_PROGRESS` is set only by `task dispatch`. BLOCKED, FAILED and DEFERRED need `--reason`.

## Finishing a run

`run check` answers each condition with `pass`, `accepted`, `fail`, `stale`, `waived`, `unknown` or `not applicable`, and says what
to do about the open ones (`fail`, `stale`, `unknown`). It changes nothing.

| Condition | What it asks |
|---|---|
| `tasks` | at least one, each VERIFIED or DEFERRED, not all DEFERRED (an autopilot run without tasks: its goal recorded as reached) |
| `current` | VERIFIED tasks' files haven't changed |
| `scope` | no open decision about files outside a task |
| `integrated` | nothing is left in a worktree |
| `checks` | the checks passed on every changed file since the base, in this session |
| `review` | at L3+ or the full track: an independent approval of exactly the change since the base |
| `audit` | with a recorded risk: an `audit` verdict by `codeneym:security-auditor` on it |
| `track` | the run's track is enough for the changed files |
| `approval` | on the full track: every task was approved |

`workspace update --phase done` refuses while a condition is open. With `--reason` the run closes "with open points", which
`run show` and the journal keep. A closed run records its files; `run check` then says whether they are still the same.
`abandoned` needs nothing, and setting a run back to `active` removes the closing record.

**Phases.** `run handoff` with the ledger options moves the base to the current commit when nothing is open or uncommitted, so
the next phase is reviewed by itself. Otherwise it says why the base stays.

## Recover

| Failure | Response | Limit |
|---|---|---|
| verification fails | mark FAILED, re-dispatch to a fresh agent with the failure | 3 attempts, then BLOCKED and you |
| agent error or no result | retry once, then the main thread, labelled "not independent" | 1 |
| tool unavailable | fallback; otherwise NOT CHECKED | no loops |
| integration conflict | serialize; re-dispatch the later task | 1, then you |
| plan proved wrong | replan; re-approve on the full track | |
| interrupted session | treat work as unverified; collect and re-verify | |
| same fix failed twice | question the task, test or design | then ask |

## Approvals

Always yours, never delegated or autonomous: push, force anything, publish, deploy, deleting files git has no copy of or
outside the work item, shared data migrations, changes outside the project, settings or credentials, spending money,
sending messages. A delegated task never needs less approval than its parent. `run decline` records a "no" that every
later contract lists. A hedged answer isn't a yes.

A task with more than 2,000 files keeps one digest for all of them, so it can still go stale, but not say which file.
The approval covers the contract's title, owner, dependencies, files, isolation, permissions, approval list, skills and text.

On the full track the user's yes is recorded with `run approve --note "<their words>"`; Claude Code asks you to confirm that
command. A contract that changes afterwards needs a new one. Inside the scope of an armed autopilot, arming counts.

## Autonomy

`/codeneym:autopilot` writes `autonomy.json`, shows it and arms it after one clear yes.

| Field | Rule checked by the CLI |
|---|---|
| `goal` | a sentence |
| `predicate` | a command, or `tasks-verified` |
| `scope` | at least one path glob; not the whole project, not outside it |
| `limits.max_iterations` | 1–100 |
| `limits.max_consecutive_failures` | 1–5 |
| `limits.deadline` | null or ISO date-time |
| `ceiling` | `push` must be `false`; `commits` `none` or `work-branch-only-with-yes` |

Loop: smallest next unit → verify → checkpoint → run the predicate → `run autonomy tick --outcome pass|fail|done`. It
stops at the goal or a limit. `done` is refused when the CLI can see the goal isn't reached (open tasks, or the
predicate command has no pass on the current code). For a predicate it doesn't recognize as a check, `done` is accepted
and marked self-reported. At each `tick` the CLI compares the files with
those at arming: a change outside `scope`, by any tool, stops the run. An edit tool outside the scope is reported to Claude at
once. While a run is armed, `git push` and `gh pr create` are denied, and `git commit` if `ceiling.commits` is `none`.
`install` and `network` still rely on Claude.

## Report

Outcome, ROUTE line, tasks with exact statuses, evidence table, verdicts with patch-id prefix, `NOT CHECKED`, open
decisions, and a final checkpoint.
