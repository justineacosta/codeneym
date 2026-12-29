# Advanced orchestrator evolution: final report

Nothing is committed. No live evaluation ran. The last rounds of work were not reviewed independently (see 13 and 15).

## 1. Summary

**Before.** `/codeneym:orchestrate` had levels, playbooks, task contracts, a CLI that guarded status changes, and evidence from
hooks. "Verified" meant that some check had passed at some point, and "done" was mostly an instruction: a run could be closed
after an untested edit, after a rejected review, or with no tasks at all.

**Now.** VERIFIED and "done" are tied to the files as they are. Stale work blocks what builds on it, closing asks nine
conditions, a run survives interruptions and damaged files, and refusals name a next step. The existing engine was extended:
no new agent, playbook, status, state store or dependency.

**Principles.** What isn't known is `unknown`, never `pass`. A rule that mustn't depend on judgment sits in the CLI or a hook.
Older runs keep working: there the new rules warn.

## 2. The original lifecycle

```mermaid
flowchart LR
  u([User]) --> o["orchestrate skill<br/>route: level, playbook"]
  o --> p["plan and contracts"] --> d["task dispatch"] --> a["agents"] --> c["task collect"]
  c --> v["VERIFIED: a pass in the ledger,<br/>a review at L3+"] --> close["close: only open tasks checked"]
  h["hooks"] -- "exit codes" --> v
```

## 3. Components now

```mermaid
flowchart TD
  user([User]) <--> coord["Coordinator: orchestrate skill, main thread"]
  coord --> intake["Intake and decision:<br/>levels.md, routing.md, run init"]
  coord --> disc["Capability discovery:<br/>cli capabilities"]
  coord --> plan["Planning: plan skill, decompose.md"]
  plan --> play["Playbooks"] --> skills["Skills"]
  coord --> sched["Scheduler: task dispatch,<br/>ready and waiting"]
  sched --> agents["Agents"]
  coord --> cli["CLI"]
  cli --> state[("Task and run state:<br/>run.json, journal")]
  hooks["Hooks"] --> ev[("Evidence: session ledger")]
  agents -- "results" --> cli
  cli --> review["Review and audit verdicts"]
  ev --> gate["Completion: run check"]
  state --> gate
  review --> gate
  gate --> coord
```

## 4. Workflow

```mermaid
flowchart TD
  r([Request]) --> i["Intake: goal, constraints"] --> cl["Classify: level, track, type, risks"]
  cl -- "L0, L1" --> direct([do it, or one specialist])
  cl --> cap["cli capabilities"] --> pl["Plan and contracts"] --> val{"task validate"}
  val -- "gaps" --> pl
  val --> appr{"full track?"}
  appr -- "yes" --> ok["run approve, user confirms"] --> sch
  appr -- "no" --> sch["Ready tasks"]
  sch --> disp{"task dispatch"}
  disp -- "stale, unapproved, undecided,<br/>overlap, owner, track" --> fix["settle what it names"] --> disp
  disp --> col["task collect"] --> int["task integrate"] --> ver{"set-status VERIFIED<br/>evidence on these files"}
  ver -- "no" --> rec["recover: at most 3 attempts"] --> disp
  ver -- "L3+" --> rev["review, audit"] --> chk
  ver --> chk{"run check"}
  chk -- "fail, stale, unknown" --> rec
  chk --> done["close; report"]
  chk -- "user accepts open points" --> open["close with open points"]
```

## 5. Routing

| Concept | Meaning | Enforced |
|---|---|---|
| level L0–L4 | how much coordination | the CLI wants a route; the choice is judgment |
| track quick, standard, full | how much risk process | the project's minimum is checked at dispatch, scope and `run check`; full wants approval |
| autonomy | whether an armed autopilot runs | scope, limits, push and commit |
| type | what was asked for | recorded only; says nothing about risk |
| risks | escalators such as `auth` | a recorded risk requires an audit |
| playbook | the recipe | minimum level warned at `run init`; hand-offs checked |

Examples: "rename a helper" is L0. "Fix this failing test" is L1 `debug`. "Add CSV export with its API and tests" is
`L2 · feature · standard`. "Move billing to a new provider" is `L4 · multi-phase · full`, risk `payments`.

