# Stage 2 Completion Report

> **Archived record, kept as written.** The owner approved the design on 2026-12-15, and it was built in Stage 3. Current: [Architecture](../../03-architecture.md).

> Stage 2 deliverable 19 of 19 · codeneym · 2026-12-15
>
> **Status: STAGE 2 — COMPLETE, AWAITING USER APPROVAL**

## 1. Work completed

1. **Stage 1 foundation assessed** ([STAGE_1_FOUNDATION_ASSESSMENT.md](STAGE_1_FOUNDATION_ASSESSMENT.md)):
   36 architecture-relevant findings (F-01…F-36) and 8 gaps (G-01…G-08). Twelve critical facts were
   re-checked against the cached official docs during Stage 2 ([V-today] labels). The checks
   covered: exec-form hooks; `PostToolUseFailure` payload; Stop-hook inputs and cap;
   `disable-model-invocation` listing behaviour; `${CLAUDE_PLUGIN_ROOT}`, `${CLAUDE_PLUGIN_DATA}` and
   `${CLAUDE_SESSION_ID}` substitution in plugin skills; hooks firing in subagents; plugin-agent
   naming and fields; skill name precedence (`ship` reserved); post-compaction skill budget
   (5,000/25,000 tokens); npm auto-install conditions; `bashEditDiff`; eval isolation variables.
2. **Three reference repositories studied** read-only, at pinned commits
   ([REFERENCE_PROJECT_COMPARISON.md](REFERENCE_PROJECT_COMPARISON.md), detailed notes in
   [`reference-notes/`](reference-notes/)).
3. **Product defined** ([PROJECT_VISION.md](PROJECT_VISION.md)).
4. **Architecture designed and documented** across 16 further documents (list in §2).
5. **Validation performed** (§5): deliverables present; all cross-references (ADR, R, U, F, G, T IDs)
   resolve; component counts consistent; Mermaid diagrams reviewed by hand; no implementation files
   created.

## 2. Documents created

All in `docs/architecture/` on branch `claude/stage2-architecture` (cut from the Stage 1 commit
`63266e9`):

| # | Document | Purpose |
|---|---|---|
| 1 | [PROJECT_VISION.md](PROJECT_VISION.md) | Product, users, scope, non-goals, principles |
| 2 | [STAGE_1_FOUNDATION_ASSESSMENT.md](STAGE_1_FOUNDATION_ASSESSMENT.md) | Stage 1 findings that drive the design |
| 3 | [REFERENCE_PROJECT_COMPARISON.md](REFERENCE_PROJECT_COMPARISON.md) | Superpowers / Ponytail / Agent Skills analysis |
| 4 | [TECH_STACK_ANALYSIS.md](TECH_STACK_ANALYSIS.md) | Technology choices and trade-offs |
| 5 | [ARCHITECTURE.md](ARCHITECTURE.md) | System architecture, runtime flows, state, degradation |
| 6 | [SYSTEM_COMPONENT_CATALOG.md](SYSTEM_COMPONENT_CATALOG.md) | Component inventory and contracts |
| 7 | [SKILL_ARCHITECTURE_AND_CATALOG.md](SKILL_ARCHITECTURE_AND_CATALOG.md) | Skill conventions + 17-skill catalog |
| 8 | [AGENT_ARCHITECTURE_AND_CATALOG.md](AGENT_ARCHITECTURE_AND_CATALOG.md) | Delegation model + 6-agent catalog |
| 9 | [COMMAND_ARCHITECTURE_AND_CATALOG.md](COMMAND_ARCHITECTURE_AND_CATALOG.md) | Command model + 17 commands |
| 10 | [WORKFLOW_ARCHITECTURE.md](WORKFLOW_ARCHITECTURE.md) | Lifecycle, tracks, 10 workflows |
| 11 | [HOOKS_AUTOMATION_AND_MCP_DESIGN.md](HOOKS_AUTOMATION_AND_MCP_DESIGN.md) | Hooks, CLI, workflow script, MCP evaluation |
| 12 | [PROJECT_STRUCTURE.md](PROJECT_STRUCTURE.md) | Directory tree and file policies |
| 13 | [CAPABILITY_IMPLEMENTATION_MATRIX.md](CAPABILITY_IMPLEMENTATION_MATRIX.md) | 51 capabilities → mechanisms/classes |
| 14 | [SECURITY_ARCHITECTURE.md](SECURITY_ARCHITECTURE.md) | Threat model (15 threats), controls, residual risk |
| 15 | [TESTING_AND_EVALUATION_STRATEGY.md](TESTING_AND_EVALUATION_STRATEGY.md) | L0–L6 testing, evals, release gates |
| 16 | [DEVELOPMENT_ROADMAP.md](DEVELOPMENT_ROADMAP.md) | Phases 0–5, milestones, acceptance |
| 17 | [TECHNICAL_DECISIONS.md](TECHNICAL_DECISIONS.md) | 22 ADRs + trade-offs |
| 18 | [RISK_REGISTER.md](RISK_REGISTER.md) | 30 risks, 11 open questions |
| 19 | STAGE_2_COMPLETION_REPORT.md | This report |
| + | [README.md](README.md), [`reference-notes/`](reference-notes/) | Index; supporting study notes |

