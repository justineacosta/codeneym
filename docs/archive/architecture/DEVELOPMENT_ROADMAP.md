# codeneym: Development Roadmap (Stage 3 and beyond)

> **Archived record, kept as written.** Phases 0 to 3 were carried out in Stage 3. An orchestration stage (3.1) and a validation stage (4) followed. Current: [Preparing a release](../../TROUBLESHOOTING_AND_RELEASE.md#preparing-a-release).

> Stage 2 deliverable 16 of 19 · 2026-12-15 · Status: for review. **Nothing here has been
> executed.** Stage 3 starts only after user approval of the Stage 2 design.

## 1. Sequencing overview

```mermaid
flowchart LR
  P0[Phase 0<br/>Foundations] --> P1[Phase 1<br/>MVP plugin]
  P1 --> P2[Phase 2<br/>Core ecosystem]
  P2 --> P3[Phase 3<br/>Advanced]
  P2 --> P4[Phase 4<br/>Optional integrations]
  P3 --> P5[Phase 5<br/>Future]
  P4 --> P5
```

| Tier | Phases | Outcome |
|---|---|---|
| Minimum viable plugin | P0 + P1 | Installable core: 10 skills, 3 agents, core hooks (advise mode), CLI basics |
| Core ecosystem | P2 | All 17 skills, 6 agents, enforce mode, project config, guard plugin |
| Advanced capabilities | P3 | Delegated per-task execution, parallel review workflow, hardened evals |
| Optional integrations | P4 | Documented recipes and detection for `gh`, user MCP servers, browser verification |
| Future enhancements | P5 | Mod UI plugin, portable export, directory listing, CI evidence |

## 2. Stage 3 entry checklist (before Phase 0 coding)

1. User approval of the Stage 2 documents (or the requested changes applied).
2. Re-check critical docs against the then-current Claude Code: hooks reference (events, I/O),
   skills (frontmatter, budgets, substitutions), sub-agents (fields), plugins reference (manifest,
   `userConfig`, `engines`), workflows (API). Record deltas in `docs/architecture/DELTAS.md`.
3. Confirm `engines` floor (currently 2.1.346) against the latest release.
4. Spike checks (time-boxed, throwaway): (a) exec-form `node` hook latency on Windows/macOS/Linux;
   (b) `${CLAUDE_PLUGIN_ROOT}`/`${CLAUDE_PLUGIN_DATA}`/`${CLAUDE_SESSION_ID}` substitution in a
   plugin skill; (c) `disable-model-invocation` skills absent from the listing; (d) Stop-hook
   block + `reason` round trip; (e) `PostToolUseFailure` payload for a failing Bash command on
   Windows (PowerShell tool vs Git Bash); (f) workflow script loading from a plugin; (g) whether
   `engines` blocks loading on older versions.

---

## 3. Phase 0: Foundations

- **Objective:** a working repository, toolchain and empty-but-installable plugins with CI.
- **Components:** monorepo layout (PROJECT_STRUCTURE), TS/Biome/esbuild/pnpm setup, `src/lib`
  skeleton (hook-io, errors, paths, log), build script, `check-contract`, `check-skills`,
  `check-agents`, `check-context`, `check-dist-fresh`, CI workflows, marketplace + two plugin
  manifests with a trivial skill, smoke install script.
- **Dependencies:** none. **Prerequisites:** §2 checklist.
- **Deliverables:** `pnpm check` (lint + typecheck + test) green on 3 OS; `claude plugin validate`
  clean; local marketplace install passes in CI.
- **Testing:** L0–L4 skeleton.
- **Acceptance criteria:**
  - A fresh clone, `pnpm install`, `pnpm check` passes on Windows, macOS and Linux.
  - `claude plugin marketplace add ./` then `install codeneym@codeneym` works in CI; headless init
    shows no `plugin_errors`.
  - A trivial hook bundle runs in exec form on all 3 OSes with measured p95 latency recorded.
- **Risks:** Node spawn latency on Windows (R-03); Claude Code CLI availability in CI (R-11).

## 4. Phase 1: Minimum viable plugin

- **Objective:** deliver the core value: proportional methodology plus enforced-evidence
  infrastructure (advise mode) plus independent review.
- **Components:**
  - Skills: `define`, `plan`, `build`, `test-first`, `debug`, `verify`, `review`, `status`,
    `doctor`, `help`.
  - Agents: `reviewer`, `verifier`, `implementer` (inline-callable; full delegation flow in P3).
  - Hooks: HK-1 session-digest, HK-2 change-tracker, HK-3/4 evidence-recorder, HK-5 stop-gate
    (`off`/`advise`).
  - CLI: `workspace`, `review-package`, `decisions`, `ledger show|waive`, `status`, `doctor`.
  - References: `tracks`, `evidence`, `severity`, `definition-of-done`, `review-checklist`,
    `handoff-formats`, `untrusted-content`. Templates: `plan`, `review-report`, `task-brief`.
  - `userConfig`: `enforcement`, `debugLog`, `ledgerRetentionDays`.
- **Dependencies:** P0.
- **Deliverables:** `codeneym` v0.1.0 tagged `codeneym--v0.1.0`; user docs (getting started,
  tracks, commands); eval suite for the 7 methodology skills (fires, stays-quiet, behavioural).
- **Testing:** L0–L5. E2E-01, 04, 07, 08, 09, 10.
- **Acceptance criteria:**
  - All release gates in TESTING_AND_EVALUATION_STRATEGY §4 that apply to MVP pass.
  - In advise mode, an unverified edit produces exactly one user-visible note at Stop; a verified
    edit produces none.
  - Review recall ≥ 80% on planted defects; ≤ 1 invented finding on clean twins.
  - Total listed description length ≤ 2,400 chars; digest ≤ 600 tokens.
  - With hooks disabled, all MVP skills still complete their procedures (E2E-10).
- **Risks:** skill auto-firing variance (R-04); false "unverified" notes from classifier misses
  (R-06).

## 5. Phase 2: Core ecosystem

- **Objective:** complete lifecycle coverage, team configuration, enforcement and safety.
- **Components:**
  - Skills: `orient`, `research`, `respond`, `audit`, `document`, `release`, `setup`.
  - Agents: `security-auditor`, `plan-critic`, `researcher`.
  - Stop gate `enforce` mode with block cap and waivers; project config (`.codeneym/config.json`,
    schema, tighten-only merge); CLI `brief`, `config validate`.
  - `codeneym-guard` plugin v0.1.0: GD-1, GD-2, rule corpora, `userConfig`.
  - Templates: `spec`, `adr`, `release-notes`, `research-note`; references: `security-checklist`.
- **Dependencies:** P1.
- **Deliverables:** `codeneym` v0.2.0, `codeneym-guard` v0.1.0; config docs; guard docs.
- **Testing:** E2E-02, 03, 05, 06; guard corpora; security tests; upgrade test v0.1 → v0.2.
- **Acceptance criteria:**
  - Enforce mode: 0 unverified completions across scenarios; ≤ 2 blocks per generation; waiver
    visible.
  - Guard: 100% positive corpus, ≤ 1% false positives; deny/ask reasons shown; never `allow`.
  - A malicious project config can't lower user enforcement or guard settings (tests).
  - `release` refuses unverified or failing states without an explicit override and never
    force-pushes.
- **Risks:** guard false positives annoy users (R-12); enforce loops (R-07).

## 6. Phase 3: Advanced capabilities

- **Objective:** scale to large changes and deepen review.
- **Components:** delegated per-task build (`build --delegate`: brief → implementer → per-task
  review → capped fix loop with escalation); `review-lenses` workflow with sequential fallback;
  pressure cases for discipline skills; eval result history and Δ reporting; plan-hash change
  detection.
- **Dependencies:** P2 (agents, CLI `brief`).
- **Deliverables:** `codeneym` v0.3.0; eval dashboards in release notes.
- **Testing:** full-track E2E on `js-shop` and `py-ledger` with ≥ 4 tasks; workflow on/off parity.
- **Acceptance criteria:**
  - A 4-task plan completes with per-task ledger evidence and review verdicts; the main-thread
    context at the end is smaller than in the inline variant (measured).
  - Workflow and sequential lenses produce recall within ±10%.
  - Pressure cases keep the red step / reproduction step ≥ 80% of runs.
- **Risks:** token cost of delegation (R-13); workflow availability (R-14).

## 7. Phase 4: Optional integrations

- **Objective:** smoother work with the tools users already have, without new dependencies.
- **Components:** detection helpers (`gh` present? GitHub MCP tools present?) in `review pr`,
  `respond pr`, `release pr`; UI verification guidance using the host's browser capability;
  documentation recipes for trackers via user connectors.
- **Dependencies:** P2.
- **Acceptance criteria:** each integration path works when available and degrades with a clear
  message when not; no credentials handled by codeneym.
- **Risks:** external tool output as an injection vector (T-04).

## 8. Phase 5: Future enhancements (candidates, not commitments)

| Candidate | Precondition |
|---|---|
| `codeneym-ui` mod plugin (live evidence pane) | Mod API stable and documented beyond `claude-code.d.ts`; guard/policy story acceptable |
| Portable export for other hosts (Agent Skills subset) | Demand; a stripping script; per-host tests |
| Official directory submission | v1.0 quality gates met; security review |
| CI evidence import (link ledger to CI runs) | `gh run` integration designed |
| Optional output style ("evidence-first replies") | Measured benefit; never forced |
| Compiled guard binary (no Node) | Data showing Node absence is common (R-01) |

## 9. Milestones

| Milestone | Contents | Exit criteria |
|---|---|---|
| M0 | P0 complete | CI green on 3 OS; smoke install |
| M1 | P1 complete → v0.1.0 | MVP gates |
| M2 | P2 complete → v0.2.0 + guard v0.1.0 | Ecosystem gates |
| M3 | P3 complete → v0.3.0 | Advanced gates |
| M4 | Hardening → v1.0.0 | All gates; docs complete; security review; upgrade path tested |

## 10. Prioritisation rationale

1. **Infrastructure first (P0):** without build and checks, budgets and contracts drift
   immediately.
2. **Evidence + review in the MVP:** the clearest differentiator vs the reference projects
   (comparison §5) and the most testable value.
3. **Guard in P2, not P1:** valuable, but separable and with the highest false-positive risk;
   ship it once corpora exist.
4. **Delegation and workflows last:** highest cost and complexity; only valuable for large
   changes.
