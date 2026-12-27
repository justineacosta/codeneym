# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

A Claude Code plugin marketplace with two independent plugins: `codeneym` (skills, agents, playbooks, evidence hooks,
helper CLI) and the optional `codeneym-guard` (asks or denies before risky commands, writes and browser addresses).

## Commands

Node 22.18+ (24 for the eval tooling) and pnpm 11. Scripts are TypeScript run directly by Node. Run from the root.

| Command | Does |
|---|---|
| `pnpm build` | bundles `src/` into `plugins/*/dist/` |
| `pnpm check` | lint, typecheck, static checks, bundle freshness, all tests |
| `pnpm lint`, `pnpm format`, `pnpm typecheck` | Biome; `tsc` |
| `pnpm check:static` | plugin, skill, agent, playbook, budget, link, secret and eval-data checks |
| `pnpm test:plugin`, `pnpm test:eval` | tests of the plugins; tests of the eval tooling (UI ones need a Chromium browser) |
| `node --test tests/unit/guard.test.ts` | one test file; add `--test-name-pattern="<text>"` for one test |
| `pnpm smoke` | installs both plugins in a throwaway configuration |
| `claude --plugin-dir plugins/codeneym --plugin-dir plugins/codeneym-guard` | loads the working copy for one session |

The CLI tests (`tests/contract/cli`, `orchestration-*`, `integrations`) and `tests/process` run the **bundles** in `dist/`:
build first, or they test old code. The other tests import `src/`.

An installed codeneym runs from Claude Code's plugin cache, so this session's hooks and skills aren't the working copy
unless it was started with `--plugin-dir`.

## Rules

- Never hand-edit `plugins/*/dist/`. Edit `src/`, build, and commit the bundles with the source.
- No runtime dependencies, network calls or telemetry. No guard rule that approves anything.
- Every fix gets a test that failed before it. A change users notice gets a line in that plugin's `CHANGELOG.md`.
- Don't read held-out scenarios while improving the plugins: `evals/dataset/heldout*.ts`, `UI_HELDOUT` in
  `evals/dataset/ui.ts`, `tests/eval/*heldout*.test.ts`, and `HO-` entries in `evals/REFERENCE.md` and
  `evals/viewer.html`. Exclude these from broad searches.
- `pnpm evals` and `pnpm eval run --live` spend the user's Claude allowance: ask first. `pnpm eval run` isn't a sandbox.
- Documents are in `docs/`, one topic each, indexed by `docs/README.md`. New design decisions go into
  `docs/03-architecture.md` (Decisions). In `docs/archive/`, change only the note at the top of a record and link targets.

## Keeping the documentation current

When you change a plugin, skill, agent, playbook, orchestration module, principle, reference, template, hook, guard rule,
CLI command, workflow, script, evaluation or the flow between them, do both in the same change:

1. Update the documents in `docs/` that describe it, including their diagrams and counts. Find them by searching
   `docs/` (not `docs/archive/`) for the name of what you changed.
2. Add an entry to `docs/CHANGELOG.md` in the format at its top. If no document needed a change, say why.

The change isn't done until both are. A change users notice still also goes into that plugin's `CHANGELOG.md`.

## Architecture

**Skills judge, hooks check, agents isolate, files remember.** A rule that must not depend on Claude's judgement belongs
in a hook or the CLI, not in skill text.

- **Source to plugin.** `scripts/build-config.ts` maps each bundle to its entry. Files in `src/hooks/entry/` and
  `src/guard/entry/` are thin wrappers around `runHook` (`src/lib/hook-io.ts`), which catches every error and exits 0.
  `src/cli/main.ts` dispatches to `COMMANDS` in `commands.ts`; run, task and verdict handling is in `orchestration.ts`.
- **Evidence.** Each edit raises the session ledger's *generation* (`src/lib/ledger.ts`). Edit tools are seen by
  `change-tracker`; shell edits are found by comparing file hashes (`tree.ts`). A check is recorded only if
  `verify-classifier.ts` trusts its exit code (not piped, no `||`). `stop-gate` advises or blocks when nothing passed at
  the current generation. `**/*.md` and `docs/**` don't count as code by default.
- **Orchestration.** The `orchestrate` skill reads `orchestration/`, `playbooks/` and `principles/` on demand. The CLI
  enforces task contracts, status changes (`TRANSITIONS` in `src/lib/task.ts`), non-overlapping files and reviews tied to
  the diff by `git patch-id`. Route choice, approvals, task permissions and autopilot scope are only instructions;
  `docs/SECURITY.md` lists what is enforced.
- **State.** The ledger is in the plugin data folder; work items are in `.codeneym/run/<id>/` (ignored by git); team
  settings are in `.codeneym/config.json`. Repository content isn't trusted: a project may only make settings stricter.

## Conventions

- Hooks never throw and print only documented JSON. The guard never returns `allow`.
- Start programs with argument lists, never through a shell.
- Call `lookAtTree` (slow, runs git) before `updateLedger`, never inside its lock.
- Compare paths with `relativeInside` and `samePlace` (`src/lib/paths.ts`), never as text.
- Errors are one line starting with a code from `src/lib/errors.ts`.
- TypeScript must be erasable (no enums or parameter properties); relative imports end in `.ts`.
- Tests build fake credentials from parts, or mark the line `fake-secret`; otherwise `check:secrets` fails.
- Names such as `HOOKS_AUTOMATION_AND_MCP_DESIGN §4.3` in comments refer to designs in `docs/archive/`.

## Things that change together

| When you change | Also |
|---|---|
| the set of skills, agents, playbooks, modules or principles | `scripts/lib/catalog.ts` |
| skill or agent frontmatter | `pnpm gen:commands` (tables in `docs/05-skills.md`) |
| skill descriptions, session digest, capability index | budgets are nearly used up; something else may have to go |
| the config format in `src/lib/config.ts` | `plugins/codeneym/schemas/config.schema.json` (a test compares them), `docs/12-configuration-and-state.md` |
| a CLI command | `helpText()` in `src/cli/commands.ts`, `docs/11-cli-reference.md` |
| a guard rule, or what counts as a check | `docs/10-guard.md`, `docs/09-hooks-and-evidence.md` |
| cases in `scripts/gen-evals.ts` | `pnpm gen:evals`; don't edit `evals/cases/` |
| `evals/dataset/` | `pnpm eval selftest`, `pnpm eval lock --reason "…"`, `pnpm eval docs`, `pnpm eval view` |
| how a grader decides | raise `GRADER_VERSION` in `scripts/eval/graders.ts` first |
| the wording of a skill, agent or playbook | behaviour changes: run affected evals before and after (live, so ask) |

Skill and agent format rules are in `docs/13-development.md`, evaluations in `docs/14-evaluations.md`, release steps in
`docs/17-release.md`.
