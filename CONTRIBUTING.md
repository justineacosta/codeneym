# Contributing to codeneym

Thanks for helping. This repository is a Claude Code plugin marketplace with two plugins
(`plugins/codeneym`, `plugins/codeneym-guard`). Executable code lives in `src/` (TypeScript) and is
bundled into `plugins/*/dist/`, which is committed because marketplace installs don't run a build.

## Setup

```powershell
pnpm install
pnpm check
```

Requirements: Node 22.18 or newer, pnpm 11, git. Claude Code 2.1.346 or newer for plugin
validation, smoke installs and evals.

## Everyday commands

| Command | What it does |
|---|---|
| `pnpm build` | Bundle `src/` into `plugins/*/dist/` |
| `pnpm test` | Unit, contract and process tests (`node:test`) |
| `pnpm check` | Lint, typecheck, all static checks, dist freshness, tests |
| `pnpm check:static` | Contract, skill, agent, context-budget and link checks |
| `pnpm smoke` | Validate, then install both plugins into a throwaway Claude Code config dir |
| `pnpm gen:commands` | Regenerate `docs/user/commands.md` from skill frontmatter |

Load your working copy into a Claude Code session without installing it:

```powershell
claude --plugin-dir plugins/codeneym --plugin-dir plugins/codeneym-guard
```

## Rules for changes

- **Edit `src/`, then run `pnpm build`.** Never hand-edit `plugins/*/dist/`; CI fails if it's stale.
- **Skills and agents** follow the anatomy and budgets in
  [docs/contributing/authoring.md](docs/contributing/authoring.md); `pnpm check:skills` and
  `pnpm check:agents` enforce them.
- **Wording that controls behaviour** (skill descriptions, procedures, agent prompts) needs eval
  evidence. See [evals/README.md](evals/README.md). Rejected wording goes into `evals/REJECTIONS.md`.
- **No runtime dependencies** in shipped bundles, and no `package.json` inside `plugins/`.
- **No network calls, no telemetry, no secrets** in hooks or the CLI.
- **Every bug fix gets a test.**
- Add an entry to the plugin's `CHANGELOG.md` for user-visible changes.

## Releases

Maintainers bump versions in `plugins/*/.claude-plugin/plugin.json` and tag `<plugin>--v<version>`.
See [docs/contributing/releasing.md](docs/contributing/releasing.md).
