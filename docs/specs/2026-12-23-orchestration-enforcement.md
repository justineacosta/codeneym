# Orchestration enforcement: design

- Status: **steps 1–3 are built** (2026-12-23). Step 4 hasn't been started; it needs its own yes, because it needs live evals.
- Plan: [2026-12-23-orchestration-enforcement](../plans/2026-12-23-orchestration-enforcement.md)

## Why

codeneym promises that VERIFIED means verified, that parallel work is safe and that an author doesn't approve their
own work. All 577 tests pass, yet 19 reproduced defects break those promises. Most have one cause: the CLI
trusts what a worker or Claude reports instead of looking.

## Goals

1. **CLI checks.** What the CLI can observe, it observes. VERIFIED, approvals and "done" can't be reached around the rules.
2. **Planning.** A plan is imported as written or refused; the graph always matches the contracts; a contract with
   gaps isn't handed out.
3. **Integration.** One command brings a worktree worker's changes into the main tree, committed or not.

**Not goals:** new skills, agents or playbooks; new levels or statuses; rewording skills and agents (step 4).
**Would be a failure:** a rule that legitimate work can't satisfy, or a command that overwrites someone's changes.

## Constraints

- No runtime dependencies, network calls or telemetry. Programs are started with argument lists.
- git runs before a lock is taken, not inside it.
- Runs started by an older version keep working: new fields in `run.json` are optional.
- Every fix has a test that failed before it.

## Approaches considered

| Approach | Trade-off |
|---|---|
| **Enforce in the CLI (chosen)** | certain and testable; VERIFIED is refused more often |
| Stronger wording in skills and modules | no code, but reminders were skipped in live runs (F-07), and it can't be tested without live evals |
| New verifier and integrator agents | more cost and coordination; an agent's report is again only a claim |

## Design

### 1. CLI checks

| Rule | How |
|---|---|
| Changed files are observed | `task dispatch` stores a snapshot of the tree (hashes only). `task collect` compares it with the tree, or a worktree with the commit it started from. The report is added to that, never used instead |
| Scope is decided before VERIFIED | files outside `files_owned` block VERIFIED and integration until `task scope --decision accept\|drop --reason`. *Accept* adds them to the task's files, so that the review covers them. *Drop* is refused while they are still changed in the main tree |
| A result belongs to its attempt | dispatch moves an earlier result aside; a result in a worktree must be newer than the dispatch |
| A result says something | Summary and Evidence can't be empty or still the template |
| Authors are recognised | names are compared without `codeneym:`, case or numbering; main, lead, coordinator and orchestrator are one person |
| A review is a review | from level 3 a task needs an approving `review` (for an arena candidate also `arena`). An interrogation can object, but can't replace or undo a review |
| The ship check covers the whole change | `verdict check` ignores approvals for single tasks, unless that task is the whole diff, and approvals by implementers or task owners |
| The rule at dispatch stays | lowering the level later doesn't remove the need for a review |
| The task's own check ran | commands in the contract's Verification that codeneym recognises need a pass on the current code. The others are named as not confirmed |
| An approval covers something | an approval of a diff without the task's files doesn't count |
| "Done" is checked | autopilot's `done` needs every task VERIFIED (`tasks-verified`), or a recorded pass if the command is a known check. A run with open tasks closes only with `--reason` |
| Smaller ones | whole-project scopes in other spellings are refused; playbooks must exist and follow `next` unless there is a reason; FAILED can become BLOCKED; a task without attempts left isn't "ready"; read-only agents may run side by side |

### 2. Planning

- `Depends on:` accepts lists, ranges and bare numbers. Text that can't be read is an error, not "no dependencies".
- `Files:` accepts notes and nested lists. Something that can't be a path is an error.
- Contracts of tasks that aren't running or finished are read again by `graph`, `conflicts`, `validate`, `dispatch` and
  `run show`. From dispatch on, the recorded values count, except the commands under Verification: they are read when
  VERIFIED is set, so that a wrong command can be corrected.
- `task dispatch` applies the same rules as `task validate`: no template text, no cycle, and an implementer has files.

### 3. Integration

`task integrate --work <id> --id T<n>` copies the task's own changed files from the worktree to the main tree. It
compares each file with the commit the worktree started from. If the main tree has its own changes to one of them, it
writes **nothing** and names the files. It never commits, and refuses while a task is writing in the main tree.

Copying files was chosen over `git merge` (needs commits that workers may not make) and over `git apply` (refuses files
with uncommitted changes, and patches as text can damage files that aren't UTF-8).

## Left open

- **Who gave a verdict** is still what Claude reports. A hook that records which agents ran could settle it; whether
  hook events show that hasn't been checked.
- **Read-only tasks can't become VERIFIED.** A research task changes nothing, so it has neither a check nor a diff to
  review, and tasks that depend on it never start. This was so before. A fix needs a weaker rule for such tasks, which is a
  decision of its own. Until then: do research before the task graph, not in it.
- **Step 4**, the contradictions in the instructions. Only lines that describe a changed command are updated now.
