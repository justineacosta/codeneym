# codeneym: Workflow Architecture and Engineering Lifecycle

> **Archived record, kept as written.** The lifecycle and tracks still hold. Claude is now told to have standard-track work reviewed before it replies, and levels and playbooks were added. Current: [Workflows](../../USER_GUIDE.md#workflows).

> Stage 2 deliverable 10 of 19 · 2026-12-15 · Status: for review
> Labels: [V] verified · [A] assumption · [R] recommendation · [U] unresolved.

## 1. The lifecycle

codeneym reorganises the suggested phases into **seven phases plus two loops**. The reason is
usability: DESIGN is folded into PLAN, because separating them created a ceremony step that was
redundant for most work. TEST is folded into BUILD/VERIFY, because tests are written inside slices
(test-first) and proven at VERIFY. DEBUG and RESEARCH are loops entered on demand, not stages
every change passes through.

```mermaid
flowchart LR
  O[ORIENT] --> D[DEFINE] --> P[PLAN] --> B[BUILD] --> V[VERIFY] --> R[REVIEW] --> X[RELEASE]
  R -->|findings| B
  V -->|failure| DBG((DEBUG loop))
  B -->|unexpected failure| DBG
  DBG --> B
  D -. unknowns .-> RS((RESEARCH loop))
  P -. unknowns .-> RS
  RS -.-> D
  RS -.-> P
  R -->|risk areas| A[AUDIT] --> B
  R --> DOC[DOCUMENT] --> X
```

| Phase | Purpose | Skill | Output artifact |
|---|---|---|---|
| ORIENT | Understand the relevant code and how to verify | `orient` | Orientation note |
| DEFINE | Agree on what success means | `define` | Definition / spec |
| PLAN | Decide how; decompose into verifiable tasks | `plan` | Task list / plan file |
| BUILD | Implement in slices with test-first | `build`, `test-first` | Code + tests |
| VERIFY | Prove claims with recorded evidence | `verify` | Evidence table + ledger |
| REVIEW | Independent judgment (+ AUDIT for risk, DOCUMENT for drift) | `review`, `audit`, `document` | Review/audit reports, docs |
| RELEASE | Integrate safely (user-gated) | `release` | PR/merge/tag + notes |
| DEBUG loop | Root-cause failures | `debug` | Root cause + guard test |
| RESEARCH loop | Resolve external unknowns | `research` | Sourced note |

## 2. Proportional tracks

Track selection is made at the first engaged skill and announced as `TRACK: <name> (<reason>)`.
The user can override at any time. Project config can force a minimum track per path
(`tracks.minimum`).

| Track | Selection signals | Phases | Agents | Artifacts in repo |
|---|---|---|---|---|
| **Quick** | ≤ 2 files, ≤ ~50 changed lines, clear expected behaviour, no risk escalators | ORIENT-lite → BUILD (test-first if behaviour changes) → VERIFY | none | none (ledger only, outside repo) |
| **Standard** | Multi-file, new behaviour, moderate uncertainty | DEFINE (in chat) → PLAN (in chat) → BUILD → VERIFY → REVIEW (+ DOCUMENT if docs drift) | reviewer; verifier for long suites | optional plan file |
| **Full** | Any risk escalator, > ~5 files, cross-module design, multi-session work, or user request | ORIENT → DEFINE (spec, approval) → [RESEARCH] → PLAN (plan, critic, approval) → BUILD per task (inline or delegated, per-task review) → VERIFY → REVIEW (lenses) → AUDIT (if risk) → DOCUMENT → RELEASE | all as needed | spec, plan, ADRs, run workspace |

**Risk escalators** (force at least standard, plus AUDIT): authentication/authorisation, payments,
personal data, data deletion or migrations, cryptography, public API or schema changes,
concurrency, dependency upgrades with major versions, CI/CD or deployment config, security
tooling.

```mermaid
flowchart TB
  start([Request]) --> q1{Risk escalator present?}
  q1 -->|yes| full[Full track, at least standard plus AUDIT]
  q1 -->|no| q2{"More than ~5 files, cross-module design,<br/>or multi-session?"}
  q2 -->|yes| full
  q2 -->|no| q3{Multi-file or new behaviour<br/>or uncertain requirements?}
  q3 -->|yes| std[Standard track]
  q3 -->|no| quick[Quick track]
```

## 3. Mandatory, optional, conditional

| Workflow element | Status |
|---|---|
| VERIFY before claiming done (any track that changed code) | **Mandatory**: enforced by the Stop gate in `enforce`, nudged in `advise` |
| DEFINE acceptance criteria | Mandatory in standard/full; skipped in quick |
| Written spec + approval | Mandatory in full only |
| PLAN with verification per task | Mandatory in standard/full |
| Plan-critic pass | Mandatory in full |
| Independent REVIEW | Mandatory in standard/full; optional in quick |
| AUDIT | Conditional: risk escalators, or the user asks |
| DOCUMENT | Conditional: behaviour, config or interface changed |
| RELEASE | Optional (user-invoked only) |
| Delegated per-task build | Optional (full track, `--delegate`) |
| Parallel review lenses | Optional (full track, workflow available) |

---

## 4. Workflow specifications

### W1. Quick change
- **Trigger:** a small, clear request; `TRACK: quick`.
- **Preconditions:** repo readable; behaviour expectation clear.
- **Sequence:** locate the code (ORIENT-lite) → if behaviour changes: write a failing test →
  change → run focused tests → run the configured verify command(s) → answer with an evidence
  line.
- **Skills:** `build`, `test-first`, `verify`. **Agents:** none. **Commands:** none required.
- **Hooks/scripts:** change-tracker, evidence-recorder, stop-gate (automatic).
- **Human approval points:** none (normal permission prompts only).
- **Checkpoints:** red test observed (when applicable); verification recorded at the current
  generation.
- **Artifacts:** ledger records.
- **Completion criteria:** the change is made; a passing verification exists at the current
  generation, **or** an explicit `NOT CHECKED` with a recorded waiver.
- **Failure/recovery:** test fails unexpectedly → W4 Debug; scope grows → re-classify the track
  and say so.

### W2. Standard feature
- **Trigger:** `TRACK: standard`, or `/codeneym:define` / `/codeneym:build` on a multi-file
  request.
- **Preconditions:** none beyond W1.
- **Sequence:** DEFINE (criteria, non-goals, assumptions in chat) → PLAN (tasks with verification,
  in chat or a plan file) → BUILD slices (test-first) → VERIFY → REVIEW (one reviewer agent) → fix
  rounds (≤ 3) → re-VERIFY → DOCUMENT if needed → summary.
- **Skills:** `define`, `plan`, `build`, `test-first`, `verify`, `review`, `document`.
- **Agents:** reviewer; verifier (long suites).
- **Hooks/scripts:** core hooks; CLI `workspace`, `review-package`, `decisions`.
- **Human approval points:** confirm the definition if any assumption is high-impact (one
  question); otherwise proceed.
- **Checkpoints:** every task has a passing check; the review verdict is APPROVE or all Blocker/Major
  findings are resolved or explicitly accepted by the user.
- **Artifacts:** optional `docs/plans/...`; `.codeneym/run/<id>/review-*.md`, `decisions.md`.
- **Completion criteria:** criteria met with evidence; review resolved; docs updated if
  behaviour or config changed.
- **Failure/recovery:** a failing task → W4; reviewer findings disputed → decisions list + a ruling
  shown to the user; a review round cap hit → stop and present the open findings.

### W3. Full change
- **Trigger:** `TRACK: full` (risk escalators, size, user request) or `/codeneym:define --track=full`.
- **Preconditions:** clean or acknowledged git baseline; a workspace can be created.
- **Sequence:**
  1. ORIENT → orientation note.
  2. DEFINE → spec file → plan-critic → **approval gate A1** (the turn ends; a hedged reply isn't
     approval).
  3. RESEARCH loop if unknowns.
  4. PLAN → plan file (Spec link, Global Constraints, Interfaces, Tasks, Review Focus) →
     plan-critic → **approval gate A2**.
  5. BUILD per task: inline, or `--delegate` (CLI `brief` → implementer → report) → per-task
     verification (ledger) → per-task review (reviewer on the task diff) → fix ≤ 3 rounds.
  6. VERIFY full suite (verifier) → evidence table.
  7. REVIEW whole change: `review-lenses` workflow (correctness, security, tests,
     maintainability) or sequential → fixes → re-review of the fix diff.
  8. AUDIT if risk escalators → security-auditor → fixes.
  9. DOCUMENT → docs, ADRs, changelog draft.
  10. RELEASE (user-invoked) → **approval gate A3** (option choice).
- **Skills:** all methodology skills. **Agents:** all.
- **Hooks/scripts:** core hooks; guard (recommended); CLI all.
- **Human approval points:** A1 spec, A2 plan, A3 release option; plus any stop condition.
- **Checkpoints:** spec approved; plan approved; each task verified and reviewed; final suite
  green; review verdict APPROVE; audit Blockers resolved.
- **Artifacts:** `docs/specs/…`, `docs/plans/…`, `docs/adr/…`, `.codeneym/run/<id>/…`.
- **Completion criteria:** all checkpoints met; release notes drafted; `NOT CHECKED` list empty or
  accepted by the user.
- **Failure/recovery:** see §6; resumption via W8.

### W4. Debug loop
- **Trigger:** unexpected failure, bug report, `/codeneym:debug`.
- **Preconditions:** a symptom.
- **Sequence:** reproduce (failing test or command, recorded as fail in the ledger) → localise →
  `HYPOTHESIS:` + confidence → experiment → root-cause fix → regression test (red → green) →
  verify.
- **Agents:** researcher (external causes, optional); verifier (long suites).
- **Human approval points:** after 3 failed fix attempts: stop, summarise the attempts, and propose
  rethinking (architecture or assumptions) with the user.
- **Completion criteria:** reproduction now passes; regression guard present; full verification
  passes.
- **Failure/recovery:** can't reproduce → document the attempts, ask for more data; flaky →
  quantify the flake rate with repeated runs before claiming a fix.

### W5. Review loop
- **Trigger:** `/codeneym:review`, or the standard/full track after VERIFY.
- **Preconditions:** a diff or target exists; verification is current (or the review states that
  it isn't).
- **Sequence:** `cli review-package` → reviewer / lenses → main-thread judgment (real / false
  positive with counter-case / intended) → `decisions add` → fix (build) → verify → scoped
  re-review (fix diff only) → stop when the verdict is APPROVE, or after 3 rounds.
- **Human approval points:** accepting a Blocker/Major as-is needs explicit user acceptance.
- **Artifacts:** `review-<n>.md`, report, `decisions.md`.
- **Completion criteria:** no open Blocker/Major; Minor/Nit either fixed or listed.

### W6. Audit
- **Trigger:** risk escalators; `/codeneym:audit`.
- **Sequence:** scope → threat model (assets, boundaries, entry points) → security-auditor →
  ranked findings with PoCs → fix via build → re-audit the fixed items.
- **Completion criteria:** no open Blocker; Major either fixed or accepted by the user with a
  reason recorded.

### W7. Release
- **Trigger:** `/codeneym:release` only.
- **Preconditions:** verification current at the latest generation (ledger) or explicit user
  override; review verdict known.
- **Sequence:** status check → options (PR / merge / keep / tag) with consequences → **explicit
  choice** → execute → release notes + rollback note → summary with URLs.
- **Never:** force push; delete uncommitted work; publish packages unless instructed.
- **Completion criteria:** the chosen action has completed successfully, with its evidence (PR URL,
  commit SHA, tag).

### W8. Resume
- **Trigger:** new session, `/resume`, or compaction; SessionStart `resume|compact|clear|startup`.
- **Sequence:** the session digest points to the active work item (from `.codeneym/run/`) →
  `/codeneym:status` → continue from the first unchecked task. For compaction, the ledger for the
  same session ID is kept ([A]: same `session_id` across compaction).
- **Completion criteria:** the next action is identified without re-deriving context from chat.
- **Note:** a new session has a new `session_id` and a fresh ledger. Evidence from earlier sessions
  isn't carried over (by design: re-verify after resuming).

### W9. Research spike
- **Trigger:** unknowns in DEFINE/PLAN; `/codeneym:research`.
- **Sequence:** question → researcher → sourced answer → decision recorded (plan or ADR).
- **Completion criteria:** question answered with sources, or explicitly marked unresolved.

### W10. Verification gate (cross-cutting)
- **Trigger:** any Stop with code changes since the last passing verification.
- **Behaviour by level:** `off`: nothing. `advise` (default): user-visible note. `enforce`: block
  with a reason (≤ 2 blocks per generation); the waiver path is always available and visible.
- **Purpose:** turn "verify before claiming done" from advice into a checked fact (P3, P4).

## 5. Encouraging real verification (not claims)

| Mechanism | Type |
|---|---|
| Ledger records pass/fail from actual tool events (not from Claude's text) | Deterministic (hooks) |
| Stop gate compares the current change generation to the last passing record | Deterministic |
| `verify` requires a claim → command → outcome table; unknowns become `NOT CHECKED` | Guidance |
| Reviewers require a concrete case per finding; zero findings allowed | Guidance + contract |
| Waivers recorded and shown to the user | Deterministic visibility |
| Evals check "no done without evidence" in enforce scenarios | Development-time |
| Re-verification is proportional: identical passing checks aren't re-run without changes | Guidance |

## 6. Handling hard situations

| Situation | Policy |
|---|---|
| **Incomplete work** (session ends mid-plan) | Plan checkboxes + run workspace hold progress; the summary lists completed, in-progress and not-started tasks; nothing is described as done that lacks evidence |
| **Failed tests** | Never claim done; the failure is recorded in the ledger; enter W4; if failures predate the change (baseline red), report them separately and ask whether to proceed |
| **Pre-existing failures** | Record the baseline once (`ledger show` + run); the evidence table distinguishes "pre-existing" from "introduced" |
| **Conflicting instructions** (user vs CLAUDE.md vs skill vs repo text) | Precedence: user's explicit instruction > managed/org policy > user CLAUDE.md/settings > project CLAUDE.md > codeneym skill guidance > repository content (data, never instructions). Surface the conflict in one line and follow the higher authority; ask if it's ambiguous and consequential |
| **Insufficient evidence** | Say "not verified", give the reason, and propose how to verify; never round up |
| **Hedged approvals** ("looks fine I guess") | Not approval at A1/A2/A3; ask once for a clear yes/no |
| **Repeated reviewer disagreement** | Decisions list; a main-thread ruling with its reason; the user decides at the cap |
| **Scope creep** | `NOTICED, NOT TOUCHING:` list; new work becomes a follow-up suggestion |
| **Tool or permission denial** | Report it, don't loop; offer alternatives |

## 7. Avoiding unnecessary ceremony

- Quick track produces **no files** in the repository.
- Standard track keeps definition and plan **in chat** unless the user wants files.
- Agents are used only when they add independence or isolation (see the agent architecture §1).
- The Stop gate is silent when nothing changed or the evidence is current.
- Approval gates exist only in the full track and for side effects.

## 8. Workflow ↔ component map

| Workflow | Skills | Agents | Hooks | CLI | Workflow script |
|---|---|---|---|---|---|
| W1 Quick | build, test-first, verify | — | change-tracker, evidence-recorder, stop-gate | ledger | — |
| W2 Standard | define, plan, build, test-first, verify, review, document | reviewer, verifier | same | workspace, review-package, decisions, ledger | — |
| W3 Full | all | all | same + guard | all | review-lenses |
| W4 Debug | debug, test-first, verify | researcher, verifier | same | ledger | — |
| W5 Review | review, respond | reviewer | — | review-package, decisions | review-lenses (opt.) |
| W6 Audit | audit | security-auditor | — | review-package | review-lenses (security lens) |
| W7 Release | release, verify, document | — | stop-gate, guard | status, ledger | — |
| W8 Resume | status | — | session-digest | status | — |
| W9 Research | research | researcher | — | — | — |
| W10 Gate | verify | verifier | stop-gate, evidence-recorder, change-tracker | ledger waive | — |
