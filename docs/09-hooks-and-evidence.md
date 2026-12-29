# Hooks and evidence

## Hooks

Declared in `plugins/codeneym/hooks/hooks.json`. Each runs `node <script>` without a shell, with a 10-second timeout.

| Event | Matcher | Script | Effect |
|---|---|---|---|
| SessionStart | startup, resume, clear, compact, fork | session-digest | inject facts; create the ledger; prune old ones |
| PreToolUse | Bash, PowerShell, `git` and `gh` commands only | commit-gate | note or question before unverified code is committed |
| SubagentStop | codeneym's agents | agent-recorder | record that the agent finished |
| PreToolUse | Bash, PowerShell, `node` commands only | waiver-gate | ask before a waiver, if the project wants that |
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
| `tree`, `shell`, `shellAt` | file hashes, whether a non-check shell command ran since, and when the last one ended |
| `files` | the generation in which each file was last edited (at most 500 files) |
| `agents` | codeneym's agents that finished: type, generation, time |
| `browser`, `planted` | browser steps; warnings already shown |
| `failures` | failures older than the kept records that nothing has settled |
| `tested`, `trees` | the latest pass per check and folder, with the files it ran on; used for tasks and `run check` |
| `unread`, `unreadDropped` | checks whose result couldn't be read (at most 50), for `run check` only |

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
| npm, pnpm, yarn, bun | `test*`, `check*`, `lint*`, `typecheck`, `type-check`, `verify`, `ci` scripts, `t`, also after workspace flags such as `-r`, `--filter api`, `-w api`, `--prefix api`, `yarn workspace api`; `exec <tool>`; except for npm also `<tool>` alone |
| turbo, nx, composer, `deno task` | tasks with those names; `nx run-many` and `nx affected` with `-t` |
| npx, bunx, pnpx, `uv\|poetry\|pipenv\|pdm\|rye\|hatch run`, `bundle exec`, `timeout <time>`, cross-env | any check in this table |
| JS | vitest, jest, mocha, ava, eslint, `playwright test`, `tsc` or `vue-tsc` with `--noEmit` or `-b`, svelte-check, `prettier --check`, `biome check\|lint\|ci`, `cypress run`, `node --test`, `deno test\|check\|lint` |
| Python | pytest, mypy, pyright, tox, nox, ruff, `hatch test`, `manage.py test`, `python -m pytest\|unittest\|tox\|mypy` |
| Others | `go test\|vet`, `golangci-lint run`, `cargo test\|clippy\|nextest\|check`, `cargo fmt --check`, `swift test`, `flutter\|dart test\|analyze`, ctest, `bazel test`, `zig build test`, `sbt test`, `xcodebuild test`, `rails\|rake test\|spec`, `php artisan test`, `dotnet test`, `mvn test\|verify`, `gradle test\|check`, `make\|just test\|check`, `mix test`, rspec, phpunit, Invoke-Pester |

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
| an interrupted command, or one moved to the background | no |
| `mvn -DskipTests verify`, `gradle check -x test`, `cargo test --no-run`, `--passWithNoTests`, `--if-present` | no (tests skipped, or allowed to be missing) |
| a test command whose output says that no test ran | no |

A check that doesn't count but did run (piped, followed by `;`, in parentheses, in the background, fed to a shell by a
heredoc) is kept as **not known**. `evidence`, the stop gate and notes ignore it; `run check` says `unknown` until a pass of the
same check, or a waiver, settles it.

A line break after `&&`, `||` or `|`, and `\` at the end of a Bash line, continue the line. Comments don't. On PowerShell `\`
is an ordinary character. `$'…'` is read as Bash reads it.

Options that only change what a tool prints, or when it gives up, don't narrow a run: a closed list for pytest, vitest,
jest, `go test` and `cargo test`. Anything else has to be repeated as it was.

### Linters and type checkers

ESLint, Biome, Prettier, Ruff, mypy, Pyright, `tsc`, `go vet`, Clippy and the like, and scripts named `lint*`, `typecheck` or
`check:types`, are recorded, and a failure counts. A pass alone doesn't make code `verified`: the note says "passed, but no test has
run on this code". It is enough if `verify.commands` names nothing else, if `verify.required` is `all` and every command passed, or if
it is the check that a task's contract names. **A project without tests** should list its checks in `verify.commands`. A script
named `check` counts as a test, because it often runs everything.

### Areas

For a repository with several packages, `verify.areas` gives folders checks of their own:

```json
"verify": {
  "commands": ["pnpm test"],
  "areas": [
    { "paths": ["packages/api/**"], "commands": ["pnpm --filter api test"] },
    { "paths": ["packages/web/**"], "commands": ["pnpm --filter web test"] }
  ]
}
```

- A change in an area needs a pass of **every** command of that area since then. Editing `web` doesn't end the result of `api`.
- A pass of a command in `verify.commands` covers every area.
- Files in no area need an ordinary check.
- Write commands that say which package they test. `cd api && pnpm test` is recorded as `pnpm test`.

`config detect` suggests areas for the packages of a pnpm, npm, yarn or bun workspace.

### Why does or doesn't this count?

```bash
node "<plugin>/dist/cli.mjs" explain --command "pnpm test | tail"
```

### Edits during a check

A check proves the code it started with. If a file was edited while it ran, for example by a parallel agent, its result
belongs to the code before that edit, and the new code stays `unverified`. Shell edits are noticed too, except when an edit tool
also changed something since the last check.

## Evidence states

| State | When |
|---|---|
| `no-changes` | generation 0 |
| `verified` | a pass at this generation, not only of a linter or type checker, and no open failure (all required checks if `verify.required: "all"`) |
| `failed` | a check failed at this generation and **that same check** hasn't passed since |
| `waived` | a waiver covers it |
| `unverified` | code changed, nothing covers it |

## Waivers

```bash
node "<plugin>/dist/cli.mjs" ledger waive --data-dir <dir> --session <id> --reason "<15+ characters>"
```

A waiver covers the current generation only, is redacted, and is shown to you once at the next stop.

With `"stopGate": { "waivers": "ask" }` in the project config, Claude Code asks you before Claude runs this command. The hook reads
the command only: a script that calls the CLI gets past it.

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

## Check before a commit

`commit-gate` runs before `git commit` and `gh pr create`. If the code isn't verified, `advise` shows you one note per change, and the
stop note for that change is left out. With `enforce`, Claude Code asks you first. `pnpm test && git commit` is fine: the commit
happens only if the tests pass.

## Evidence for a pull request

`ledger summary` prints a Markdown section with the commit, the state, each check with its result on this code and, with
`--work <id> --base <ref>`, the review of exactly this diff. `/codeneym:release` puts it into the pull request.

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
