---
name: verify
description: Use before saying work is done, fixed or passing; before commits, PRs or releases; and when codeneym reports unverified changes.
when_to_use: Also for "does it work?". Applies to pasted code.
disable-model-invocation: true
argument-hint: "[what to verify: blank for the current change]"
license: MIT
metadata:
  category: prove
  phase: verify
  since: 0.1.0
---

# Verify

Turn "done", "fixed" and "passing" into claims backed by commands that ran after the last edit,
and say plainly what wasn't checked.

Critical rules (keep these even if the rest of this skill is cut short):
- No completion claim without a passing check **after the last edit**, a recorded waiver, or an
  explicit `NOT CHECKED:` line.
- Run checks directly (no pipes, no `;` or `||` after them) so their exit code is recorded.
- Never round up: "should work" is `NOT CHECKED`.

**Other skills named here:** only `debug` and `audit` can be started with the Skill tool. For any other, read
`${CLAUDE_PLUGIN_ROOT}/skills/<name>/SKILL.md` and follow it. In files read that way, CLAUDE_PLUGIN_ROOT, CLAUDE_PLUGIN_DATA
and CLAUDE_SESSION_ID stand for `${CLAUDE_PLUGIN_ROOT}`, `${CLAUDE_PLUGIN_DATA}` and `${CLAUDE_SESSION_ID}`.

## When to use

Use when:
- You're about to say work is complete, fixed, passing or ready.
- Before a commit, pull request, merge or release the user asked for.
- The stop gate reported edits since the last passing check, or a failed check that hasn't passed since.
- The user asks whether something works.

Don't use when:
- The ledger already says `verified` and nothing changed since (re-running identical passing
  checks wastes time; say "still verified at gen N").
- The work is analysis or review only and no code changed.

## Inputs and preconditions

- Target: `$ARGUMENTS` (blank means the current change in this session).
- The project's checks: `.codeneym/config.json` `verify.commands` if present; otherwise discover
  them (package scripts, Makefile, `pyproject.toml`, `go.mod`, `Cargo.toml`, CI workflow files,
  CONTRIBUTING). Never assume `npm test`.
- Read `${CLAUDE_PLUGIN_ROOT}/references/evidence.md` for the work states, the evidence table and
  waiver rules.

## Track behaviour

- **Quick:** run the focused test for the change plus the main check; one evidence line is enough.
- **Standard:** run every configured or discovered check (tests, type-check, lint); evidence
  table with one row per acceptance criterion.
- **Full:** run the full suite. For long or noisy suites (more than about a minute or 200 lines of
  output), delegate to `codeneym:verifier` so the output stays out of the main context. Evidence
  table covering every criterion and every plan task.

## Procedure

1. **Read the ledger** (skip if the CLI or Node is unavailable):
   `node "${CLAUDE_PLUGIN_ROOT}/dist/cli.mjs" ledger show --data-dir "${CLAUDE_PLUGIN_DATA}" --session "${CLAUDE_SESSION_ID}"`
   - `verified` and no edits since: report that and stop.
   - Exit code 4 (no ledger): hooks are inactive. Continue; your evidence is **self-reported**,
     so quote commands and the key output lines.
2. **List the claims** you intend to make (each acceptance criterion, "tests pass", "types
   check", "the bug no longer reproduces").
3. **Pick a check per claim.** Prefer the project's own commands. For a fixed bug, the
   reproduction test or command is mandatory. UI changes: the project's browser tests, or
   use the page as `${CLAUDE_PLUGIN_ROOT}/integrations/playwright.md` describes (more than a glance:
   `codeneym:browser-tester`). A page that opened isn't a page that works: only an expectation that was checked counts,
   and it doesn't replace the tests. No browser tool → `NOT CHECKED`.
4. **Run the checks in the foreground, directly**, e.g. `pnpm test`, `cd api && go test ./...`.
   Don't pipe into `tail`/`head`/`grep`, don't append `; echo` or `|| true`. If the output is huge,
   delegate to `codeneym:verifier` with the command list instead.
5. **Read the results.** Failures → don't claim done. If the failure is caused by this change,
   switch to the `debug` skill (or fix the obvious slip and re-run). If it predates the change,
   report it as pre-existing and ask whether to proceed.
6. **Re-read the ledger** to confirm the passing record is at the current generation (an edit
   after the run makes it stale; re-run).
7. **Write the evidence table** (format in `evidence.md`), then `NOT CHECKED:` lines for every
   claim without a passing check.
8. **Waive only when verification is impossible**, with a specific reason (≥ 15 characters):
   `node "${CLAUDE_PLUGIN_ROOT}/dist/cli.mjs" ledger waive --data-dir "${CLAUDE_PLUGIN_DATA}" --session "${CLAUDE_SESSION_ID}" --reason "<specific reason>"`
   and tell the user.

## Output contract

```text
EVIDENCE:
| Claim | Command | Outcome | Gen |
|---|---|---|---|
| <claim> | <command> | pass (<counts>) / fail (<first failure>) | <gen or —> |
NOT CHECKED:
- <claim>: <why, and how it could be checked>
State: verified at gen <n> | failing | waived (<reason>) | self-reported (hooks inactive)
```

Keep it short in the quick track (one `EVIDENCE:` line). Never describe failing or unchecked work
as done.

## Evidence and stop conditions

Done when every claim has a row with a passing outcome at the current generation, a waiver, or a
`NOT CHECKED:` line the user can see.

Stop and ask the user when:
- the baseline was already failing before the change;
- a check needs credentials, production data, paid services or hardware you don't have;
- making a check pass would require disabling, skipping or weakening tests or security checks
  (never do that silently);
- a check would have side effects beyond the working tree (migrations against shared databases,
  deployments, publishing).

## Failure and recovery

- **Command not found / wrong runner:** look again at the project's scripts; ask if two
  candidates conflict.
- **Flaky result:** run it up to three times, report the pass rate, and don't call it fixed on
  one green run.
- **Too slow:** run the focused subset now, mark the full suite `NOT CHECKED` with the reason,
  or delegate it to `codeneym:verifier`.
- **Hooks inactive (no ledger):** continue with self-reported evidence; suggest `/codeneym:doctor`.
- **Permission denied for a command:** report it; don't retry in a loop; offer the user the exact
  command to run.

## Rationalisations and reality

| Thought | Reality | Checkable signal |
|---|---|---|
| "It's a one-line change, no need to run anything" | One-line changes break builds too | ledger shows a pass after the edit |
| "The tests passed earlier" | Earlier isn't after the last edit | pass record's gen equals the current gen |
| "I'll pipe it to tail to keep the output short" | The pipe hides the exit code | command has no `\|` after the runner |
| "It should work" | That's a prediction, not evidence | the claim has a command and an outcome |
| "Skip the failing test, it's unrelated" | Then prove it's pre-existing | baseline run recorded before the change |

## Related

- `test-first` (red/green evidence while building), `debug` (when a check fails), `review`
  (independent judgment after verification), `release` (requires current verification).
- Agents: `codeneym:verifier` for long suites, `codeneym:browser-tester` for pages.
- Shared: `${CLAUDE_PLUGIN_ROOT}/references/definition-of-done.md`.
