# Parallel Execution, Swarm, Arena and Independent Review

> **Archived record, kept as written.** Approved and built, with stricter rules since: untracked files, folders, one lock for dispatch, and approvals tied to the task's own files (O-D15 to O-D23). Current: [Orchestration](../../ARCHITECTURE.md#orchestration).

> Stage 3.1 design deliverable 8 · 2026-12-20 · Status: **design, awaiting approval**.

## 1. Default: serial

Parallelism must buy throughput or confidence, not agent count. The default is **serial**. Parallel
dispatch needs a passing **throughput checkpoint**, recorded in `run.json` (adapted from Pstack's
Feature playbook):

1. **Blocking first steps:** what must land before anything else (shared types, schema)?
2. **Independent workstreams:** which tasks have no dependency path between them?
3. **Shared mutable state:** do the streams touch the same files, generated artifacts, lockfiles,
   databases, ports or global config?
4. **Smallest safe decomposition:** is splitting worth the integration cost (≥ 2 tasks of
   substantial size)?

Parallel only if (2) yields ≥ 2 streams, (3) is "none" or resolvable by ownership, and (4) is "yes".
Each item is answered, or marked `n/a: <reason>`.

## 2. Mechanisms

| Mechanism | What | When appropriate | When not | Implementation |
|---|---|---|---|---|
| **Parallel work** (swarm, partition) | independent tasks to separate workers | ≥ 2 independent tasks with disjoint files after the checkpoint | coupled code (one feature's internals), shared generated files, unclear interfaces | implementer per task, `isolation: "worktree"`, all dispatched in one message (background) |
| **Swarm, race** | same brief to N workers, first/best result | flaky reproduction hunts, search for a counterexample | anything that writes the same files without worktrees | read-only workers, or worktrees |
| **Read-only fan-out** | N readers (areas, lenses, questions) | investigation, review lenses, research | — | Agent tool (reviewer/researcher), or a workflow `pipeline()` (no tool restriction, D-04) |
| **Arena** | N independent attempts, held-back rubric, pick + graft | one-way-door design with real uncertainty, user agreed to cost | routine features (Pstack's "mandatory arena" rejected) | `arena` skill |
| **Interrogation** | adversaries prove failures by running code | pre-merge for risky/contested changes; harden playbook | trivial changes | `interrogate` skill, interrogator agents |
| **Specialized verification** | independent agent checks criteria | L3+: each task verified by someone other than its author; long suites | quick/L0 | verifier (checks), reviewer (criteria) |

## 3. Conflict prevention

| Hazard | Safeguard | Enforcement |
|---|---|---|
| Two tasks edit the same file | `files_owned` globs per task; `cli task dispatch` refuses dispatching a task whose globs overlap any IN_PROGRESS task | **deterministic (CLI)** |
| Concurrent writes in one working tree | parallel writers always get `isolation: "worktree"` | contract field `isolation: worktree`; `delegate.md` |
| Worktree base doesn't contain current work | Claude Code worktrees branch from the default branch unless the user set `worktree.baseRef: "head"` [V] | before parallel dispatch: work committed (checkpoint commit **with the user's yes**) and the setting present; otherwise **serial fallback**. `cli doctor` reports the setting |
| Shared resources (ports, DBs, caches, lockfiles) | checkpoint item 3; such tasks run serially | `decompose.md` |
| Lockfile/generated-file churn | generated files owned by one integration task | `decompose.md` |
| Scope violations | `cli task collect` compares `files_changed` with `files_owned` | deterministic report |
| Branch management | worker branches named `codeneym/<work-id>/<task-id>`; only the lead merges, never pushes without the user | `integrate.md` |
| Integration conflicts | lead merges worker branches one at a time onto the work branch; conflict → stop that merge, ask or re-dispatch with the conflict as context | `integrate.md` |
| Contradictory recommendations (e.g. two reviewers) | listed side by side with cases; lead rules with a reason (decisions.md) or asks the user | `integrate.md` |

## 4. Aggregation

- Every worker result carries status, evidence and files changed (result schema).
- Missing or malformed result → re-request once → recorded as a gap; **a gap is never a pass**
  (Pstack swarm rule).
- Dropouts: continue with N−1 and say so.
- The lead writes its own summary; raw worker output stays on disk.

## 5. Verdict binding

Review and interrogation verdicts are recorded with the `git patch-id` of the reviewed diff.
`release`/`ship` treat a verdict as current only if the patch-id still matches (rebase-safe; any
code change invalidates it). Implemented in the CLI (`run verdict add/check`). [R]
