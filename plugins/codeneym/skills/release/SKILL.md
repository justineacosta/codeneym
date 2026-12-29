---
name: release
description: Bring finished work to an integration point safely (pull request, local merge, keep the branch, or tag a release), after checking evidence and the review verdict.
disable-model-invocation: true
argument-hint: "[pr | merge | keep | tag <version>]"
license: MIT
metadata:
  category: finish
  phase: release
  since: 0.2.0
---

# Release

Check that the work is verified and reviewed, present the integration options with their
consequences, wait for an explicit choice, and carry it out without destroying anything.

Critical rules:
- Never force-push, never delete uncommitted work, never publish packages unless explicitly asked.
- Unverified or failing work needs an explicit override from the user before any side effect.
- A hedged answer ("looks fine I guess") is not a choice: ask once for a clear one.

**Other skills named here:** only `debug` and `audit` can be started with the Skill tool. For any other, read
`${CLAUDE_PLUGIN_ROOT}/skills/<name>/SKILL.md` and follow it. In files read that way, CLAUDE_PLUGIN_ROOT, CLAUDE_PLUGIN_DATA
and CLAUDE_SESSION_ID stand for `${CLAUDE_PLUGIN_ROOT}`, `${CLAUDE_PLUGIN_DATA}` and `${CLAUDE_SESSION_ID}`.

## Inputs and preconditions

- Optional choice in `$ARGUMENTS`; otherwise ask.
- A git repository. The GitHub CLI is optional for pull requests (`gh --version`).

## Procedure

1. **Evidence**: `node "${CLAUDE_PLUGIN_ROOT}/dist/cli.mjs" ledger show --data-dir "${CLAUDE_PLUGIN_DATA}" --session "${CLAUDE_SESSION_ID}"`.
   Not `verified` → run the `verify` skill first, or ask for an explicit override (say what's
   unverified). No ledger → ask whether checks were run in this session; verify if unsure.
2. **Changelog and version** that this release needs are written now, before the review, so that they don't undo it.
   **Review**: confirm the review verdict for this work (standard/full). Open Blocker/Major → stop
   unless the user explicitly accepts them.
   **With a run**: `node "${CLAUDE_PLUGIN_ROOT}/dist/cli.mjs" workspace update --work <id> --phase done --data-dir "${CLAUDE_PLUGIN_DATA}" --session "${CLAUDE_SESSION_ID}"`
   closes it before anything is released. Refused → show what is open; `--reason` closes it with open points only
   if the user agrees.
3. **State**: `git status`, current branch, ahead/behind, uncommitted files. Uncommitted changes →
   ask whether to commit them (never discard).
4. **Options** (show the relevant ones with consequences):
   - **Pull request**: push the branch and open a PR (`gh pr create`) with a summary, evidence table
     and rollback note. Without `gh`: push and give the compare URL, or prepare the description.
   - **Merge locally** into the target branch (fast-forward or merge commit per project convention).
   - **Keep the branch** as is; print the summary.
   - **Tag a release**: release notes from
     `${CLAUDE_PLUGIN_ROOT}/templates/release-notes.md`, tag locally; push the tag only if asked.
5. **Wait** for an explicit choice. Then execute only that option.
6. **Release notes / PR body** include: changes, the output of
   `node "${CLAUDE_PLUGIN_ROOT}/dist/cli.mjs" ledger summary --data-dir "${CLAUDE_PLUGIN_DATA}" --session "${CLAUDE_SESSION_ID}"`
   unchanged (with a run: `--work <id> --base <ref>` adds the review), `NOT CHECKED:`, and a rollback note.
7. A work item without a run is marked done now: `node "${CLAUDE_PLUGIN_ROOT}/dist/cli.mjs" workspace update --work <id> --phase done`.

## Output contract

```text
Evidence: verified at gen <n> | override by user (<reason>)
Review: APPROVE | open findings accepted by user
Action taken: <PR URL | merge commit SHA | branch kept | tag name>
Release notes: <path or PR body>
Rollback: <how>
```

## Evidence and stop conditions

Done when the chosen action completed and its result (URL, SHA, tag) is shown. Stop before any
push, merge or tag without an explicit choice; on push rejection (never force); or when checks fail.

## Failure and recovery

- **Push rejected (non-fast-forward):** fetch and show the divergence; propose rebase or merge;
  never force.
- **Merge conflict:** stop, list conflicting files, ask how to proceed.
- **`gh` missing or unauthenticated:** fall back to pushing the branch (if allowed) and giving the
  compare URL.