## 6. Planning

Tasks form a graph without cycles (`Depends on`). Each has a contract with objective, criteria, verification, owner and files.
Two tasks on one file need an order. The plan-critic is used by playbooks, not required by the CLI. On the full track an
approval records a hash of each contract, so a changed contract needs a new yes. Everything is kept in `.codeneym/run/<id>/`.

## 7. Agents

| Agent | Role | Tools | Used in |
|---|---|---|---|
| implementer | one task, test first | read, edit, shell | dispatch |
| reviewer | independent review | read | verify |
| interrogator | prove failures by running | read, shell | harden, verify |
| plan-critic | gaps in specs and plans | read | plan |
| researcher | external facts | read, web, Context7 | plan, investigate |
| security-auditor | threats; the only `audit` that counts | read | verify |
| verifier | run checks, report | read, shell | verify |
| browser-tester | a running page | read, Playwright | verify |

Input is a contract or a review package; output is a result file or findings. The contract names the owner, and an unknown
agent or skill is now refused. Assignment is the coordinator's choice; no agent's tools changed.

## 8. Scheduler

A task is ready when its dependencies are VERIFIED and current. `run show` lists why any other waits, using the same rules
that dispatch applies. Serial is the default. Parallel writers need a throughput checkpoint, disjoint files and worktrees, at
most `maxParallel` (4). `task integrate` copies a worktree task's files and writes nothing on a conflict.

## 9. Assurance

1. **Evidence:** hooks record each check's exit code, with a hash of the files it ran on. A line whose result can't be read is
   kept as not known.
2. **VERIFIED:** the task's files must be the ones the checks ran on; at L3+ an independent review of them.
3. **Invalidation:** a changed file makes the task stale, and dependents wait.
4. **Review binding:** a patch-id and a digest of the changed files, which also sees whitespace.
5. **Completion:** `run check`, closing and the end of a phase ask the same nine conditions.

## 10. State

| Kind | Values | Set by |
|---|---|---|
| execution | NOT_STARTED, IN_PROGRESS, BLOCKED, FAILED, IMPLEMENTED_NOT_VERIFIED, VERIFIED, DEFERRED | CLI; transitions unchanged |
| verification | verified, waived, accepted (no code); and current, stale or unknown | CLI |
| review | approve, changes, reject, on one exact diff | CLI records; an agent or person judges |
| approval | a contract hash, or the armed autopilot's scope | CLI; Claude Code asks you |
| run | active, done (complete or with open points), abandoned | CLI |

Instruction only: choosing level, playbook and track; following a playbook; asking before always-human actions; a worker's
permissions.

## 11. Recovery

A task has three attempts, and each is kept with its outcome and category. Failures about permission, approval or security,
and BLOCKED tasks, wait for a decision. A VERIFIED task that went stale is renewed without an attempt. A damaged `run.json` or
`state.json` is reported and left as it is. Status changes are decided under a lock. `pickup` re-verifies inherited claims.

## 12. Security

Read-only agents can't edit. Paths are compared by real place. Project files can only tighten settings and are treated as
data. Free text kept in a run is redacted. Claude Code asks you before an approval or an arming is recorded. An armed run
stops on changes outside its scope and can't push. Not protected: someone who edits `run.json` by hand, and a repository that
commits one.

## 13. Test results

`pnpm check` on the final tree; see the end of this section for the numbers.

| Category | Where | Result |
|---|---|---|
| existing and new tests | `pnpm check` (`test:plugin`, `test:eval`) | pass |
| DAG, scheduler | `task-stale`, `current`, orchestration tests | pass |
| routing | `run-route`, capability checks | pass |
| agents | `task-contracts`, agent checks | pass |
| integration | `task-integrate`, `task-worktree` | pass |
| evidence | `tested-files`, `task-evidence`, `failures`, `run-check-unread` | pass |
| review, completion | `run-check*`, `run-close` | pass |
| recovery | `task-attempts`, `run-state` | pass |
| backward compatibility | `run-older` on rc.3 runs; `run show` with 20 tasks: about 130 ms | pass |
| types, lint, build, links, secrets, eval data | `pnpm check` | pass |
| install | `pnpm smoke` | pass |
| bar | `check-bar --base d695d8b` | 3 findings, all false alarms |

