# Hooks and automation

codeneym's hooks are small bundled Node scripts (`plugins/*/dist/`), run by Claude Code in exec
form (`node <script>`, no shell). They never call the network, never edit your files, and fail open:
if one errors or Node is missing, Claude Code continues normally.

## Core plugin hooks

| Hook | Event (matcher) | What it does | Visible effect |
|---|---|---|---|
| session-digest | SessionStart (`startup\|resume\|clear\|compact\|fork`) | Adds a short factual digest for Claude (enforcement level, verify commands, active work item, warnings); creates or keeps the session's evidence ledger; deletes ledgers older than the retention period | Context for Claude only (≤ 600 tokens) |
| change-tracker | PostToolUse (`Edit\|Write\|MultiEdit\|NotebookEdit`) | Counts edits to files inside the project and outside `evidence.ignore` (the *change generation*) | None |
| evidence-recorder | PostToolUse and PostToolUseFailure (`Bash\|PowerShell`) | Records pass/fail of verification commands at the current generation; notices files that shell commands changed (below) | None |
| stop-gate | Stop | Compares the generation with the last passing check | `advise`: one note per change; `enforce`: asks Claude to verify first (max 2 times per change) |

### Edits made through the shell

Claude often writes files with `cat > file` or `sed -i`. In a git repository codeneym compares file hashes
before and after: at session start, at each check, and at the next stop or `ledger show` after a shell command.
A changed file counts as an edit, so a check that passed before it no longer counts. Good to know:

- Files that only a check itself wrote (coverage, caches) don't count.
- If you edit a file yourself while Claude runs shell commands, that counts too: the check didn't see it.
- Outside a git repository, or with more than 1,000 changed files, only `bashEditDiff` from Claude Code is
  used, when present. Only hashes are stored, never file content.
- Each comparison runs git two or three times (about 0.15 s on Windows).

### What counts as a verification command

Without project config: common test, lint and type-check runners (for example
`npm/pnpm/yarn/bun test|lint|check|typecheck`, `npx vitest|jest`, `pytest`, `python -m pytest`,
`go test|vet`, `cargo test|clippy`, `dotnet test`, `mvn test|verify`, `gradle test|check`,
`make test|check`, `tsc --noEmit`, `eslint`, `ruff`, `mypy`, `node --test`, `Invoke-Pester`). With
`verify.commands` in `.codeneym/config.json`: exactly those commands (and the same commands with
extra arguments).

An exit code only counts when it belongs to the runner: `pnpm test` and `cd api && pnpm test`
count; `pnpm test | tail`, `pnpm test; echo done`, `pnpm test || true` and background runs don't.

### Evidence gate levels

- **off**: the stop gate does nothing (edits and checks are still recorded).
- **advise** (default): when Claude stops with code changes that no passing check covers, you see
  one note like `codeneym: 2 code edits since the last passing check…`, once per change generation.
  A failed check is named until that same check passes; another one passing doesn't clear it.
- **enforce**: Claude is told to run the checks (or record a waiver) before finishing, at most
  `stopGate.maxBlocks` (default 2) times per change; after that you get the note instead. Claude
  Code shows the block as stop-hook feedback. It doesn't block while a background shell task runs.

**Waivers:** when verification is impossible, Claude can record a reason with the CLI
(`ledger waive`). The next stop shows it to you. Waivers are never silent.

The ledger lives in Claude Code's plugin data folder
(`~/.claude/plugins/data/<plugin id>/sessions/`), not in your repo. Commands are stored redacted.

## Guard plugin hooks

See [guard.md](guard.md).

## When hooks don't run

Hooks don't run when Node is missing, when `disableAllHooks` is set, when an administrator allows
only managed hooks (`allowManagedHooksOnly`), in Claude Desktop WSL sessions, and on some SSH
setups. The skills still work; `verify` then reports evidence as self-reported.
`/codeneym:doctor` detects this.

## Debug log

Turn on the `debugLog` option to write `logs/codeneym.jsonl` in the plugin data folder
(size-capped at 512 KB with one rotation, secrets redacted). `doctor` shows its location.
