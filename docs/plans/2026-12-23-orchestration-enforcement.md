# Orchestration enforcement: implementation plan

> **For agentic workers:** use superpowers:executing-plans (this plan is executed in one session, task by task).

**Goal:** close the 19 reproduced gaps between what codeneym's orchestration promises and what its CLI enforces.

**Architecture:** decisions go into small pure modules in `src/lib/`; `src/cli/orchestration.ts` calls them. State stays in
`run.json`, with optional new fields.

**Tech stack:** TypeScript run by Node, `node:test`, git. No new dependencies.

**Spec:** [2026-12-23-orchestration-enforcement](../specs/2026-12-23-orchestration-enforcement.md)

## Global constraints

- git runs before `updateRun` takes its lock. Paths are compared with `relativeInside` and `samePlace`.
- Errors are one line with a code from `src/lib/errors.ts`; exit 8 means refused by a rule, 9 an invalid contract or result.
- New fields in `run.json` are optional, and are in `run.schema.json`.
- `pnpm build` before contract tests: they run `dist/`.

## Files

| File | Change |
|---|---|
| `src/lib/verdicts.ts` (new) | who counts as whom; whether verdicts add up to an approval |
| `src/lib/worktree.ts` (new) | base of a worktree, observed changes, bringing files over |
| `src/lib/plan.ts` | reading `Files:`, `Depends on:` and other fields |
| `src/lib/task.ts`, `src/lib/run.ts` | contract gaps, result rules, ready tasks, autopilot scope |
| `src/cli/orchestration.ts`, `src/cli/commands.ts` | the commands |
| `tests/unit/enforcement-lib.test.ts`, `tests/contract/orchestration-enforcement.test.ts` (new) | the tests |

## Review focus

- A worker that commits in its worktree, or merges the main branch there: only its own changes are observed and brought.
- A file that isn't UTF-8, is new or was deleted: integration reproduces it byte for byte, or removes it.
- The main tree has uncommitted edits in a file to integrate: nothing at all is written.
- The tree was already dirty at dispatch: earlier edits aren't blamed on the worker.
- A `run.json` from an older version, without the new fields: every command still works.

## Tasks

### Task 1: Verdicts and authors

- Files: `src/lib/verdicts.ts`, `src/cli/orchestration.ts`
- Produces: `actor(name: string): string`, `sameActor(a, b): boolean`,
  `approval(verdicts: Verdict[], kinds: Verdict["kind"][]): { verdict: Verdict | null; objection: Verdict | null }`
- [x] Tests: `implementer`, `Codeneym:Implementer` and `implementer 2` don't count for owner `codeneym:implementer`, nor
  `lead` for `main`; interrogate `approve` after review `changes` is refused; interrogate `changes` after review
  `approve` is refused; an approval for T1 or by the implementer isn't enough for `verdict check`; lowering to L2
  after dispatch still needs a review; an approval without the task's files is refused.
- [x] Implement; `RunTask.dispatch.level` stores the level.

### Task 2: Observed changes, scope and results

- Files: `src/lib/worktree.ts`, `src/lib/task.ts`, `src/cli/orchestration.ts`, `src/lib/errors.ts`
- Produces: `snapshot(root): TreeState | null`, `changedSince(cwd, from: TreeState): string[] | null`,
  `worktreeBase(root, wt): string`; `RunTask.dispatch.tree`, `RunTask.worktree`; `CN_TASK_SCOPE`; `task scope`
- [x] Tests: an unreported edit outside the task is a violation, in the main tree and in a worktree; edits made before the
  dispatch aren't; VERIFIED is refused until `accept` (then a review of those files is needed) or `drop` (refused while
  they are changed); attempt 2 without a result can't be collected; an old result in a worktree is refused; empty or
  template Evidence is invalid.
- [x] Implement.

### Task 3: Evidence, "done" and the smaller rules

- Files: `src/lib/run.ts`, `src/lib/task.ts`, `src/cli/orchestration.ts`, `src/cli/commands.ts`
- Produces: `CN_AUTONOMY_UNPROVEN`, `CN_RUN_UNFINISHED`; `unfinished(r): string[]`
- [x] Tests: a lint pass isn't enough when the contract names `pnpm test`; an unknown command is named as not confirmed;
  `done` with an open task is refused; closing a run with open tasks needs `--reason`; scopes `.`, `./**`, `*` are
  refused; FAILED → BLOCKED works; a task with no attempts left isn't ready; two researchers run side by side, two
  writers in the main tree don't; unknown playbooks and hand-offs outside `next` are refused.
- [x] Implement.

### Task 4: Plans and contracts

- Files: `src/lib/plan.ts`, `src/lib/task.ts`, `src/cli/orchestration.ts`
- Produces: `field(body, name): string[]`, `planFiles(items): string[]`, `planDepends(items): string[]` (throw `CnError`
  `CN_PLAN_MALFORMED`), `contractGaps(body): string[]`
- [x] Tests: `Tasks 1 and 2`, `Task 1, 2`, `1, 2`, `Tasks 1-3`, `T1 & T2`, `none`, and `the parser` (error); files with notes,
  nested lists, `app/(auth)/page.tsx`; files and dependencies edited in a contract show in `graph`, `conflicts` and
  `run show`; a cycle made that way is refused; dispatch refuses template text and an implementer without files.
- [x] Implement.

### Task 5: Integration

- Files: `src/lib/worktree.ts`, `src/cli/orchestration.ts`
- Produces: `bringFiles(root, wt, base, files): { copied: string[]; deleted: string[]; conflicts: string[] }`;
  `CN_INTEGRATE_CONFLICT`; `task integrate`
- [x] Tests: uncommitted and committed work arrives; new, deleted and non-UTF-8 files; a conflict writes nothing;
  repeating it changes nothing; refused with an undecided scope or a writer in the main tree; afterwards the task can be
  reviewed and VERIFIED.
- [x] Implement.

### Task 6: Documents

- Files: `docs/USER_GUIDE.md`, `docs/ARCHITECTURE.md`, `docs/TROUBLESHOOTING_AND_RELEASE.md`, `plugins/codeneym/CHANGELOG.md`,
  `helpText()`, `run.schema.json`, and the lines in `orchestration/*.md` that describe a changed command
- [x] `pnpm build`, then `pnpm check` passes.
