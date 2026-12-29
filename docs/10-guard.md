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
| `skipRules` | empty | shell rules that shouldn't ask, by name, such as `deploy, remote-repo-change` |

A project can set `guard.destructive`, `guard.protectedBranches` (added to `main`, `master`, `release/*`) and
`guard.protectedPaths`. It can't set browser hosts or switch rules off. The stricter decision wins: if the project sets
`destructive` to `deny`, `skipRules` has no effect. `recursive-delete-broad` can't be switched off.

## Shell rules

"configured" below means your `destructive` setting.

| Rule | Triggers | Decision |
|---|---|---|
| `recursive-delete-broad` | recursive delete of root, home, a parent, the whole project or outside it (`rm`, `Remove-Item`, `del`, `rd`…, and `find -delete`) | **deny**; a filtered `find` outside the project: configured |
| `recursive-delete-unknown` | recursive delete of a name known only at run time: `rm -rf "$X"`, `$(…)`, `xargs rm -r`. Not `dist/$X`, a variable set to a plain value in the same line, or a folder from `mktemp` | configured |
| `delete-without-copy` | deleting files git neither tracks nor ignores | configured |
| `git-force-push` | `--force`, `-f`, `+ref`; `--force-with-lease` to a protected branch | configured |
| `git-push-prune` | `push --mirror` or `--prune` | configured |
| `git-delete-protected` | deleting a protected branch (remote, `branch -D`, `update-ref -d`) | configured |
| `git-reset-hard` | `reset --hard` with uncommitted changes | configured |
| `git-clean` | `clean -f` without dry run | configured |
| `git-discard-changes` | `stash drop\|clear`; `worktree remove --force`; `checkout`/`restore .`; forced checkout or switch on a dirty tree; `checkout`/`restore` of files or folders with uncommitted changes | configured |
| `git-history-rewrite` | `filter-branch`, `filter-repo` | configured |
| `git-rebase-protected` | rebase while on a protected branch | configured |
| `remote-script` | a download piped to or executed by a shell or interpreter, also through a file: `curl -o a.sh … && bash a.sh` | configured |
| `secret-upload` | sending `.env`, private keys or credential files with curl, wget, nc, scp, rsync, `gh gist create`, cloud copies or `Invoke-WebRequest` | configured |
| `permission-blast` | recursive world-writable `chmod`; recursive `chown` outside the project | configured |
| `credential-store-write` | writing to `.ssh`, AWS, `.npmrc`, `.pypirc`, `.netrc`, Docker, git or kube credentials | configured |
| `database-destruction` | `dropdb`; `DROP`, `TRUNCATE` or `DELETE` without `WHERE` through a database client; `FLUSHALL`; reset commands of Prisma, Rails, Laravel, Django, Sequelize, TypeORM, Ecto and Supabase | configured |
| `infrastructure-delete` | `terraform destroy`, `apply -auto-approve`; `pulumi`, `cdk destroy`; `kubectl delete`; `helm uninstall`; deletes with `aws`, `gcloud`, `gsutil`, `az`, `doctl`, `fly`, `heroku` | configured |
| `container-data-delete` | `docker volume rm\|prune`, `system prune --volumes`, `compose down -v` | configured |
| `remote-repo-change` | `gh repo\|release delete`, `gh pr merge`, `gh api -X DELETE`, the same with `glab` | configured |
| `deploy` | `vercel --prod`, `netlify deploy --prod`, `fly\|wrangler\|firebase\|serverless\|cdk\|sam\|eb\|gcloud … deploy`, `docker push` (not to this computer) | configured |
| `disk-erase` | `dd` to a device, `mkfs`, `wipefs`, `diskutil erase…`, `Format-Volume`, `Clear-Disk`, `format d:` | configured |
| `package-publish` | npm, pnpm, yarn, bun, cargo, twine, poetry, gem, `gh release create`, nuget, vsce; `unpublish` | configured |

### How commands are read

The line is split into segments. Comments are skipped in Bash commands, not in PowerShell or `cmd` ones, which are read whole. `\` at the end of a Bash line joins it with the next. `cd`, `pushd` and subshells are followed, so a relative delete is judged from where it
would run. Commands inside `bash -c`, `cmd /c`, `powershell -Command` and `eval` are checked, up to 3 levels. PowerShell
backslashes are treated as path separators. `sudo`, `timeout 60`, `npx`, `pnpm exec`, `uv run`, `xargs`, `then` and `do` before a
command don't hide it. The rules from `infrastructure-delete` to `disk-erase` stay silent with `--help` and `--dry-run`. `deny` beats `ask`. If a line can't be tokenized, a few high-confidence
patterns still apply (broad `rm -r`, force push, download piped to a shell).

### Try out a rule

```bash
node "<plugin>/dist/explain.mjs" "terraform destroy"
```

prints what the guard would say, with your project's settings, and runs nothing.

## Write rules

| Rule | Triggers | Decision |
|---|---|---|
| `secret-in-content` | AWS, GitHub, GitLab, npm, Slack, Stripe live, Google, Anthropic, OpenAI, Hugging Face and SendGrid keys, private key blocks, and database addresses with a password for a host on the internet | `secrets` setting; **ask** in test or fixture paths |
| `protected-file` | `.env*` (not `.example`, `.sample`, `.template`, `.dist`, `.defaults`), key and keystore files, `.ssh`, `.aws`, `.gnupg`, `.kube` under home, project `protectedPaths` | ask |

Messages name the kind and line, never the value.

## Browser rule

`about:blank`, `localhost`, `*.localhost`, `127.x`, `0.0.0.0`, `[::1]` and hosts you named don't ask. Every other address
asks, including `file:` and `data:`. It only sees navigation and tab calls, not links clicked inside a page.

## Limits

The guard is pattern-based. It knows variables only if the same line sets them, and doesn't inspect script files being run or see what a program does once
started. If Node can't start, calls go ahead even with `failClosed`. Use Claude Code permissions and a sandbox where you
need a real boundary.
