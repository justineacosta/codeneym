# Stage 3 Implementation Report: codeneym

> **Archived record, kept as written.** Orchestration was added and many defects were fixed since. Current: [Architecture](../../03-architecture.md).

- Date: 2026-12-20
- Branch: `claude/stage3-implementation` (from Stage 2 commit `5c3c730`); nothing pushed
- Environment: Windows 11, Node 26.7.0, pnpm 11.5.0, Claude Code 2.1.346
- Source of truth: the approved Stage 2 documents in `docs/architecture/` (approved by the user on
  2026-12-15)

## 1. Summary

Stage 3 implemented the approved codeneym design across roadmap Phases 0–4:

- **Marketplace.** One marketplace with two plugins:
  - `codeneym` 0.3.0: 17 skills, 6 agents, 4 hooks, 1 workflow, a helper CLI, references,
    templates and schemas.
  - `codeneym-guard` 0.1.0: 2 PreToolUse hooks.
- **Development infrastructure:**
  - TypeScript sources, esbuild bundles and Biome.
  - Seven static checkers.
  - 212 automated tests (unit, contract and process).
  - An isolated smoke install.
  - 76 behavioural eval cases.
  - CI workflow definitions.
- **Documentation:** user and contributor docs.

**Run against the real Claude Code 2.1.346 (Windows only):**
- All 7 entry spikes.
- An isolated marketplace install of both plugins.
- An end-to-end run of the stop gate in enforce mode.

**Not run in Stage 3:**
- The behavioural evals (live model runs were out of scope by your decision).
- CI on macOS and Linux (nothing has been pushed).
- Live runs of the individual skills and of the workflow.

## 2. Architecture alignment

| Stage 2 element | Implemented as | Aligned? |
|---|---|---|
| Two plugins, one marketplace (ADR-001/002) | `.claude-plugin/marketplace.json`, `plugins/codeneym`, `plugins/codeneym-guard` | Yes |
| 12 model-invocable and 5 command-only skills (ADR-004/015) | `plugins/codeneym/skills/*/SKILL.md`; command-only skills use `disable-model-invocation: true` | Yes |
| 6 agents, tools allowlists, depth 1 | `plugins/codeneym/agents/*.md`; enforced by `check-agents` | Yes |
| Core hooks HK-1..5, exec form, fail-open | `plugins/codeneym/hooks/hooks.json` → `dist/hooks/*.mjs` | Yes (plus `fork`/`MultiEdit` matchers, D-03) |
| Guard GD-1/2, ask/deny only, fail-open with opt-in deny on internal errors | `plugins/codeneym-guard` | Yes |
| Ledger `codeneym.ledger/1` in `${CLAUDE_PLUGIN_DATA}` | `src/lib/ledger.ts`, `schemas/ledger.schema.json` | Yes |
| Tighten-only project config (ADR-007) | `src/lib/config.ts`, `schemas/config.schema.json` | Yes, hardened (D-02) |
| CLI commands and exit codes (HOOKS §4.2) | `src/cli/*` → `dist/cli.mjs` | Yes (plus `workspace update/list`, `decisions list`, D-09) |
| review-lenses workflow (WF-1) | `plugins/codeneym/workflows/review-lenses.js` | Partly: lens agents aren't tool-restricted (D-04) |
| No MCP, mods or telemetry (ADR-011/012) | Not present; `check-contract` rejects `.mcp.json` | Yes |
| Stack: Node ≥ 22, TypeScript, esbuild, Biome, node:test, pnpm | As designed | Yes, minus Changesets, Ajv, yaml and markdownlint (D-06, D-14) |

## 3. Work completed, by phase

| Phase | Delivered |
|---|---|
| Entry checklist | Docs re-check (`docs/architecture/DELTAS.md`); `engines` floor kept at 2.1.346; spikes (a)–(g) run and recorded |
| 0 Foundations | Toolchain; `src/lib` (errors, paths, atomic writes and locking, redaction, tokenizer, verification classifier, config, ledger, workspace, plan parser, git, hook I/O, logging); build; checkers (contract, skills, agents, context, links, dist freshness, command reference); tests; smoke install; CI and eval workflows |
| 1 MVP | Core hooks (advise/off); skills define, plan, build, test-first, debug, verify, review, status, doctor, help; agents reviewer, verifier, implementer; CLI workspace, review-package, decisions, ledger, status, doctor; references and templates |
| 2 Core ecosystem | Skills orient, research, respond, audit, document, release, setup; agents security-auditor, plan-critic, researcher; enforce mode with block cap and waivers; project config and schema; CLI brief and config validate; guard plugin |
| 3 Advanced | Delegated per-task build (in `build`); review-lenses workflow with a sequential fallback; pressure eval cases; plan fingerprinting in `brief`. Eval result history needs live runs (Stage 4) |
| 4 Integrations | `gh` detection and fallbacks in review, respond and release; browser and tracker guidance; `docs/user/integrations.md` |
| Docs | READMEs, getting started, tracks, workflows, generated command reference, hooks, guard, configuration, CLI, integrations, troubleshooting, authoring, releasing, evals |

