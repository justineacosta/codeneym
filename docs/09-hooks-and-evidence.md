# Hooks and evidence

## Hooks

Declared in `plugins/codeneym/hooks/hooks.json`. Each runs `node <script>` without a shell, with a 10-second timeout.

| Event | Matcher | Script | Effect |
|---|---|---|---|
| SessionStart | startup, resume, clear, compact, fork | session-digest | inject facts; create the ledger; prune old ones |
| PostToolUse | Edit, Write, MultiEdit, NotebookEdit | change-tracker | raise the generation |
| PostToolUse | Bash, PowerShell | evidence-recorder `pass` | record a passing check |
| PostToolUseFailure | Bash, PowerShell | evidence-recorder `fail` | record a failing check |
| PostToolUse and Failure | Playwright and Context7 tools | outside-recorder | log browser steps; warn about planted text |
| Stop | — | stop-gate | advise or block |

A hook that throws exits 0 with no output.

## Session digest

At most 2400 characters. It states the gate level, the rule on asking before deleting or changing things outside the
project, the project's verify commands, minimum tracks, "run checks directly", this session's evidence, any active work
item and run, the offer to use orchestrate for large requests, and warnings.

## The ledger

`<plugin data>/sessions/<session id>.json`, schema `codeneym.ledger/1`, updated under a lock, at most 200 records.

| Field | Meaning |
|---|---|
| `gen` | change generation |
| `editsSinceLastPass` | edits since a check passed |
| `lastEdit` | path, generation, agent |
| `records` | check results and waivers |
| `stopGate` | blocks used and last advised generation |
| `tree`, `shell` | file hashes, and whether a non-check shell command ran since |
| `browser`, `planted` | browser steps; warnings already shown |

A project is in scope when the file is inside it and doesn't match `evidence.ignore`. The default ignores `**/*.md`,
`docs/**` and `.codeneym/**`, so **documentation edits don't need verification**.

## Edits made through the shell

`sed -i`, redirects, generators and formatters don't go through edit tools. codeneym compares blob hashes of changed
files before and after. Committing or staging isn't a change. It reads git without altering the index. Limits: needs a
git repository, gives up above 1000 changed files, and hashes files up to 20 MB (larger ones are compared by size and
time). Files changed while only checks ran (reports, caches) become the new baseline.

## What counts as a check

With `verify.commands` configured, **only those commands count** (prefix match, longest wins). Otherwise:

| Tool | Forms |
|---|---|
| npm, pnpm, yarn, bun | `test*`, `check*`, `lint*`, `typecheck`, `type-check`, `verify`, `ci` scripts; `bun test`; `exec <tool>` |
| npx, bunx, pnpx | any tool below |
| JS | vitest, jest, mocha, ava, eslint, `playwright test`, `tsc --noEmit` or `-b`, `biome check\|lint\|ci`, `node --test`, `deno test\|check\|lint` |
| Python | pytest, mypy, pyright, tox, nox, ruff, `python -m pytest\|unittest\|tox\|mypy` |
| Others | `go test\|vet`, `cargo test\|clippy\|nextest`, `dotnet test`, `mvn test\|verify`, `gradle test\|check`, `make\|just test\|check`, `mix test`, rspec, phpunit, Invoke-Pester |

The exit code must belong to the check:

| Command | Counts? |
|---|---|
| `pnpm test` | yes |
| `cd api && pnpm test` | yes |
| `pnpm lint && pnpm test` | yes, both |
| `pnpm test \| tail` | no (piped) |
| `pnpm test \|\| true` | no (`\|\|` anywhere) |
| `pnpm test; echo done` | no (something follows) |
| `pnpm test &` or a background run | no |
| `pnpm test --help`, `--version`, `--list`, `--dry-run` | no |
| an interrupted command | no |

## Evidence states

| State | When |
|---|---|
| `no-changes` | generation 0 |
| `verified` | a pass at this generation and no open failure (all required checks if `verify.required: "all"`) |
| `failed` | a check failed at this generation and **that same check** hasn't passed since |
| `waived` | a waiver covers it |
| `unverified` | code changed, nothing covers it |

## Waivers

```bash
node "<plugin>/dist/cli.mjs" ledger waive --data-dir <dir> --session <id> --reason "<15+ characters>"
```

A waiver covers the current generation only, is redacted, and is shown to you once at the next stop.

## Stop gate

```mermaid
%%{init: {"theme":"base","themeVariables":{"darkMode":true,"background":"#121314","primaryColor":"#202122","mainBkg":"#202122","primaryTextColor":"#cccccc","textColor":"#cccccc","primaryBorderColor":"#1f6a8f","nodeBorder":"#1f6a8f","lineColor":"#1f6a8f","clusterBkg":"#121314","clusterBorder":"#333333","titleColor":"#cccccc","edgeLabelBackground":"#121314"}}}%%
flowchart TD
  stop(["Claude stops"]) --> lvl{"Level: the stricter of<br/>your option and the<br/>project floor"}
  lvl -- "off" --> s(["Silent"])
  lvl -- "advise or enforce" --> st{"Evidence state"}
  st -- "no changes or verified" --> s
  st -- "waived" --> w["Show the reason once"]
  st -- "failed or unverified" --> m{"Level"}
  m -- "advise" --> ad["One message per generation"]
  m -- "enforce" --> bl["Block, up to maxBlocks<br/>per generation"]
  bl -- "limit reached, or a background<br/>shell task is running" --> ad
```

## Browser and documentation results

Steps are recorded as `opened`, `looked`, `acted`, `seen` or `checked`, with the address stripped of login, query,
fragment and long random segments. Typed values are never stored. They never change the evidence state.

If a page or Context7 result contains common phrasings aimed at AI agents, you get one warning per text and Claude is
told it is data. The detector can miss things and can be wrong.

## Redaction

Anything written to the ledger, logs or review packages passes through `redact`: known key formats, secret-looking
assignments and flags, credentials in URLs, and bearer tokens.

## Debug log

With `debugLog` on: `<plugin data>/logs/codeneym.jsonl`, rotated at 512 KB, never sent anywhere.
