# codeneym: Project Structure

> **Archived record, kept as written.** Followed in Stage 3, with orchestration files and the eval tooling added later. Current: [Project structure](../../DEVELOPMENT_AND_TESTING.md#project-structure).

> Stage 2 deliverable 12 of 19 · 2026-12-15 · Status: for review · **Design only. Do not
> scaffold until Stage 3 is approved.**
>
> Markers: **[M]** mandatory · **[O]** optional · **[G]** generated (committed, CI checks it is
> fresh) · **[D]** development-only (not shipped inside a plugin) · **[S]** shipped to users.

## 1. Repository tree

```text
codeneym/                                   # git repo = marketplace
├── .claude-plugin/
│   └── marketplace.json                    [M][S] marketplace "codeneym": entries ./plugins/codeneym, ./plugins/codeneym-guard
│
├── plugins/
│   ├── codeneym/                           [M][S] core plugin root (${CLAUDE_PLUGIN_ROOT} at runtime)
│   │   ├── .claude-plugin/
│   │   │   └── plugin.json                 [M] name, version, description, author, license, homepage, repository, engines, userConfig
│   │   ├── skills/                         [M] default folder (F-02)
│   │   │   ├── orient/SKILL.md
│   │   │   ├── define/SKILL.md
│   │   │   ├── research/SKILL.md
│   │   │   ├── plan/SKILL.md
│   │   │   ├── build/SKILL.md
│   │   │   ├── test-first/SKILL.md
│   │   │   ├── debug/SKILL.md
│   │   │   ├── verify/SKILL.md
│   │   │   ├── review/SKILL.md
│   │   │   ├── respond/SKILL.md
│   │   │   ├── audit/SKILL.md
│   │   │   ├── document/SKILL.md
│   │   │   ├── release/SKILL.md            (disable-model-invocation)
│   │   │   ├── status/SKILL.md             (disable-model-invocation)
│   │   │   ├── doctor/SKILL.md             (disable-model-invocation)
│   │   │   ├── help/SKILL.md               (disable-model-invocation)
│   │   │   └── setup/SKILL.md              (disable-model-invocation)
│   │   │       └── <skill>/references/*.md [O] skill-specific deep material
│   │   ├── agents/                         [M] default folder
│   │   │   ├── implementer.md
│   │   │   ├── reviewer.md
│   │   │   ├── security-auditor.md
│   │   │   ├── plan-critic.md
│   │   │   ├── verifier.md
│   │   │   └── researcher.md
│   │   ├── hooks/
│   │   │   └── hooks.json                  [M] exec-form entries → ../dist/hooks/*.mjs
│   │   ├── workflows/
│   │   │   └── review-lenses.js            [O] parallel review lenses (fallback exists)
│   │   ├── references/                     [M] shared vocabulary, read via ${CLAUDE_PLUGIN_ROOT}/references/...
│   │   │   ├── tracks.md
│   │   │   ├── evidence.md
│   │   │   ├── severity.md
│   │   │   ├── definition-of-done.md
│   │   │   ├── review-checklist.md
│   │   │   ├── security-checklist.md
│   │   │   ├── handoff-formats.md
│   │   │   └── untrusted-content.md
│   │   ├── templates/                      [M]
│   │   │   ├── spec.md  plan.md  task-brief.md  review-report.md
│   │   │   └── adr.md   release-notes.md  research-note.md
│   │   ├── schemas/                        [M] config.schema.json, ledger.schema.json (for editors and the CLI)
│   │   ├── dist/                           [G][M] built from src/, committed, not minified
│   │   │   ├── hooks/session-digest.mjs  change-tracker.mjs  evidence-recorder.mjs  stop-gate.mjs
│   │   │   └── cli.mjs
│   │   ├── README.md                       [M] user-facing plugin readme
│   │   ├── CHANGELOG.md                    [G] from Changesets
│   │   └── LICENSE                         [M]
│   │
│   └── codeneym-guard/                     [O][S] safety plugin
│       ├── .claude-plugin/plugin.json      [M]
│       ├── hooks/hooks.json                [M]
│       ├── dist/hooks/bash-guard.mjs  write-guard.mjs   [G]
│       ├── README.md  CHANGELOG.md  LICENSE
│
├── src/                                    [D] TypeScript sources (bundled into plugins/*/dist)
│   ├── lib/                                # shared, no Claude Code specifics where possible
│   │   ├── hook-io.ts                      # stdin read with timeout, sync stdout, output builders
│   │   ├── ledger.ts                       # schema, atomic write, lock, generation logic
│   │   ├── config.ts                       # load + validate + tighten-only merge
│   │   ├── paths.ts                        # data dir, workspace, normalisation
│   │   ├── redact.ts                       # secret patterns, command redaction
│   │   ├── shell-tokenize.ts               # bash/PowerShell tokenizer for guard + classifier
│   │   ├── verify-classifier.ts            # verification command patterns
│   │   ├── errors.ts                       # CN_<AREA>_<REASON> catalogue
│   │   └── log.ts                          # opt-in JSONL debug log
│   ├── hooks/                              # entrypoints: session-digest, change-tracker, evidence-recorder, stop-gate
│   ├── guard/                              # entrypoints: bash-guard, write-guard; rules/*.ts
│   ├── cli/                                # cli.ts + commands/*.ts
│   └── workflows/                          # (if review-lenses needs a build step; else authored directly)
│
├── tests/                                  [D]
│   ├── unit/                               # node:test, per module
│   ├── contract/                           # hook stdin fixtures → expected stdout/exit; plugin contract checks
│   ├── process/                            # spawn built bundles on each OS; latency benchmarks
│   └── fixtures/                           # hook payloads (from documented examples), mini repos, plans
│
├── evals/                                  [D] never packaged inside plugins (SP skill-layout lesson)
│   ├── cases/<skill-or-agent>/<case>/      # claude plugin eval format: prompt.md + graders/*.md
│   ├── scenarios/                          # headless gate/guard scenarios (stream-json assertions)
│   ├── fixtures/                           # throwaway repos (JS, Python, Go), pressure variants
│   ├── REJECTIONS.md                       # wording changes rejected on eval evidence
│   └── README.md                           # how to run, isolation rules, pinned versions
│
├── scripts/                                [D]
│   ├── build.ts                            # esbuild bundles → plugins/*/dist
│   ├── check-contract.ts                   # manifests, hooks.json, paths, engines, matcher strings
│   ├── check-skills.ts                     # anatomy, frontmatter, budgets, forbidden phrases, links
│   ├── check-agents.ts                     # frontmatter fields, tools allowlist, budgets
│   ├── check-context.ts                    # listing + digest budgets
│   ├── check-dist-fresh.ts                 # rebuild and diff dist/
│   ├── gen-command-reference.ts            # docs/user/commands.md from frontmatter
│   ├── smoke-install.ts                    # local marketplace add + install via claude CLI (CI)
│   └── release.ts                          # tags <plugin>--v<ver>, GitHub release notes
│
├── docs/
│   ├── architecture/                       # Stage 2 design (this folder)
│   ├── user/                               # getting-started, tracks, commands (generated), config, guard, troubleshooting
│   └── contributing/                       # authoring skills/agents, eval policy, release process
│
├── research/                               # Stage 1 research (preserved)
├── .github/
│   ├── workflows/ci.yml  evals.yml  release.yml
│   └── ISSUE_TEMPLATE/  PULL_REQUEST_TEMPLATE.md
├── .changeset/                             [D]
├── package.json  pnpm-workspace.yaml  pnpm-lock.yaml  tsconfig.json  biome.json   [D] repo root only
├── README.md  LICENSE  NOTICE  SECURITY.md  CONTRIBUTING.md  CODE_OF_CONDUCT.md
└── CLAUDE.md                               [D] instructions for agents working on this repo (never inside plugins)
```

## 2. Purpose of each major directory

| Directory | Purpose | Shipped? |
|---|---|---|
| `.claude-plugin/` (root) | Marketplace catalogue | Yes (read by `/plugin marketplace add`) |
| `plugins/codeneym/` | Core plugin; everything under it is copied to the user's plugin cache | Yes |
| `plugins/codeneym-guard/` | Optional safety plugin | Yes |
| `plugins/*/dist/` | Bundled hook and CLI code; generated but committed (installs don't build) | Yes |
| `plugins/codeneym/references/`, `templates/`, `schemas/` | Shared material for skills and agents via `${CLAUDE_PLUGIN_ROOT}` | Yes |
| `src/` | Source of truth for all executable code | No |
| `tests/` | Unit, contract and process tests | No |
| `evals/` | Behavioural evaluation | No |
| `scripts/` | Build, checks, release | No |
| `docs/` | Architecture, user and contributor docs | No (linked from READMEs) |
| `research/` | Stage 1 research | No |

## 3. Mandatory vs optional per plugin (official conventions)

| File | Required by Claude Code? | codeneym policy |
|---|---|---|
| `.claude-plugin/plugin.json` | Optional; only `name` required inside (F-01) | **Mandatory**, with `version`, `engines`, metadata |
| `skills/<name>/SKILL.md` | Convention for skills | Mandatory for core |
| `agents/*.md` | Convention for agents | Mandatory for core |
| `hooks/hooks.json` | Convention for hooks | Mandatory for both plugins |
| `workflows/*.js` | Convention for workflows | Optional |
| `README.md`, `LICENSE` | Not required | Mandatory (directory submission readiness) |
| `package.json`, lockfile | Would trigger dependency install (F-06) | **Forbidden inside plugins** |
| `CLAUDE.md` | Never loaded from a plugin root (F-30) | **Forbidden inside plugins** (avoids a false expectation) |
| `bin/` | Optional component | Not used (CLI invoked via `node` path; avoids Windows `.cmd` shim issues, F-19) |

Manifest rules (contract checker): all paths start with `./`; forward slashes; no `..`; no path
leaves the plugin root after symlink resolution ([V] Stage 1 group 08 errors); no unknown keys.

## 4. Portable vs Claude Code-specific separation

| Layer | Location | Portability |
|---|---|---|
| Skill procedures, references, templates | `plugins/codeneym/skills`, `references`, `templates` | Portable content (Agent Skills spec subset + additive Claude Code fields, F-11) |
| Agent definitions | `plugins/codeneym/agents` | Claude Code-specific frontmatter (`tools`, `maxTurns`); prompt bodies are portable prose |
| Hooks, workflow, CLI | `hooks/`, `workflows/`, `dist/` | Claude Code-specific |
| `src/lib/*` | Shared library | Mostly host-neutral (ledger, config, tokenizer); `hook-io.ts` is the Claude Code adapter |

Connection: skills reference shared material by `${CLAUDE_PLUGIN_ROOT}` paths. A future
`scripts/export-portable.ts` could strip Claude Code-only frontmatter and rewrite those paths for
other hosts (future enhancement, not in scope).

## 5. Generated files policy

| Generated file | Generator | Check |
|---|---|---|
| `plugins/*/dist/**` | `scripts/build.ts` | `check-dist-fresh` in CI |
| `plugins/*/CHANGELOG.md` | Changesets | release workflow |
| `docs/user/commands.md` | `gen-command-reference.ts` | CI diff |
| Schemas → TS types (optional) | build step | CI diff |

## 6. User-project footprint (created by codeneym at runtime)

```text
<user-repo>/
├── .codeneym/
│   ├── config.json        # only via /codeneym:setup, with approval; committed by the team if desired
│   ├── .gitignore         # contains: run/
│   └── run/
│       ├── .session       # current session id (fallback for the CLI)
│       └── <work-id>/     # orientation.md, task-<n>-brief.md, task-<n>-report.md, review-<n>.md, decisions.md, state.json
└── docs/                  # only in full/standard tracks when the user agrees: specs/, plans/, adr/
```

Outside the repo: `~/.claude/plugins/data/<plugin-id>/sessions/*.json` and `logs/` (opt-in).
