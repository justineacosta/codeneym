# Troubleshooting

Start with `/codeneym:doctor`. It explains most problems.

| Symptom | Likely cause | Fix |
|---|---|---|
| `doctor`: "no ledger for this session" | Plugin enabled after the session started; hooks disabled (`disableAllHooks`, `allowManagedHooksOnly`); Node missing; Desktop WSL session | Start a new session; check `node --version` (22+); ask your admin about hook policy |
| No `codeneym:` skills in the `/` menu | Plugin not installed or disabled | `/plugin` → check codeneym is installed and enabled; `claude plugin list` |
| The evidence note appears although tests passed | The run didn't count: piped (`\| tail`), followed by `;`/`\|\|`, run in the background, or not a recognised runner | Run the check directly; add your command to `verify.commands` in `.codeneym/config.json` |
| Note appears after a formatter or generator ran | Files the command changed (seen through Claude Code's `bashEditDiff`) count as edits | Re-run the checks after formatting |
| Enforce mode keeps asking Claude to verify | No passing check after the last edit | Claude should run the checks or record a waiver; after 2 blocks per change it falls back to a note |
| "project config has N problem(s)" in the digest | Invalid `.codeneym/config.json` | `node <plugin>/dist/cli.mjs config validate` shows each problem |
| `review-package` exits 1 | The range has no changes | Check `--base`/`--head`; uncommitted changes are included when `--head` is omitted |
| `review-package` exits 3 | The base ref doesn't exist | `git fetch`, or use a commit SHA |
| CLI: `CN_LEDGER_SESSION_UNKNOWN` | No `--session` and no `.codeneym/run/.session` | Pass `--session <id>`; the session hook writes the fallback once `.codeneym/run/` exists |
| Guard asks about a harmless command | A rule matched (e.g. `git reset --hard` with local changes) | Approve the prompt; report false positives as issues |
| Plugin loads on an older Claude Code | Local-folder installs only warn about `engines` | Upgrade Claude Code to 2.1.346 or newer |
| Hooks slow on Windows | Antivirus scanning Node startup | Each hook usually takes about 50–100 ms; exclude the Node binary from real-time scanning if your policy allows |

Turn on the `debugLog` option for a local JSONL log of hook activity (path shown by `doctor`).