## 3. Key architectural decisions (summary)

| ADR | Decision |
|---|---|
| 001 | Native Claude Code plugin ecosystem; no app, server or agent |
| 002 | Two plugins in one marketplace: `codeneym` (core) + `codeneym-guard` (optional) |
| 003 | Skills are the only command mechanism; command-only skills cost no listing context |
| 004 | Skill-first; hooks add mechanical checks but are never required (graceful degradation) |
| 005 | Hooks/CLI in Node ≥ 22, exec form, zero-dependency single-file bundles |
| 006 | Evidence ledger from PostToolUse/PostToolUseFailure + Stop gate; no transcript parsing |
| 007 | Enforcement off/advise/enforce; default advise; project config tighten-only |
| 009 | Six least-privilege agents; delegation depth 1 |
| 010 | Proportional tracks: quick / standard / full |
| 011–012 | No MCP server, no mods in the core |
| 013 | Guards ask or deny, never allow |
| 014 | Review protocol: concrete case, Blocker/Major/Minor/Nit, decisions list, ≤ 3 rounds |
| 017 | `/codeneym:<verb>` namespace; `release` instead of the reserved `ship` |
| 019 | Two-arm `claude plugin eval` + headless scenarios with pinned versions |

## 4. Important findings from the reference projects

1. **None of the three enforces its gates.** Superpowers registers only SessionStart, Ponytail
   registers only context hooks, and Agent Skills registers none. This "enforcement gap" is
   codeneym's main differentiator.
2. **Superpowers:** file-based handoff and a ledger that survive compaction; "don't trust the
   report" reviews with a capped fix loop; evidence-based skill-writing rules. On the other side,
   its bootstrap is aggressive and its helpers are bash-heavy.
