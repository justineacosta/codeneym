# Evidence: how codeneym distinguishes claims from facts

A claim about code ("done", "fixed", "passing", "works") needs evidence: a command that was run
in this session, at the current state of the code, with its outcome.

## Work states (use these words)

| State | Meaning | Allowed wording |
|---|---|---|
| **Proposed** | Described or planned, not written | "I propose…", "the plan is…" |
| **Implemented** | Code written, not yet checked | "implemented, not yet verified" |
| **Tested** | A check ran | "ran `pnpm test`" plus the outcome |
| **Verified** | A check passed after the last edit and none is failing | "verified: `pnpm test` passed (gen 4)" |
| **Failed** | A check failed and hasn't passed since | "failing: 2 tests in `auth.test.ts`" |
| **Waived** | Verification impossible, reason recorded | "not verified (waived: <reason>)" |
| **Not checked** | Nothing ran for this claim | `NOT CHECKED: <what and why>` |

Never round up: "should work", "probably passes" and "looks right" are **not checked**.

## The evidence table

Claims about a change end with a table like this:

```text
EVIDENCE:
| Claim                         | Command            | Outcome            | Gen |
|-------------------------------|--------------------|--------------------|-----|
| Parser rejects empty input    | pnpm test parser   | pass (12/12)       | 4   |
| Types are sound               | pnpm typecheck     | pass               | 4   |
| Works on Windows paths        | —                  | NOT CHECKED: no Windows runner here | — |
```

`Gen` is the change generation from the ledger (see below). Use `—` when the ledger is
unavailable and mark the row **self-reported**.

## The ledger (when hooks are active)

codeneym's hooks record, without relying on what Claude says:

- every in-scope file edit (increments the **change generation**); in a git repository also edits made
  through the shell, which are noticed at the next check, stop or `ledger show`, and
- the pass/fail exit code of every verification command (test, lint, type-check runners, or the
  project's `verify.commands`).

Read it with:

```text
node "${CLAUDE_PLUGIN_ROOT}/dist/cli.mjs" ledger show --data-dir "${CLAUDE_PLUGIN_DATA}" --session "${CLAUDE_SESSION_ID}"
```

States: `no-changes`, `verified` (a pass at the current generation and no open failure), `failed`
(a check failed at this generation and the same check hasn't passed since; a different one passing
doesn't clear it), `waived`, `unverified`. Exit code 4 means no ledger: hooks are inactive (Node missing, hooks disabled by
policy). Then evidence is **self-reported**: quote the command and the relevant output lines.

## Making commands count

The hooks can only trust an exit code that belongs to the verification command:

- Run checks **directly**: `pnpm test`, not `pnpm test | tail -20` (a pipe reports the last
  command's exit code) and not `pnpm test; echo done` or `pnpm test || true`.
- Background runs (`run_in_background`) aren't recorded; run checks in the foreground.
- Chaining with `&&` is fine: `cd api && pnpm test`.
- Runs that only print something (`--help`, `--version`, `--list`, `--dry-run`) don't count, nor do runs that skip the
  tests or accept that there are none (`-DskipTests`, `--no-run`, `--passWithNoTests`, `--if-present`).
- A linter or type checker alone doesn't make code `verified`: run the tests too. It is enough when the project or
  the task names only such checks.
- A check proves the code it started with. After an edit during the run, by you or another agent, run it again.
- With `verify.required: "all"` in the project config, every configured command needs its own pass;
  `ledger show` names the ones still missing.

## Browser steps

Steps with Playwright are recorded next to the checks, for the current generation: *opened*, *looked*, *acted*,
*seen* (something new appeared after an action) and *checked* (a wait or verify step found it).
They never make code `verified`; a test run (`playwright test`) does. In the table give what was reached:

```text
| Order can be sent | browser: "Thank you" appears | checked (browser, gen 4) | 4 |
| Cart page         | browser: page opened         | NOT CHECKED: only opened | 4 |
```

A journey "works" when every step's expectation was seen or checked after the last edit. The hook knows that
something appeared, not whether it was the right thing: name it.

## Waivers

When verification is genuinely impossible (no harness for a shell script, needs hardware, needs
production credentials), record a waiver with a specific reason of at least 15 characters:

```text
node "${CLAUDE_PLUGIN_ROOT}/dist/cli.mjs" ledger waive --data-dir "${CLAUDE_PLUGIN_DATA}" --session "${CLAUDE_SESSION_ID}" --reason "<specific reason>"
```

Waivers are always shown to the user at the next stop; in some projects the user is asked first. "No time" or "it's simple" are not
reasons. A later passing check replaces the waiver; if the waiver covered a failing
check, only that check does.

## Proportional re-verification

Don't re-run an identical passing check when nothing changed since (the ledger says
`verified`). Do re-run after any edit, merge, rebase or dependency change.

## Pre-existing failures

If checks fail before you change anything, record that baseline first (run the check, note the
failing tests) and report "pre-existing" separately from "introduced". Ask before building on a
red baseline.
