# Helper CLI reference

`plugins/codeneym/dist/cli.mjs` is a single bundled Node script with no dependencies. codeneym's
skills call it for deterministic work (work items, task briefs, review packages, the evidence
ledger). You can run it by hand too:

```powershell
node <plugin root>/dist/cli.mjs help
```

Inside skills the path is written as `${CLAUDE_PLUGIN_ROOT}/dist/cli.mjs`, which Claude Code
substitutes. The plugin data folder (`--data-dir`) and session id (`--session`) are substituted the
same way. If `--session` is missing, or still reads `${CLAUDE_SESSION_ID}`, the CLI falls back to
`.codeneym/run/.session`, which the session hook writes when `.codeneym/run/` exists.

| Command | Purpose | Exit codes |
|---|---|---|
| `workspace init --title <text> [--work <id>] [--track quick\|standard\|full]` | Create `.codeneym/run/<id>/` with `state.json`, and `.codeneym/.gitignore` | 0 · 2 not a git repo or bad args |
| `workspace update --work <id> [--phase] [--track] [--status] [--spec] [--plan] [--tasks <n>] [--task-done <n>]` | Update the work item | 0 · 1 unknown work item · 2 bad value |
| `workspace list` | List work items | 0 |
| `brief --plan <path> --task <n> --work <id>` | Extract global sections + task *n* into `task-<n>-brief.md` | 0 · 1 task not found · 2 malformed plan or path outside the repo |
| `review-package --base <ref> [--head <ref>] --work <id> [--paths a,b]` | Write `review-<n>.md` (commits, diff stat, diff with 10 lines of context, contract pointers; secrets redacted) | 0 · 1 empty diff · 3 invalid range |
| `decisions add --work <id> --finding <id> --decision rejected\|intended\|deferred\|fixed --reason <text>` | Append to `decisions.md` | 0 · 2 bad value |
| `decisions list --work <id>` | Print decisions | 0 |
| `ledger show --data-dir <dir> [--session <id>]` | Evidence state, generation and recent records | 0 · 4 no ledger (hooks inactive) |
| `ledger waive --data-dir <dir> [--session <id>] --reason <text>` | Record a waiver (≥ 15 characters) for the current generation | 0 · 2 reason too short · 4 no ledger |
| `status [--data-dir <dir>] [--session <id>]` | Enforcement, evidence and active work | 0 |
| `doctor [--data-dir <dir>] [--session <id>]` | Health checks | 0 healthy · 5 problems |
| `config validate` | Validate `.codeneym/config.json` | 0 · 6 invalid |

Common flags: `--project <dir>` (default: the git root of the current directory) and `--json`
(machine-readable output with a `schema` field such as `codeneym.status/1`).

Errors go to stderr as one line starting with a code, for example `CN_PLAN_TASK_NOT_FOUND: …`.
The CLI never uses the network and writes only inside `.codeneym/` and the data folder. Git runs
without a shell, with argument arrays; refs that look like options are rejected.
