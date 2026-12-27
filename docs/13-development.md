# Development

## Setup

Node 22.18 or newer (24 for the eval tooling) and pnpm 11.

```bash
pnpm install
pnpm build
pnpm check
```

## Layout

| Folder | Content |
|---|---|
| `.claude-plugin/` | marketplace manifest |
| `plugins/` | the two shipped plugins (`dist/` is generated and committed) |
| `src/` | hooks, guard, CLI, shared library |
| `scripts/` | build, checks, generators, evals, packaging |
| `tests/` | unit, contract, process, eval |
| `evals/` | cases, dataset, thresholds, calibration |
| `reports/` | saved test and eval results |

## Commands

| Command | Does |
|---|---|
| `pnpm build` | bundle `src/` |
| `pnpm check` | lint, typecheck, static checks, bundle freshness, all tests |
| `pnpm lint`, `format`, `typecheck` | Biome and `tsc` |
| `pnpm test`, `test:plugin`, `test:eval`, `test:process` | tests |
| `pnpm check:static` | the checkers below |
| `pnpm gen:commands` | tables in the user guide |
| `pnpm gen:evals` | eval case files |
| `pnpm smoke` | install both plugins in a throwaway configuration |
| `pnpm package` | release archive |

Single test: `node --test tests/unit/guard.test.ts --test-name-pattern="<text>"`. Run from the repository root. CLI and
process tests use the bundles, so build first.

## Static checkers

| Script | Checks |
|---|---|
| `check-contract` | manifests, hook files, forbidden files |
| `check-skills` | the catalog, frontmatter, sections, budgets, links, forbidden phrases |
| `check-agents` | agent files |
| `check-context` | model-invocable descriptions ≤ 500 characters; digest ≤ 600 tokens |
| `check-playbooks` | playbooks, modules, principles |
| `check-capabilities` | the routing index builds, no dangling names or shared triggers, within budget |
| `check-links` | relative Markdown links |
| `check-secrets` | credentials in tracked files (mark test ones `fake-secret` or build them from parts) |
| `check-dist-fresh` | committed bundles match the source |

`scripts/lib/catalog.ts` is the approved list of skills, agents, playbooks, modules and principles. Adding one means
updating it.

## Tests

| Folder | Covers |
|---|---|
| `tests/unit` | library functions and guard rules |
| `tests/contract` | hooks and CLI behavior |
| `tests/process` | the bundled hooks as processes |
| `tests/eval` | runner, graders, viewer (UI tests need Edge, Chrome or Chromium) |

## Changing things

| When you change | Also |
|---|---|
| the set of components | `scripts/lib/catalog.ts` |
| skill or agent frontmatter | `pnpm gen:commands` |
| config format | the JSON schema and the user guide |
| a CLI command | `helpText()` and the docs |
| eval cases | `scripts/gen-evals.ts`, then `pnpm gen:evals` |
| `evals/dataset/` | `pnpm eval selftest`, `lock --reason`, `docs`, `view` |
| a grader's decision | raise `GRADER_VERSION` first |
| skill, agent or playbook wording | run affected evals before and after (they cost usage) |
| any bug fix | a test that failed before |
| anything users notice | that plugin's `CHANGELOG.md` |

Not accepted: runtime dependencies, network access, telemetry, or a guard rule that approves something.

## CI

`.github/workflows/ci.yml` runs on pushes to `main` and on pull requests:

- tests on Linux, macOS and Windows with Node 22, 24 and 26 (eval tests on 24 only);
- `pnpm audit` for development dependencies;
- plugin validation, smoke install and a test of the release archive with Claude Code 2.1.346 and with the newest version. The newest may fail without blocking a pull request.

`evals.yml` runs some live evals on demand, and nightly once the owner has [switched it on](14-evaluations.md#the-nightly-run).

## Release

`node scripts/package.ts [--ref <commit>] [--test] [--report <file>]` builds `release/codeneym-<version>.tar.gz` from a
commit (never the working tree), with a checksum and file list. It publishes nothing. It reports files that shouldn't ship, missing required files and a changelog that doesn't mention the version. With `--test`
it installs, upgrades from the previous tags when present, reinstalls and uninstalls in a throwaway configuration.

## Budgets

| What | Limit | Now | Checked by |
|---|---|---|---|
| descriptions of the skills Claude can start | 500 characters together | 391 | `check:context` |
| session digest, longest case | 2,400 characters, about 600 tokens | 2,060 | `check:context` |
| capability index | about 2,000 tokens | 1,996 | `check:capabilities` |
| a skill's text | 5,000 tokens | – | `check:skills` |
| an agent's text | 1,200 tokens | – | `check:agents` |
| a playbook, a module | 1,600 and 2,000 tokens | – | `check:playbooks` |
| one bundled file | 150 KB; a test wants 20% of it free | largest: 84 KB (`cli/orchestration.mjs`) | `build` |
| one hook | 150 ms at the 95th percentile on Windows | 44 to 104 ms | measured for each release |

The capability index is nearly used up: something new needs something else to go.

## Writing skills and agents

`pnpm check:skills`, `check:agents`, `check:playbooks` and `check:context` enforce these rules.

**Skills** (`plugins/codeneym/skills/<name>/SKILL.md`)

- Header: `name` (the folder's name), `description`, `when_to_use`, `argument-hint`, `disable-model-invocation`,
  `allowed-tools`, `license`, and `metadata` with `category`, `phase`, `since`.
- The description says when to use the skill, not what it does: "Use when …", at most 200 characters. All
  descriptions of skills Claude can start stay within 500 characters together. Those are `AUTO_START` in `scripts/lib/catalog.ts`; every other skill needs
  `disable-model-invocation: true`, and a skill that names others needs the paragraph on how to use them.
- Parts, in this order: When to use · Inputs and preconditions · Track behaviour · Procedure · Output contract ·
  Evidence and stop conditions · Failure and recovery · Related. Commands need only Procedure and Output contract.
- `build`, `test-first`, `debug`, `verify` and `review` also have a table "Rationalisations and reality", because they're
  the ones that get skipped under pressure.
- At most 5,000 tokens, the important part first.
- Use `$ARGUMENTS`. Never write `$` and a digit: Claude Code replaces it.
- Link shared files as `${CLAUDE_PLUGIN_ROOT}/references/<file>.md` instead of copying them.
- A skill that reads repository, web or tool text points to `references/untrusted-content.md`.
- Some eval cases still expect skills to start that no longer do: see [Cases that need an update](14-evaluations.md#cases-that-need-an-update).
- Each way of working has at least 3 eval cases where it should start, 2 where it shouldn't, and 1 for behaviour.
- No eval requests inside `skills/`; Claude could take them as instructions.

**Agents** (`plugins/codeneym/agents/<name>.md`)

- `name`, `description` (at most 200 characters), `tools`, `model`, `maxTurns`, `color`. Claude Code ignores `hooks`,
  `mcpServers` and `permissionMode` in plugin agents, so they aren't allowed.
- Tools, turns and model are fixed in `scripts/check-agents.ts`. No `Agent` tool.
- At most 1,200 tokens, with an `## Output` section that names the status or verdict line.

**Playbooks** (`playbooks/`) name their triggers, lowest level, skills, agents and modules in the header. Every skill
named there must be used in a step. **Modules** (`orchestration/`) say when they're read.

**Changing words changes behaviour.** Run the affected evals before and after and give both results. Wording that
didn't help goes into [REJECTIONS.md](../evals/REJECTIONS.md).