The three bar findings are the suppression patterns of the bar checker itself, which appear in its built bundle.

Final `pnpm check`, after the review fixes below: 1,881 tests, 1,880 pass, 0 fail, 1 skipped (symlinks on Windows).

**Probes G1–G15** (the faults found before the work): each behaviour now has a test with the other result. The original ad hoc
probes weren't run again as scripts.

**Reviews.** Tasks 7–12 had independent reviews, and Task 12 several. Not reviewed independently: its last fix round and
Tasks 13–15. I read the Task 13 code and the line reader myself (not independent), found two bugs in closing (a refused
closing wrote phase `done`; the reason kept secrets) and fixed both, each with a test that failed first. No independent audit
of the whole diff ran.

**After the report, `/code-review high` found eight faults** that the above had missed, among them a gap in the guard and
in what an approval covers. All eight were fixed, each with a test that failed first (`review-fixes.test.ts`). The output
options rule is new: they no longer narrow a run, which changes two expectations in `failures.test.ts`. These fixes have
not been reviewed.

**NOT CHECKED:** live evaluations (the changed skill texts may change Claude's behaviour); a real session with the new
version; Linux and macOS; symlinks on Windows.

## 14. Changes

**Added:** `src/cli/orchestration/{approve,brief,check,init,standing}.ts`, `src/cli/tasks.ts`,
`src/lib/{check-run,current,fingerprint,task-evidence}.ts`, the run fixtures of rc.3, and the tests named above with their
helpers.

**Modified:**

| Files | Why |
|---|---|
| `src/lib/{ledger,tree,worktree,patch-id,git,paths}.ts` | record and compare the files behind a check or task |
| `src/lib/{verify-classifier,shell-tokenize}.ts`, `src/guard/bash-rules.ts`, `src/hooks/{evidence-recorder,commit-gate}.ts` | read shell lines more exactly |
| `src/lib/{run,task,workspace,config,errors,fsx,redact}.ts` | run records, damaged files, minimum tracks |
| `src/cli/**` | the new commands and refusals |
| `src/hooks/{waiver-gate,session-digest}.ts`, `hooks.json` | ask before approvals; report unreadable state |
| schemas, task result template | new optional fields |
| skills, modules, playbooks, both changelogs | name the new commands |
| `scripts/{build,build-config}.ts` | the CLI is five files |

**Deleted:** none. `dist/` is rebuilt. Documents in `docs/` were updated after you asked for it: architecture, orchestration,
hooks, guard, CLI, configuration, troubleshooting, security and the documentation changelog.

Existing tests that had to change are listed with their reasons in the work folder's `test-changes.md`.

## 15. Limits

- Which command is a check is read from text. Loops, `if`, `$(…)`, braces, `ssh`, `pwsh` or a pipe into a shell leave no
  trace. A heredoc's shell is recognised on its opening line only.
- `exit 0; pnpm test` counts as a pass although the test never runs.
- `cmd /c` inner commands otherwise follow Bash quoting.
- A comment or folder form can make honest work count for nothing: `cd "app/[id]" && pnpm test`.
- `(pnpm test)` never counts; more than 50 unreadable checks need a waiver.
- That a command moved to the background is recognised rests on response field names that couldn't be confirmed.
- Hidden forms of `run approve` or arming can pass the question.
- Worktree integration below L3 has the gaps listed in the spec's rulings.
- A closed run also turns stale after a new file, including a document written later.
- Older runs can't get a base, so several conditions stay `unknown` there.
- Release work is left: version, tag, and the live evaluations.

**Rulings made while building, still to be confirmed by you:** see "Rulings made while building" in the work folder's
`spec.md`, and: a later waiver covers an unreadable check; `||` is treated as unreadable.

## 16. Definition of done

| State | What |
|---|---|
| Completed | criteria of Tasks 1–15, tests, checks, changelogs, documents |
| Partially | Task 16: review and audit were my own for the last part, not independent with all lenses |
| Deferred | live evaluations, version and release |
| Not applicable | the spec's non-goals: retry budgets per issue, learning across runs |
| Blocked | none |
