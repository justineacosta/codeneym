# codeneym-guard

An optional plugin that adds friction before risky actions. It returns **ask** (you get a
permission prompt with the reason) or **deny** (the call is blocked and Claude sees why). It never
returns *allow*, so it can't widen what Claude Code would otherwise permit.

Install: `/plugin install codeneym-guard@codeneym`. It works on its own, without the core plugin.

## What it checks

| Rule | Examples | Decision |
|---|---|---|
| Recursive delete of root, home, a parent, the whole project, or a path outside it | `rm -rf /`, `rm -rf ~`, `rm -rf ..`, `rm -rf src/../..`, `rm -rf *` at the repo root, `Remove-Item -Recurse C:\` | **deny** (always) |
| Force-push; force-with-lease or delete on protected branches | `git push --force`, `git push origin +main` | ask |
| Discarding uncommitted work | `git reset --hard` on a dirty tree, `git restore .`, `git checkout .` | ask |
| Deleting files git has no copy of (untracked and not ignored) | `git clean -fdx`, `rm -rf data`, `rm notes.md` | ask, naming the files |
| History rewrites | `git filter-branch`, `git filter-repo`, rebasing a protected branch, `git branch -D main` | ask |
| Remote scripts | `curl … \| sh`, `iwr … \| iex`, `bash <(curl …)` | ask |
| Permission blasts | `chmod -R 777`, `chown -R` outside the project | ask |
| Credential stores | writing to `~/.ssh`, `~/.aws/credentials`, `.npmrc`, `.netrc`, `.docker/config.json` | ask |
| Database destruction | `DROP DATABASE/TABLE`, `TRUNCATE` in SQL clients, `dropdb` | ask |
| Publishing | `npm/pnpm/yarn publish`, `cargo publish`, `twine upload`, `gh release create` | ask |
| Secrets in written content | AWS keys, GitHub/Slack/Stripe/Google/Anthropic tokens, private key blocks | **deny** (ask in test fixtures) |
| Protected files | `.env`, `.env.*` (not `.env.example`), `*.pem`, `*.key`, SSH keys, files in `~/.ssh`, `~/.aws` | ask |

Other deletes inside the project are left to your normal permissions: files git has committed, and ignored
ones such as `node_modules`. So are deletes outside a git repository, through a variable (`rm "$FILE"`) or by a
script, because the guard can't see there what would be lost.
Reasons name the detector and line number, never the secret value.

## Options

| Option | Values | Default |
|---|---|---|
| `destructive` | `ask`, `deny` | `ask` (decision for the "ask" rules above) |
| `secrets` | `deny`, `ask` | `deny` |
| `failClosed` | on/off | off |

A project can tighten these in `.codeneym/config.json`: `guard.destructive: "deny"`, extra
`protectedBranches` and `protectedPaths`. It can't loosen them.

## Failure behaviour

The guard **fails open** by default: if its own analysis throws, it gives no decision and your
normal permissions apply. With `failClosed` on, an internal error becomes a deny. If Node itself
can't start, Claude Code proceeds regardless (a plugin can't make that conditional on an option).
Organisations that need hard fail-closed behaviour should define managed hooks with
`onFailure: "block"`.

## Limits

The guard reads command text; it can't see what a script you call will do, and determined
obfuscation (variables, `eval`, encoded commands) can get past it. It's a safety net, not a
sandbox. Use Claude Code's permission rules and sandboxing for hard boundaries.
