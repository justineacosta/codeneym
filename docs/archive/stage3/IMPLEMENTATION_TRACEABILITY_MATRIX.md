# Implementation Traceability Matrix

> **Archived record, kept as written.** Status at the end of Stage 3. The CAP and PR numbers are still used. Current: [coverage per capability](../../../evals/REFERENCE.md#coverage).

Requirement → capability → mechanism → source files → workflow → tests → evidence → status.
Capability IDs come from [CAPABILITY_IMPLEMENTATION_MATRIX.md](../architecture/CAPABILITY_IMPLEMENTATION_MATRIX.md);
requirement IDs PR-01..PR-13 from [STAGE_2_COMPLETION_REPORT.md](../architecture/STAGE_2_COMPLETION_REPORT.md).

**Status vocabulary:**
- `VERIFIED`: acceptance criteria met with test evidence in this environment (Windows 11, Claude Code 2.1.346).
- `IMPLEMENTED — NOT VERIFIED`: built and structurally checked, but its behaviour isn't proven by
  tests or live runs.
- `NOT STARTED`, `BLOCKED`, `DEFERRED — APPROVED` as defined in the Stage 3 brief.

**Test and evidence keys:**
- `U` unit tests (`tests/unit`)
- `C` contract tests (`tests/contract`)
- `P` process tests (`tests/process`)
- `S` static checks (`pnpm check:static`)
- `SM` isolated smoke install
- `SP(x)` entry spike x (DELTAS.md)
- `E` eval cases written, not run

| CAP | Capability | Mechanism (planned → actual location) | Workflow | Tests | Evidence | Status | Outstanding |
|---|---|---|---|---|---|---|---|
| CAP-01 | Install from a marketplace | `.claude-plugin/marketplace.json`, `plugins/*` | all | S (contract), SM | `claude plugin validate` passed for the marketplace and both plugins; isolated install of both succeeded | VERIFIED | GitHub-sourced install untested (not pushed) |
| CAP-02 | Versioned updates, minimum Claude Code version | `plugin.json` `version`/`engines` | release | S, SP(g) | engines warns but doesn't block local installs | IMPLEMENTED — NOT VERIFIED | Remote enforcement untested (D-07) |
| CAP-03 | User preferences | `userConfig` in both manifests; `src/lib/config.ts` `readCoreOptions/readGuardOptions` | all | U, P | options reach hooks as `CLAUDE_PLUGIN_OPTION_*` (P test: guard tightened by option) | VERIFIED | — |
| CAP-04 | Team configuration | `.codeneym/config.json`; `src/lib/config.ts`; `schemas/config.schema.json` | W2, W3 | U (validation, tighten-only, T-03 hardening), schema agreement | 212/212 tests | VERIFIED | — |
| CAP-05 | Session orientation digest | HK-1 `src/hooks/session-digest.ts` | W8 | C, P, S (budget) | worst-case digest ~325 tokens; live digest observed in SP(d) | VERIFIED | — |
| CAP-06 | Track selection | `references/tracks.md`; skills emit `TRACK:`; config `tracks.minimum` | all | S; E (behaviour cases) | — | IMPLEMENTED — NOT VERIFIED | Needs evals |
| CAP-07 | Codebase orientation | `skills/orient` + host Explore | W3 | S; E | — | IMPLEMENTED — NOT VERIFIED | Needs evals |
| CAP-08 | Requirements and acceptance criteria | `skills/define`, `templates/spec.md` | W2, W3 | S; E | — | IMPLEMENTED — NOT VERIFIED | Needs evals |
| CAP-09 | Spec/plan gap critique | `agents/plan-critic.md` | W3 | S (check-agents) | agent registered (SM details; SP(f) init) | IMPLEMENTED — NOT VERIFIED | Behaviour evals |
| CAP-10 | Technical research | `skills/research`, `agents/researcher.md` | W9 | S; E | — | IMPLEMENTED — NOT VERIFIED | Needs evals |
| CAP-11 | Planning with interfaces and verification | `skills/plan`, `templates/plan.md` | W2, W3 | S; E | — | IMPLEMENTED — NOT VERIFIED | Needs evals |
| CAP-12 | Per-task brief extraction | CLI `brief` (`src/cli/commands.ts`, `src/lib/plan.ts`) + plan fingerprint | W3 | C (6 cases incl. plan-change warning) | tests pass | VERIFIED | — |
| CAP-13 | Incremental implementation | `skills/build` | W1–W3 | S; E (+pressure) | — | IMPLEMENTED — NOT VERIFIED | Needs evals |
| CAP-14 | Delegated fresh-context execution | `skills/build` (delegated mode), `agents/implementer.md` | W3 | S | — | IMPLEMENTED — NOT VERIFIED | Live 4-task run (Phase 3 acceptance) |
| CAP-15 | Test-first discipline | `skills/test-first` | W1–W4 | S; E (+pressure) | — | IMPLEMENTED — NOT VERIFIED | Needs evals |
| CAP-16 | Systematic debugging | `skills/debug` | W4 | S; E (+pressure) | — | IMPLEMENTED — NOT VERIFIED | Needs evals |
| CAP-17 | Evidence capture | HK-3/4 `src/hooks/evidence-recorder.ts`, `src/lib/verify-classifier.ts` | W10 | U (49 classifier cases), C, P, SP(e), SP(d) | Windows Bash and PowerShell failure payloads parsed; live pass recorded in SP(d) | VERIFIED | macOS/Linux untested |
| CAP-18 | Change tracking | HK-2 `src/hooks/change-tracker.ts` | W10 | C, P, SP(d) | live edits counted (gen 2) | VERIFIED | Bash edits only via `bashEditDiff` (beta) |
| CAP-19 | Verification gate | HK-5 `src/hooks/stop-gate.ts` | W10 | C (advise, enforce, cap, floor, waiver, background tasks), P, SP(d) | live block → fix → pass → silent stop | VERIFIED | — |
| CAP-20 | Evidence table and waivers | `skills/verify`; CLI `ledger show/waive` | W1–W3 | C (waive, show, session fallback); E | CLI verified; skill wording not evaluated | IMPLEMENTED — NOT VERIFIED (skill) / VERIFIED (CLI) | Evals |
| CAP-21 | Long runs out of main context | `agents/verifier.md` (`model: haiku`) | W3 | S | — | IMPLEMENTED — NOT VERIFIED | Behaviour evals |
| CAP-22 | Review packages from git | CLI `review-package` | W5 | C (empty, invalid/unsafe range, redaction, numbering) | tests pass | VERIFIED | — |
| CAP-23 | Independent review | `skills/review`, `agents/reviewer.md` | W5 | S; E | — | IMPLEMENTED — NOT VERIFIED | Planted-defect recall evals |
| CAP-24 | Decisions memory | CLI `decisions add/list` | W5 | C | tests pass | VERIFIED | — |
| CAP-25 | Parallel review lenses | `workflows/review-lenses.js` | W5 (full) | S (contract: workflow API allowlist), SP(f) | registers as `codeneym:review-lenses` | IMPLEMENTED — NOT VERIFIED | End-to-end run; D-04 |
| CAP-26 | Responding to review feedback | `skills/respond` | W5 | S; E | — | IMPLEMENTED — NOT VERIFIED | Evals |
| CAP-27 | PR data via `gh` / user MCP | detection in review, respond, release skills | W5, W7 | S | — | IMPLEMENTED — NOT VERIFIED | Needs `gh` live test |
| CAP-28 | Security audit | `skills/audit`, `agents/security-auditor.md` | W6 | S; E | — | IMPLEMENTED — NOT VERIFIED | Vulnerable-fixture evals |
| CAP-29 | Complementary built-in reviews | mentioned in review/audit skills | W5, W6 | S | — | VERIFIED (host capability, referenced only) | — |
| CAP-30 | Documentation and ADRs | `skills/document`, templates | W2, W3 | S; E | — | IMPLEMENTED — NOT VERIFIED | Evals |
| CAP-31 | User-gated release | `skills/release` (`disable-model-invocation`) | W7 | S; SP(c) shows command-only skills stay out of the listing | — | IMPLEMENTED — NOT VERIFIED | Live release test |
| CAP-32 | Deployment | non-goal (user's CI/CD) | — | — | — | DEFERRED — APPROVED (non-goal in Stage 2) | — |
| CAP-33 | Destructive command guard | GD-1 `src/guard/bash-rules.ts` | all | U (44 positive / 33 negative), P | corpora pass; deny/ask JSON shape verified by spawning the bundle | VERIFIED (rules) | Not yet observed in a live Claude Code prompt |
| CAP-34 | Secret-leak guard | GD-2 `src/guard/write-rules.ts`, `src/lib/redact.ts` | all | U, P | corpora pass | VERIFIED (rules) | Live prompt not observed |
| CAP-35 | Permissions, modes, classifier | host | — | — | — | VERIFIED (host; codeneym only adds ask/deny) | — |
| CAP-36 | OS sandbox | host | — | — | — | VERIFIED (host, not used) | — |
| CAP-37 | Work state and resume | `src/lib/workspace.ts`, CLI workspace/status, `skills/status`, HK-1 | W8 | C | tests pass | VERIFIED (mechanics) | Live resume after compaction not tested |
| CAP-38 | Compaction survival | host + skills ≤ 5k tokens, critical rules first | W8 | S (budgets) | largest skill ~1.6k tokens (`claude plugin details`) | VERIFIED (budget) | — |
| CAP-39 | Health diagnostics | `skills/doctor`, CLI `doctor` | — | C | exit 5 on problems | VERIFIED (CLI) | — |
| CAP-40 | Project setup with approval | `skills/setup`, CLI `config validate` | — | C (validate), S | — | IMPLEMENTED — NOT VERIFIED (skill) | Eval: waits for approval |
| CAP-41 | Worktrees | host | — | — | — | VERIFIED (host; hooks resolve the git root from payload `cwd`) | — |
| CAP-42 | Plan mode | host | — | — | — | VERIFIED (host) | — |
| CAP-43 | Browser UI verification | host; referenced in verify skill and integrations doc | — | — | — | IMPLEMENTED — NOT VERIFIED | — |
| CAP-44 | Plugin-shipped settings | unsupported (F-30) | — | — | — | DEFERRED — APPROVED (unsupported) | — |
| CAP-45 | Plugin status line / keybindings | unsupported | — | — | — | DEFERRED — APPROVED (unsupported) | — |
| CAP-46 | In-UI panes (mods) | future | — | — | — | DEFERRED — APPROVED (Phase 5) | — |
| CAP-47 | Structural validation | `scripts/check-*.ts`, `claude plugin validate` | dev | S, SM | all checks pass | VERIFIED | — |
| CAP-48 | Behavioural evaluation | `evals/cases` (76), `scripts/gen-evals.ts`, `scripts/run-evals.ts` | dev | — | not run | IMPLEMENTED — NOT VERIFIED | Stage 4 live runs; format unverified (no dry run) |
| CAP-49 | Cross-platform builds and tests | esbuild; `.github/workflows/ci.yml` (3 OS × Node 22/24/26) | dev | Windows only | local Windows run | IMPLEMENTED — NOT VERIFIED | CI after a push |
| CAP-50 | Release automation | manual checklist (`docs/contributing/releasing.md`), local tags | dev | — | — | IMPLEMENTED — NOT VERIFIED | Changesets dropped (D-14); no GitHub Release script |
| CAP-51 | Telemetry | non-goal | — | S (no network code) | — | DEFERRED — APPROVED (non-goal) | — |

## Stage 3.1 orchestration (CAP-52..CAP-63)

Design: [../orchestration/](../orchestration/README.md). Statuses as of the O5 commit; the Stage 3.1
completion report has the final ones after smoke and eval runs.

| CAP | Capability | Mechanism (actual location) | Tests | Evidence | Status | Outstanding |
|---|---|---|---|---|---|---|
| CAP-52 | Task routing | `skills/orchestrate`, `orchestration/levels.md`, `routing.md`, `src/lib/capabilities.ts`, CLI `capabilities` | U (index fixtures), C, S (`check-capabilities`), E | index clean, ~1,979/2,000 tokens | IMPLEMENTED — NOT VERIFIED | routing evals |
| CAP-53 | Playbooks | `playbooks/*.md` (13) | S (`check-playbooks`), E | anatomy, links and skill references checked | IMPLEMENTED — NOT VERIFIED | scenario evals |
| CAP-54 | Task contracts and status | `src/lib/task.ts`, `run.ts`, CLI `task`, `run`; `schemas/task|run.schema.json`; templates | U, C, schema agreement | transitions, duplicate dispatch, cycles, attempts, collect scope check | VERIFIED | — |
| CAP-55 | Parallel work with conflict prevention | CLI dispatch (throughput checkpoint, overlap, worktree, `maxParallel`), `orchestration/parallel.md` | U (overlap), C | refusals tested | VERIFIED (CLI rules) · IMPLEMENTED — NOT VERIFIED (live parallel agents) | live worktree run |
| CAP-56 | Arena | `skills/arena`, `templates/arena-note.md`, CLI `verdict --kind arena` | S, C (policy off) | — | IMPLEMENTED — NOT VERIFIED | live run |
| CAP-57 | Interrogation | `skills/interrogate`, `agents/interrogator.md` | S (`check-agents`) | — | IMPLEMENTED — NOT VERIFIED | live run |
| CAP-58 | Evidence-bound VERIFIED, patch-id verdicts | CLI `task set-status`, `verdict`, `src/lib/patch-id.ts` | U (rebase-stable patch-id), C | VERIFIED refused without ledger pass; L3 author≠verifier; stale verdict after a code change | VERIFIED | — |
| CAP-59 | Controlled autonomy | `skills/autopilot`, `src/lib/run.ts` (contract, tick), CLI `run autonomy` | U, C | validation, arm/disarm, limits, policy off | VERIFIED (CLI) · IMPLEMENTED — NOT VERIFIED (skill) | live run |
| CAP-60 | Session pickup / safe pause | `skills/pickup`, HK-1 active-run line | C (digest line), S (digest budget) | worst-case digest ~410 tokens | IMPLEMENTED — NOT VERIFIED | live resume |
| CAP-61 | Orchestration journal | `src/lib/journal.ts`, CLI `journal` | U, C | redaction and append-only format tested | VERIFIED | — |
| CAP-62 | Principles library | `principles/*.md` (5) | S (every rule names an enforcer) | — | IMPLEMENTED — NOT VERIFIED | — |
| CAP-63 | Bar-not-lowered check | `src/lib/bar-check.ts`, CLI `check-bar` | U, C | skips, suppressions, deleted tests, fewer assertions | VERIFIED | — |

## Stage 2 requirements (PR-01..PR-13) → implementation

| PR | Requirement (Stage 2 wording) | Capabilities | Status |
|---|---|---|---|
| PR-01 | Proportional lifecycle guidance without ceremony on small tasks | CAP-05, 06, 08, 11, 13 | Digest VERIFIED; skills IMPLEMENTED — NOT VERIFIED (evals pending) |
| PR-02 | Evidence-backed completion | CAP-17, 18, 19, 20, 21 | Hooks and CLI VERIFIED (tests, SP(d)); verify skill and verifier agent IMPLEMENTED — NOT VERIFIED |
| PR-03 | Independent review with concrete findings | CAP-22, 23, 24, 25 | CLI VERIFIED; reviewer and workflow IMPLEMENTED — NOT VERIFIED |
| PR-04 | Safety guardrails | CAP-33, 34 | VERIFIED for rules and bundles (corpora: 100% positives, 0 false positives on the negative set); live prompts and E2E-05/06 not run |
| PR-05 | Native Windows/macOS/Linux | CAP-49 | Windows VERIFIED (tests, latency, spikes); macOS/Linux NOT VERIFIED (CI not run) |
| PR-06 | Graceful degradation under policy/surfaces | CAP-05, 17, 19, 25, 39 | Fail-open VERIFIED (process tests: garbage/empty stdin, missing env); hooks-disabled E2E-10 not run |
| PR-07 | Low context footprint and coexistence | CAP-05, 06 | VERIFIED: listing 2,094/2,400 chars; digest ≤ ~325 tokens; ~1,051 always-on tokens per `claude plugin details` |
| PR-08 | Resumable work | CAP-37, 38 | Mechanics VERIFIED (CLI tests, session fallback); live resume not tested |
| PR-09 | Team adoption | CAP-04, 40 | Config VERIFIED (tighten-only tests); setup skill IMPLEMENTED — NOT VERIFIED |
| PR-10 | Installable, versioned, publishable | CAP-01, 02, 47, 50 | Local install VERIFIED; engines advisory (D-07); release automation manual (D-14) |
| PR-11 | Measured quality | CAP-47, 48 | Static and automated tests VERIFIED; behavioural evals written, not run |
| PR-12 | Security and privacy | CAP-34, 51 | VERIFIED: redaction and quoting tests, no network code, no telemetry; injection evals not run |
| PR-13 | Extensibility | CAP-04 | VERIFIED: `verify.commands` and `tracks.minimum` tested; authoring guide written |
