# codeneym

An evidence-first software engineering lifecycle for Claude Code, shipped as a plugin marketplace
with two plugins:

| Plugin | What it adds |
|---|---|
| [`codeneym`](plugins/codeneym/README.md) | 22 skills (13 Claude uses when relevant, including the `orchestrate` coordinator, and 9 commands), 7 agents, 13 orchestration playbooks, 4 hooks that record whether code changes were verified, a review-lenses workflow and a helper CLI |
| [`codeneym-guard`](plugins/codeneym-guard/README.md) (optional) | Hooks that ask or block before destructive shell commands, secrets in written files and protected-file edits |

**Why:** Claude Code is fast; codeneym makes "done" mean *verified*. It scales process to risk
(quick, standard and full tracks), records the exit codes of real test, lint and type-check runs
after the last edit, and can remind Claude (or require it) to verify before finishing. Reviews come
from agents that never saw the author's reasoning.

> Status: **pre-release (Stage 3 implementation complete, awaiting Stage 4 validation).** Not yet
> tagged for public use. See [docs/stage3/STAGE_3_COMPLETION_REPORT.md](docs/stage3/STAGE_3_COMPLETION_REPORT.md).

## Quick start

Requirements: Claude Code 2.1.346+, Node.js 22+ on PATH, git.

```text
/plugin marketplace add justineacosta/codeneym
/plugin install codeneym@codeneym
/plugin install codeneym-guard@codeneym
```

Start a new session, then run `/codeneym:doctor`. Then just work: ask for a feature or a fix and
codeneym announces a track (`TRACK: standard (…)`), shapes the work, keeps it test-first, verifies
it and gets it reviewed.

## Documentation

- [Getting started](docs/user/getting-started.md) · [Tracks](docs/user/tracks.md) ·
  [Workflow guide](docs/user/workflows.md) · [Orchestration](docs/user/orchestration.md) ·
  [Command, skill and agent reference](docs/user/commands.md)
- [Hooks and automation](docs/user/hooks.md) · [Guard](docs/user/guard.md) ·
  [Configuration](docs/user/configuration.md) · [CLI](docs/user/cli.md) ·
  [Integrations (MCP, GitHub)](docs/user/integrations.md) · [Troubleshooting](docs/user/troubleshooting.md)
- Contributing: [CONTRIBUTING.md](CONTRIBUTING.md) · [Authoring skills and agents](docs/contributing/authoring.md) ·
  [Releasing](docs/contributing/releasing.md) · [Evals](evals/README.md)
- Design: [docs/architecture/](docs/architecture/README.md) (Stage 2 blueprint) · research: [research/](research/)

## Development

```powershell
pnpm install
pnpm check      # lint, typecheck, static checks, dist freshness, tests
pnpm smoke      # isolated install of both plugins from this folder
claude --plugin-dir plugins/codeneym --plugin-dir plugins/codeneym-guard
```

## Privacy and security

No telemetry and no network calls from hooks or the CLI. See [SECURITY.md](SECURITY.md).

License: [MIT](LICENSE).
