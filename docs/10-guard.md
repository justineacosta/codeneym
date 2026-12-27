# codeneym-guard

The guard runs **before** a tool call. It answers `ask` or `deny`, or stays silent. It never answers `allow`, so it can
only add friction.

## Where it runs

| Matcher | Script |
|---|---|
| Bash, PowerShell | `bash-guard` |
| Edit, Write, MultiEdit, NotebookEdit | `write-guard` |
| Playwright `browser_navigate`, `browser_tabs` | `browser-guard` |

## Options

| Option | Default | Meaning |
|---|---|---|
| `destructive` | `ask` | decision for risky commands (`ask` or `deny`) |
| `secrets` | `deny` | decision for secrets in written content (`deny` or `ask`) |
| `failClosed` | off | block when the guard's own analysis fails |
| `browserHosts` | empty | hosts that don't ask: `host`, `host:port`, `*.host` |

A project can set `guard.destructive`, `guard.protectedBranches` (added to `main`, `master`, `release/*`) and
`guard.protectedPaths`. It can't set browser hosts. The stricter decision wins.

## Shell rules

"configured" below means your `destructive` setting.

| Rule | Triggers | Decision |
|---|---|---|
| `recursive-delete-broad` | recursive delete of root, home, a parent, the whole project or outside it (`rm`, `Remove-Item`, `del`, `rd`…, and `find -delete`) | **deny**; a filtered `find` outside the project: configured |
| `delete-without-copy` | deleting files git neither tracks nor ignores | configured |
| `git-force-push` | `--force`, `-f`, `+ref`; `--force-with-lease` to a protected branch | configured |
| `git-push-prune` | `push --mirror` or `--prune` | configured |
| `git-delete-protected` | deleting a protected branch (remote, `branch -D`, `update-ref -d`) | configured |
| `git-reset-hard` | `reset --hard` with uncommitted changes | configured |
| `git-clean` | `clean -f` without dry run | configured |
| `git-discard-changes` | `stash drop\|clear`; `worktree remove --force`; `checkout`/`restore .`; forced checkout or switch on a dirty tree | configured |
| `git-history-rewrite` | `filter-branch`, `filter-repo` | configured |
| `git-rebase-protected` | rebase while on a protected branch | configured |
| `remote-script` | a download piped to or executed by a shell or interpreter | configured |
| `permission-blast` | recursive world-writable `chmod`; recursive `chown` outside the project | configured |
| `credential-store-write` | writing to `.ssh`, AWS, `.npmrc`, `.pypirc`, `.netrc`, Docker, git or kube credentials | configured |
| `database-destruction` | `dropdb`; `DROP` or `TRUNCATE` through a database client | configured |
| `package-publish` | npm, pnpm, yarn, bun, cargo, twine, poetry, gem, `gh release create`, nuget, vsce | configured |

### How commands are read

The line is split into segments. `cd`, `pushd` and subshells are followed, so a relative delete is judged from where it
would run. Commands inside `bash -c`, `cmd /c`, `powershell -Command` and `eval` are checked, up to 3 levels. PowerShell
backslashes are treated as path separators. `deny` beats `ask`. If a line can't be tokenized, a few high-confidence
patterns still apply (broad `rm -r`, force push, download piped to a shell).

## Write rules

| Rule | Triggers | Decision |
|---|---|---|
| `secret-in-content` | AWS, GitHub, Slack, Stripe live, Google, Anthropic or OpenAI-style keys, private key blocks | `secrets` setting; **ask** in test or fixture paths |
| `protected-file` | `.env*` (not `.example`, `.sample`, `.template`, `.dist`, `.defaults`), key and keystore files, `.ssh`, `.aws`, `.gnupg`, `.kube` under home, project `protectedPaths` | ask |

Messages name the kind and line, never the value.

## Browser rule

`about:blank`, `localhost`, `*.localhost`, `127.x`, `0.0.0.0`, `[::1]` and hosts you named don't ask. Every other address
asks, including `file:` and `data:`. It only sees navigation and tab calls, not links clicked inside a page.

## Limits

The guard is pattern-based. It doesn't expand variables, inspect script files being run, or see what a program does once
started. If Node can't start, calls go ahead even with `failClosed`. Use Claude Code permissions and a sandbox where you
need a real boundary.
