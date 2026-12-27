# codeneym-guard

Optional safety guardrails for Claude Code. Before a risky shell command, a file write or a page outside
your computer, it asks you (or blocks), with a plain-language reason. It never auto-approves anything, so it can't widen
what Claude Code would otherwise allow. It works with or without the core `codeneym` plugin.

## Checks

- **Always blocked:** recursive deletes of the filesystem root, your home directory, a parent
  directory, the whole project or a path outside it.
- **Asked (or blocked if you choose `deny`):** force-pushes; history rewrites; `git reset --hard`
  and forced checkouts on a dirty tree; deleting files git has no copy of (`git clean -f`,
  `rm -rf data`) or that you haven't committed (`git restore src`); recursive deletes of a name that isn't
  known yet (`rm -rf "$X"`); remote scripts run directly or after a download; `chmod -R 777`; shell writes to credential stores
  (`~/.ssh`, `~/.aws`, `.npmrc`, …); package publishing.
- **The same for things outside your project:** deleting cloud and cluster resources (`terraform destroy`,
  `kubectl delete`), container volumes and databases; merging or deleting on GitHub and GitLab; deployments;
  erasing disks; sending `.env` files and keys to another computer.
- **Writes:** blocks content that looks like a real secret (cloud keys, tokens, private keys),
  asking instead inside test fixtures; always asks before editing `.env`, key and certificate files.
- **Pages:** asks before Playwright opens an address that isn't on this computer.

## Requirements and install

Claude Code 2.1.346 or newer and Node.js 22+ on PATH.

```text
/plugin marketplace add justineacosta/codeneym
/plugin install codeneym-guard@codeneym
```

## Options

| Option | Values | Default |
|---|---|---|
| Destructive commands | `ask`, `deny` | `ask` |
| Secrets in written files | `deny`, `ask` | `deny` |
| Fail closed on internal errors | on/off | off |
| Hosts the browser may open | `host`, `host:port`, `*.host` | none |
| Rules to switch off | names such as `deploy, remote-repo-change` | none |

A project's `.codeneym/config.json` can tighten these (`guard.destructive`, extra
`protectedBranches` and `protectedPaths`) but never loosen them.

## Limits

The guard fails open by default and reads command text only; it's a safety net, not a sandbox. An
ordinary `git push` isn't one of its rules. If Node can't start, calls proceed. See the
[guard documentation](https://github.com/justineacosta/codeneym/blob/main/docs/10-guard.md).

No telemetry, no network access. License: MIT.