## 4. Deviations from Stage 2 (all documented)

| ID | Deviation | Reason | Impact |
|---|---|---|---|
| D-01 | Methodology skill anatomy adds "Inputs and preconditions", "Failure and recovery" and "Related" sections | The Stage 3 brief §5 requires preconditions, error recovery and cross-references | Longer skills, still within the 5,000-token budget (largest ~1.6k tokens) |
| D-02 | Evidence classifier ignores runs whose exit code may not belong to the runner (piped, `;`, `&`, `\|\|`, background); project config rejects no-op verify commands and ignore-everything globs | An exit code after `\| tail` is tail's; a repository could otherwise switch the gate off (T-03) | Fewer false "verified" results; skills and the digest tell Claude to run checks directly |
| D-03 | SessionStart matcher adds `fork`; edit matchers add `MultiEdit` | `fork` is a documented SessionStart source; `MultiEdit` is harmless if absent | Forked sessions get a digest and a fresh ledger |
| D-04 | Workflow lens agents receive the reviewer contract by path and aren't tool-restricted | Documented `agent()` options don't select a named agent type | Weaker least privilege in the workflow path; sequential lenses with real agents remain the strict option (documented in the skill and user docs) |
| D-05 | Evals are run through a staging script | `claude plugin eval` needs the eval folder below the plugin | Evals stay unshipped |
| D-06 | No Ajv, `yaml` or markdownlint dev dependencies | Not in the user-approved dependency list | Frontmatter parsed by a small dev parser; schema/validator agreement tested structurally; Markdown style not linted |
| D-07 | `engines` doesn't block local-folder installs | Spike (g): Claude Code warns but loads | The minimum version is stated in all READMEs; remote enforcement untested |
| D-08 | Advise mode shows one note per change generation, not one per stop | Avoids repeating the same note on every turn | Still "≤ 1 note per stop" |
| D-09 | CLI adds `workspace update`, `workspace list`, `decisions list` and a `fixed` decision value | Skills need to record phase, task progress and artifacts | Additive |
| D-10 | Project config adds `stopGate.maxBlocks` (1–3) and `guard.protectedPaths` | Named in ARCHITECTURE §3.2 and the guard rules, missing from the schema sketch | Additive, tighten-only |
| D-11 | One bundle per hook (not one combined bundle) | Spike (a): p95 54–103 ms on Windows, within the 150 ms target | R-03 decision taken |
| D-12 | Enforce mode doesn't block while a background shell task is running (falls back to the note) | Stop input exposes `background_tasks`; blocking while tests run would loop | Fewer pointless blocks |
| D-13 | No separate 0.1.0/0.2.0 tags | Phases were completed in one Stage 3 run; versions set to the final scope (core 0.3.0, guard 0.1.0) | Tags exist only for the final versions |
| D-14 | Changesets dropped; manual versions and changelogs | Changesets versions npm packages; plugins have no `package.json` by design | Release automation is a documented manual checklist |

D-04, D-05, D-06, D-07 and D-14 are also recorded in `docs/architecture/TECHNICAL_DECISIONS.md`
("Stage 3 implementation corrections").

## 5. Security posture (as implemented)

- **Hooks and CLI:** no network, no shell (exec form; git via `execFile` with argument arrays; refs
  that look like options are rejected), no `eval`. They write only to the plugin data folder, plus
  `.codeneym/` for CLI and work files.
- **Redaction:** known token formats, secret-named assignments, `--password`-style flags, URL
  credentials and bearer tokens are redacted in the ledger, logs and review packages.
- **Repository text is data:**
  - The session digest quotes repository values on one line and length-limits them.
  - Briefs and review packages carry an "untrusted data" header.
  - Six skills and all read-only agents carry untrusted-content rules.
- **Guard:** never returns `allow`. Its rules are covered by positive and negative corpora (44
  positive, 33 negative command cases, plus write cases).
- **Agents:** least privilege through `tools` allowlists only; no `Agent` tool.
- **No secrets in the repo.** Test fixtures build fake tokens at runtime, so secret scanners don't
  flag them.

## 6. Known gaps

See [STAGE_3_KNOWN_ISSUES.md](STAGE_3_KNOWN_ISSUES.md). The main ones:
- behavioural evals not run;
- CI not run (macOS and Linux untested);
- the workflow and the individual skills not exercised live;
- `engines` advisory for local installs.