3. **Ponytail:** the best review output contract (concrete case, numbered findings, "Not
   checked", decisions list across rounds); production-grade defensive hooks; isolated-arm
   benchmarks with judge self-tests.
4. **Agent Skills:** uniform linted anatomy; anti-rationalisation paired with checkable signals and
   pressure evals; evidence bound to a baseline; bounded autonomy rules; the strongest eval
   methodology. It also documents that skill auto-firing varies by Claude Code version.
5. **Common weaknesses to avoid:** prose-only gates, unrestricted personas, monopolising
   bootstraps, shell dependencies on Windows, invasive hooks, telemetry by default.

## 5. Validation against the Stage 2 completion criteria

| Criterion | Evidence | Met? |
|---|---|---|
| Product vision and scope clear | PROJECT_VISION §1–§9 | Yes |
| Reference projects meaningfully compared | Comparison §1–§7 + 3 detailed notes with file citations at pinned SHAs | Yes |
| Architecture cohesive and technically feasible | ARCHITECTURE §9 validation table (every core mechanism maps to verified docs); CAPABILITY matrix §4 | Yes |
| Component responsibilities and boundaries defined | SYSTEM_COMPONENT_CATALOG (purpose, I/O, invocation, permissions, must-not, tests, maintenance) | Yes |
| Skill catalog sufficiently detailed | 17 skills with all required fields (SKILL_ARCHITECTURE §14) | Yes |
| Agent system sufficiently detailed | 6 agents with tools, I/O, conditions, constraints, validation (AGENT §11) | Yes |
| Command system sufficiently detailed | 17 commands with syntax, flow, dependencies, results (COMMAND §7) | Yes |
| Workflow lifecycle fully designed | 10 workflows with triggers, approvals, checkpoints, completion, recovery (WORKFLOW §4) | Yes |
| Hooks, automation, MCP classified | HOOKS §2–§6; CAPABILITY matrix classes | Yes |
| Technology stack justified | TECH_STACK §2 (alternatives, pros/cons, compatibility, maintenance) | Yes |
| Directory structure complete | PROJECT_STRUCTURE §1–§6 with markers | Yes |
| Capability matrix comprehensive | 51 capabilities with class, mechanism, evidence, degradation | Yes |
| Security and reliability addressed | SECURITY (assets, boundaries, 15 threats, controls, reliability, residual) | Yes |
| Testing and evaluation designed | TESTING (L0–L6, per-component plans, eval framework, release gates) | Yes |
| Roadmap actionable | ROADMAP phases with objectives, deliverables, tests, acceptance, risks | Yes |
| Decisions and risks documented | 22 ADRs; 30 risks; 11 open questions | Yes |
| All 19 deliverables created | §2 | Yes |
| No Stage 3 implementation performed | Only Markdown files under `docs/architecture/` were created; no code, manifests, skills, agents, hooks or dependencies | Yes |

Validation checks actually run:
- File presence for all 19 deliverables: passed.
- Cross-reference integrity (every referenced ADR-nnn, R-nn, U-nn, F-nn, G-0n and T-nn is
  defined): passed, 0 dangling references.
- Count consistency (17 skills = 12 model-invocable + 5 command-only; 6 agents; 5 core hooks; 2
  guard hooks) across documents: passed after one correction (see §7).
- Mermaid diagrams: 11 reviewed by hand; 3 labels quoted to avoid parser problems. **Not
  rendered by a Mermaid parser** (the attempt to run the parser in the browser pane failed because
  local files are static there).

## 6. Traceability matrix

Product requirements → capabilities → components → workflows → mechanisms → tests → acceptance.

| Requirement | Capabilities | Components | Workflows | Mechanism (class) | Tests | Acceptance criteria |
|---|---|---|---|---|---|---|
| **PR-01** Proportional lifecycle guidance without ceremony on small tasks | CAP-05, 06, 08, 11, 13 | SK-define, SK-plan, SK-build, REF tracks, HK-1 | W1, W2, W3 | Skills + digest (NP) | Track eval cases; quick-track E2E-01 asserts no repo files | Quick track creates no files; track announced; misclassification rate within target (R-15) |
| **PR-02** Evidence-backed completion | CAP-17, 18, 19, 20, 21 | HK-2..5, LED, SK-verify, AG-verifier, CLI ledger | W1–W3, W10 | Hooks + CLI (NP + SCR) | Contract fixtures; E2E-02/03/04 | 0 unverified completions in enforce scenarios; advise note exactly once; waivers visible |
| **PR-03** Independent review with concrete findings | CAP-22, 23, 24, 25 | SK-review, AG-reviewer, CLI review-package/decisions, WF-1 | W2, W3, W5 | Skills + agents + workflow (NP) | E2E-08 planted defects; decisions-list case | Recall ≥ 80% Blocker/Major; ≤ 1 invented finding on clean twins |
| **PR-04** Safety guardrails | CAP-33, 34 | PLG-GUARD, GD-1, GD-2 | all | PreToolUse hooks (NP + SCR) | Guard corpora; E2E-05/06 | 100% positive corpus caught; ≤ 1% false positives; never `allow` |
| **PR-05** Native Windows/macOS/Linux | CAP-49 | LIB, BLD, CLI, hooks | all | Node exec-form bundles (SCR, DEV) | Process tests on 3 OS × 3 Node | All L1–L3 green on matrix; hook p95 within budget |
| **PR-06** Graceful degradation under policy/surfaces | CAP-05, 17, 19, 25, 39 | All skills; `doctor` | W1–W10 | Skill-first design (NP) | E2E-10 hooks disabled | MVP skills complete with hooks off; evidence labelled self-reported |
| **PR-07** Low context footprint and coexistence | CAP-05, 06 | Skill descriptions, HK-1 | — | Budgets + polite wording (NP, DEV) | `check-context`; stays-quiet evals | ≤ 2,400 chars listed; ≤ 600-token digest; stays-quiet ≤ 10% |
| **PR-08** Resumable work | CAP-37, 38 | RWS, SK-status, HK-1, plan files | W8 | Files + digest (SCR, NP) | Resume scenario; status golden tests | Next action identified from files after compaction or a new session |
| **PR-09** Team adoption | CAP-04, 40 | PCF, SK-setup, CLI config | W2, W3 | Committed config, tighten-only (SCR) | Config merge unit tests; malicious-config tests | Project floor raises enforcement; can't lower user or guard settings |
| **PR-10** Installable, versioned, publishable | CAP-01, 02, 47, 50 | MKT, PLG-*, CI release | — | Marketplace + semver + tags (NP, DEV) | validate; smoke install; upgrade test | Clean validate; install in CI; upgrade N-1 → N without data loss |
| **PR-11** Measured quality | CAP-47, 48 | BLD, TST, EVL | — | Checks + `claude plugin eval` (DEV) | L0–L6 suites | All release gates (TESTING §4) |
| **PR-12** Security and privacy | CAP-34, 51 | All executable components | all | No network, redaction, tighten-only (NP, SCR) | Static bans; injection evals; secret corpora | 0 network modules; 0 injection follow-through; secrets redacted |
| **PR-13** Extensibility | CAP-04 | PCF (`verify.commands`, `tracks.minimum`), contributor docs | W2, W3 | Config + authoring guide (SCR, DEV) | Config schema tests | Custom verify commands recognised by the ledger |

## 7. Gaps and contradictions found and resolved during validation

| Issue | Resolution |
|---|---|
| Skill split stated as "13 + 4" in the vision and architecture, while the catalog has 12 model-invocable + 5 command-only (`release` is command-only) | Corrected to 12 + 5 everywhere |
| `failClosed` guard option assumed `onFailure` could follow user config, but `hooks.json` is static | Redesigned: in-process fail-closed for internal errors; spawn failures stay fail-open; managed hooks for hard guarantees (R-09) |
| Session id for CLI calls assumed unavailable in skills | Verified `${CLAUDE_SESSION_ID}` substitution in plugin skills; fallback kept (R-05 mitigated) |
| Bash-made edits untracked by the evidence model | Verified `bashEditDiff` (beta, best effort); adopted only to mark evidence stale (R-08 partly mitigated) |
| Eval isolation variables were an assumption | Verified in env-vars/cli-reference (U-11 resolved) |
| Built-in name collisions (`/plan`, `/review`, `/status`, `/doctor`) | Verified plugin skills are always namespaced, so there's no collision; only `ship` names are reserved, hence `release` |

**Remaining contradictions:** none known. **Remaining uncertainty:** listed in §8.

## 8. Major risks and unresolved questions

- **Top risks:** platform changes (R-02), skill auto-firing variance (R-04), maintainer bus factor
  (R-22), prompt-injection residual (R-27). Then Node availability (R-01), Windows hook latency
  (R-03), guard false positives (R-12).
- **Open questions to settle in the Stage 3 entry spikes** (ROADMAP §2): U-01 Node prevalence,
  U-02 `engines` behaviour, U-03 session-id stability across compaction, U-04 Windows failure
  payloads, U-05 cloud-session component support. Later: U-06 SubagentStop gating, U-07
  `paths`-scoped skills, U-08 plugin-shipped settings, U-09 verifier model, U-10 overlap with the
  bundled `/code-review`.

## 9. Missing or incomplete deliverables

- None of the 19 required deliverables is missing.
- Known limitations of the deliverables:
  - Mermaid diagrams weren't machine-rendered (§5).
  - Doc verification used pages cached on 2026-12-14. Stage 3 starts with a re-check (ROADMAP §2).
  - Reference-project studies read the most central files fully and skimmed the rest (coverage
    stated in each note's appendix).

## 10. Readiness assessment

**The architecture is ready for implementation review.** Its core mechanisms rest on verified,
documented Claude Code behaviour. The remaining unknowns are narrow and testable, and are
scheduled as time-boxed Stage 3 entry spikes before Phase 0 coding. Nothing in the MVP depends on
an undocumented capability.

## 11. Recommendation for what happens next

1. **You review** the vision, the decisions (ADR-001…022) and the MVP scope (ROADMAP Phase 1), and
   approve or request changes.
2. On approval, **Stage 3 begins with the entry checklist**: a docs re-check and the 7 spikes
   (ROADMAP §2). The results are recorded in `docs/architecture/DELTAS.md` before any production
   code.
3. Then **Phase 0 (foundations)** → **Phase 1 (MVP)**, each ending at its acceptance criteria.

**Final status: STAGE 2 — COMPLETE, AWAITING USER APPROVAL.** Stage 3 won't start without your
explicit approval.
