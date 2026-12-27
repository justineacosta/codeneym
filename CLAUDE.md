# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

This repo is a Claude Code plugin marketplace with two independent plugins: `codeneym` (skills, agents, playbooks,
evidence hooks, helper CLI) and the optional `codeneym-guard` (asks or denies before risky commands and writes).

## Rules

- Never hand-edit `plugins/*/dist/`. Edit `src/`, run `pnpm build`, and commit the bundles with the source.
- Before claiming a change works, run `pnpm check` (or the narrower `pnpm test` / `pnpm check:static`)
  and report the result.
- Skills must pass `pnpm check:skills` (anatomy, budgets, no `$<digit>` placeholders, links).
- One document per topic: `docs/*.md`, listed in the README. New design decisions go into
  `docs/03-architecture.md` (Decisions). `docs/archive/` holds records of earlier stages: don't change
  their text. Only the note at the top of each, which names the current document, is kept up to date.
- Don't add runtime dependencies, network calls or telemetry.
- Every fix gets a test that failed before it. A change users will notice gets a line in that plugin's `CHANGELOG.md`.
- Don't read `evals/dataset/heldout*.ts` while improving the plugins; those scenarios are kept for final checks.
- `pnpm evals` and `pnpm eval run --live` spend the user's Claude allowance: ask first. `pnpm eval run` isn't a sandbox.

## Commands

Node 22.18+ (24 for the eval tooling) and pnpm 11. Scripts are TypeScript run directly by Node.

| Command | Does |
|---|---|
| `pnpm build` | bundles `src/` into `plugins/*/dist/` |
| `pnpm check` | lint, typecheck, static checks, bundle freshness, all tests |
| `pnpm lint`, `pnpm format`, `pnpm typecheck` | Biome; `tsc` |
| `pnpm test:plugin`, `pnpm test:eval` | tests of the plugins; tests of the eval tooling (UI ones need Edge, Chrome or Chromium) |
| `node --test tests/unit/guard.test.ts` | one test file; add `--test-name-pattern="<text>"` for single tests |
| `pnpm smoke` | installs both plugins in a throwaway configuration |
| `claude --plugin-dir plugins/codeneym --plugin-dir plugins/codeneym-guard` | loads the working copy for one session |

`tests/contract` and `tests/process` mostly run the **bundled** files in `dist/`, so run `pnpm build` first or they test
old code. `tests/unit` imports `src/`.

## Architecture

Skills judge, hooks check, agents isolate, files remember. Rules that must not depend on Claude's judgement belong in
the hooks or the CLI, not in skill text. The full picture is in `docs/03-architecture.md`.

- **Entry points.** `scripts/build-config.ts` maps each bundle to its source. Files in `src/hooks/entry/` and
  `src/guard/entry/` are thin wrappers around `runHook` (`src/lib/hook-io.ts`), which catches every error and exits 0;
  the logic is in the handlers next to them. `src/cli/main.ts` dispatches to `COMMANDS` in `commands.ts`; run, task and
  verdict handling is in `orchestration.ts`. `src/lib/` is shared by all of them.
- **Evidence.** Each edit raises the session ledger's *generation* (`src/lib/ledger.ts`). `change-tracker` sees edit
  tools; `src/lib/tree.ts` finds shell edits by comparing file hashes. `evidence-recorder` records a check only if
  `verify-classifier.ts` accepts the command, so piped or `||` commands don't count. `stop-gate` reports, or in
  `enforce` blocks, when no check passed at the current generation.
- **Orchestration.** The `orchestrate` skill reads files in `orchestration/`, `playbooks/` and `principles/` on demand.
  The CLI enforces contracts, allowed status changes (`TRANSITIONS` in `src/lib/task.ts`), non-overlapping files and
  approvals, which are tied to the reviewed code by `git patch-id`.
- **What code can't guarantee.** Tracks, minimum tracks, approvals, a task's permissions and an autopilot's scope are
  instructions to Claude. `docs/SECURITY.md` lists what is enforced; keep that list true when you change a hook or the CLI.
- **State.** The ledger is in the plugin data folder; work items are in `.codeneym/run/<id>/` (ignored by git); team
  settings are in `.codeneym/config.json`. Repository content isn't trusted: a project may only make settings stricter.

## Conventions

- Hooks never throw and print only documented JSON. The guard never returns `allow`.
- Start programs with argument lists, never through a shell.
- Compare paths with `relativeInside` and `samePlace` (`src/lib/paths.ts`), never as text.
- Errors are one line starting with a code from `src/lib/errors.ts`, such as `CN_PLAN_TASK_NOT_FOUND`.
- TypeScript must be erasable (no enums or parameter properties), and relative imports end in `.ts`.
- Tests build fake credentials from parts, or mark the line with `fake-secret`; otherwise `check:secrets` fails.
- Names like `HOOKS_AUTOMATION_AND_MCP_DESIGN §4.3` in comments refer to archived designs. Where they differ from
  `docs/`, the current document is right.

## Things that change together

| When you change | Also |
|---|---|
| the set of skills, agents, playbooks, modules or principles (a design decision) | `scripts/lib/catalog.ts` |
| skill or agent frontmatter | `pnpm gen:commands` (tables in `docs/05-skills.md`) |
| skill descriptions, session digest, capability index | their budgets are nearly used up; something else may have to go |
| the config format in `src/lib/config.ts` | `plugins/codeneym/schemas/config.schema.json` (a unit test compares them) and the table in `docs/12-configuration-and-state.md` |
| a CLI command, guard rule or what counts as a check | its table in `docs/11-cli-reference.md`, `docs/10-guard.md` or `docs/09-hooks-and-evidence.md` |
| cases in `scripts/gen-evals.ts` | `pnpm gen:evals`; don't edit the generated `evals/cases/` |
| `evals/dataset/` | `pnpm eval selftest`, `pnpm eval lock --reason "…"`, `pnpm eval docs` |
| the wording of a skill, agent or playbook | it changes behaviour: affected evals before and after (live, so ask) |

Skill and agent format rules, eval grading and the dataset are described in `docs/13-development.md` and `docs/14-evaluations.md`; release
steps are in `docs/17-release.md`.
