# codeneym: Project Vision

> **Archived record, kept as written.** The purpose and principles still hold; the numbers of skills and agents have grown. Current: [README](../../../README.md) · [How it works](../../USER_GUIDE.md#how-it-works).

> Stage 2 deliverable 1 of 19 · 2026-12-15 · Status: for review
> Labels: [V] verified in official docs · [A] assumption · [R] recommendation · [U] unresolved.
> See [STAGE_1_FOUNDATION_ASSESSMENT.md](STAGE_1_FOUNDATION_ASSESSMENT.md) for finding IDs (F-nn).

## 1. Product definition

**codeneym is an installable, native Claude Code plugin ecosystem that brings evidence-driven
engineering discipline to everyday work in Claude Code.** It guides work through a proportional
lifecycle (orient → define → plan → build → verify → review → release). It records what was
actually verified, and it adds guardrails against destructive or careless actions. All of this
is done with components Claude Code officially supports: skills, subagents, hooks, workflows and
a plugin marketplace.

It is not an application, an agent, a model proxy or a replacement for Claude Code. Everything
runs inside Claude Code's own agent loop, permission system and UI (F-01, F-35).

### One-sentence pitch
"Claude Code, with the habits of a careful senior engineer: proportional process, proof before
'done', independent review, and a safety net, without ceremony on small tasks."

## 2. Vision and mission

- **Vision:** Make careful, verified engineering the default way Claude Code is used.
- **Mission:** Ship a small, coherent set of native Claude Code components that (1) shape how
  work is approached, (2) *check* the key engineering claims instead of only asking for them, and
  (3) stay safe, light and portable across operating systems, surfaces and managed organisations.

## 3. Primary purpose

Close the gap the reference projects leave open. Superpowers, Ponytail and Agent Skills write
their gates as prose the model is asked to follow; none registers a hook that checks a gate (see
[REFERENCE_PROJECT_COMPARISON.md](REFERENCE_PROJECT_COMPARISON.md) §5). codeneym keeps strong
methodology content and adds deterministic, documented enforcement where the platform allows it:
evidence capture and a Stop-time verification gate (F-21, F-22), and destructive-action guards
(F-18).

## 4. Target users

| Segment | Needs | How codeneym serves them |
|---|---|---|
| **Individual developers** (primary) | Fast help that doesn't skip testing; few interruptions; easy install | User-scope install from the marketplace; quick track for small tasks; advisory evidence nudges by default |
| **Teams sharing a repository** | Shared conventions, consistent review, committed project settings | Project-scope enablement (F-07); committed `.codeneym/config.json` (verification commands, enforcement floor); shared specs, plans and ADRs in `docs/` |
| **Enterprise / managed organisations** | Works under policy; no surprise code; auditable | Skills work with hooks, MCP and mods blocked (F-25); no MCP or mods in core; guard plugin can be force-enabled by admins; no network, no credentials |
| **Public marketplace users** | Trustworthy, documented, versioned | Semver, `engines` floor, changelog, security policy, directory-ready packaging (F-04, F-05) |

Supported OS (user decision): **Windows (native), macOS, Linux**. WSL works through the CLI, but
Desktop WSL sessions don't load plugins (F-31).

## 5. Main use cases

1. **Small fix** ("fix the off-by-one in pagination"): quick track. Orient on the touched code,
   reproduce with a test, fix, run the tests. The evidence is recorded automatically and no extra
   documents are created.
2. **Feature** ("add CSV export"): standard track. A short definition with acceptance criteria, a
   light plan, incremental build with tests, verification, then an independent review.
3. **Larger change** ("introduce multi-tenant billing"): full track. Written spec, critic pass,
   task plan with interfaces, per-task build (inline or delegated to an implementer agent),
   per-task and final review, security audit, documentation, release preparation.
4. **Bug hunt** ("intermittent 500s in checkout"): debug loop. Reproduce, localise, form a
   hypothesis, fix, add a regression guard, verify. Stop after 3 failed fixes and reconsider.
5. **Pre-merge review / audit** of a diff, branch, PR or path, with concrete-case findings.
6. **Release preparation**: checks, changelog, version, PR. User-invoked only, because it has side
   effects.
7. **Resume** after compaction or in a new session. State and artifacts in files say where the
   work stands.

## 6. Core capabilities

| # | Capability | Primary mechanism |
|---|---|---|
| C1 | Proportional lifecycle guidance with three tracks | Skills + session digest hook |
| C2 | Specification with acceptance criteria | `define` skill + templates |
| C3 | Plan and task decomposition with interfaces and verification steps | `plan` skill + plan-critic agent |
| C4 | Disciplined implementation (test-first, small slices, scope control) | `build`, `test-first` skills; implementer agent |
| C5 | Systematic debugging | `debug` skill |
| C6 | Evidence capture of verification runs | PostToolUse / PostToolUseFailure hooks + ledger |
| C7 | Verification gate before "done" | Stop hook (advise/enforce) + `verify` skill |
| C8 | Independent review with concrete findings | `review` skill + reviewer agent (+ optional parallel workflow) |
| C9 | Security and quality audit | `audit` skill + security-auditor agent |
| C10 | Documentation and ADRs | `document` skill + templates |
| C11 | Release preparation | `release` skill (user-invoked) |
| C12 | Safety guardrails (destructive commands, secrets, protected files) | `codeneym-guard` PreToolUse hooks |
| C13 | Work-state visibility and resumption | `.codeneym/` workspace + `status` command + CLI |
| C14 | Health diagnostics | `doctor` command + SessionStart self-check |
| C15 | Team configuration | `setup` command + committed project config |
| C16 | Measured quality of the plugin itself | Structural checks + `claude plugin eval` (dev tooling) |

## 7. Expected user experience

- **Install:** `/plugin marketplace add <owner>/codeneym`, then `/plugin install codeneym@codeneym`
  (and optionally `codeneym-guard@codeneym`). Nothing else is required.
- **First session:** a short digest (well under 1% of context) names the three tracks and the
  main commands. It contains no capital-letter mandates and no "1% rule".
- **Day to day:** the user just talks. Model-invocable skills engage when relevant; explicit
  `/codeneym:<verb>` commands are there when the user wants control. Small tasks stay small.
- **When Claude says "done":** if code changed since the last passing verification, codeneym
  either warns the user (advise, the default) or asks Claude to verify first (enforce). Each
  outcome is visible and explained.
- **When something risky is attempted** (force push, `rm -rf` outside the project, a secret in a
  file): the guard asks the user or denies, with a plain-language reason.
- **When something is off** (Node missing, hooks blocked by policy): `/codeneym:doctor` explains
  it, and skills keep working.

## 8. Scope

### In scope (Stage 3 and beyond)
- Two plugins in one marketplace repository: `codeneym` (core) and `codeneym-guard` (optional
  safety).
- 17 skills (12 model-invocable methodology skills plus 5 command-only skills: `release`,
  `status`, `doctor`, `help`, `setup`), 6 subagents,
  core hooks, guard hooks, one optional workflow, one bundled Node CLI helper, shared references
  and templates.
- Development tooling: build, structural validation, unit, integration and contract tests,
  behavioural evals, CI on Windows, macOS and Linux, a release process.

### Boundaries
- codeneym **uses** host capabilities (permission system, auto mode, built-in tools, plan mode,
  built-in Explore agent, worktrees, bundled `/code-review`, `/security-review`) and does not
  re-implement them. See the classification in
  [CAPABILITY_IMPLEMENTATION_MATRIX.md](CAPABILITY_IMPLEMENTATION_MATRIX.md).
- Integrations with external services (GitHub, issue trackers, browsers) go through what the
  user already has (the `gh` CLI, the user's own MCP servers or connectors). codeneym ships no
  credentials and no servers.

## 9. Non-goals

1. A standalone app, web UI, backend, or competing coding agent.
2. Re-implementing Claude Code features (permissions engine, auto-mode classifier, compaction,
   session storage, built-in review commands).
3. Multi-host packaging (Codex, Cursor, Gemini...) in the first releases. The skill core stays
   portable (F-11), but adapters are a future option.
4. Shipping MCP servers, mods or output styles in the core (F-25, F-28, F-29).
5. Auto-approving anything. codeneym never weakens a permission decision (F-18, F-23).
6. Telemetry sent anywhere. Logs are local and opt-in (F-36).
7. Covering every specialism (accessibility, performance, observability...) with its own skill.
   These are review lenses and reference checklists, not separate skills.
8. Forcing process on trivial work.

## 10. Design principles

| # | Principle | What it means in practice |
|---|---|---|
| P1 | **Native first** | Use only documented Claude Code mechanisms. Classify everything else honestly (host, MCP, external, unsupported). |
| P2 | **Proportional ceremony** | Pick the track by size and risk. A one-line fix never produces a spec. |
| P3 | **Evidence over assertion** | A claim of done, fixed or passing is tied to a recorded command and outcome on the current change. "Not verified" is an acceptable, honest answer. |
| P4 | **Enforce where deterministic, guide where judgment is needed** | Hooks check mechanical facts (was a verification run recorded after the last edit?). Skills guide judgment (what to test). |
| P5 | **Degrade gracefully** | Every feature works, perhaps less strictly, when hooks, MCP, mods or workflows are unavailable (F-25, F-31). |
| P6 | **Least privilege** | Agents get the minimum tools. Guards deny or ask, never allow. No network by default. |
| P7 | **Quiet by default** | Small context injections, no forceful language, few interruptions, coexists with other plugins. |
| P8 | **Files carry the work** | Specs, plans, briefs and ledgers live in files, so work survives compaction and new sessions (F-26). |
| P9 | **One source of truth** | Shared vocabulary (severity, evidence, tracks) is defined once and referenced, not copied. |
| P10 | **Measured, not assumed** | Every skill has evals. Changes to wording that controls behaviour need eval evidence. |
| P11 | **Cross-platform by construction** | One Node code path. No bash requirement. Windows in CI. |
| P12 | **Respect the user's authority** | Side-effecting actions (push, PR, release, config edits) need explicit user intent. Hedged replies are not approval. |

## 11. Differentiators

1. **Enforced evidence.** A documented hook-based ledger and Stop gate, in place of
   honour-system verification.
2. **Proportional tracks.** The same methodology scales from a one-liner to a multi-week
   feature.
3. **Policy-proof design.** It works under `strictPluginOnlyCustomization`,
   `allowManagedHooksOnly` (skills still work) and locked MCP. Guard rails can be force-enabled
   by admins.
4. **Least-privilege specialist agents** with fixed output contracts, in place of
   general-purpose subagents told to behave.
5. **Polite coexistence**: tiny always-on footprint, namespaced commands, no monopolising
   bootstrap.
6. **Windows-native**: no bash or jq dependency, unlike all three references.
7. **Measured from day one**: structural checks, two-arm behavioural evals and pressure cases in
   the repository's own CI.

## 12. How codeneym improves the engineering lifecycle

| Lifecycle activity | Today, without codeneym | With codeneym | Mechanism |
|---|---|---|---|
| 1. Project understanding | Ad hoc reading | `orient` produces a scoped map before changes; built-in Explore for broad search | Skill + host agent |
| 2. Requirements | Implicit | `define` makes acceptance criteria explicit (standard and full tracks) | Skill + template |
| 3. Research | Unsourced claims | `research` with cited sources and untrusted-content handling | Skill + researcher agent |
| 4. Architecture & planning | Jumps to code | `plan` with options, decision and interfaces; critic pass for full track | Skill + plan-critic agent |
| 5. Task decomposition | Large unreviewable changes | Sized tasks with verification steps | `plan` skill |
| 6. Implementation | Scope creep, untested code | `build` slices with test-first and scope notes | Skills + implementer agent |
| 7. Testing & verification | "Should work" | Recorded evidence; Stop gate | Hooks + `verify` |
| 8. Debugging | Guess-and-patch | Reproduce → localise → hypothesis → fix → guard; 3-strike rule | `debug` |
| 9. Code review | Self-review by the author | Independent read-only reviewer, concrete-case findings | `review` + reviewer agent (+ workflow) |
| 10. Security & quality audit | Rare | `audit` with a threat-model-first checklist | `audit` + security-auditor |
| 11. Documentation | Drifts | `document` updates README, ADRs and changelog with the change | `document` |
| 12. Release prep | Manual checklist | `release` runs checks, changelog, version, PR, user-gated | `release` (command-only) |
| 13. Deployment & maintenance | Out of scope for the host | Release notes plus a rollback note; deployment stays the user's pipeline (host/external) | Template + external CI/CD |

## 13. Success measures (targets for Stage 3+)

| Measure | Target | Measured by |
|---|---|---|
| Skill triggering on positive prompts | ≥ 80% per core skill, with the Claude Code version and model pinned | `claude plugin eval` fires cases |
| False triggering on negative prompts | ≤ 10% | stays-quiet cases |
| Behavioural improvement vs no-plugin baseline | Positive Δ on the procedure grader for every core skill | two-arm evals |
| Unverified "done" claims (enforce mode) | 0 in eval scenarios | Stop-gate scenarios |
| Always-on context cost | ≤ 2,400 characters of listed descriptions + ≤ 600 tokens SessionStart digest | `measure-context` check |
| Hook latency | p95 ≤ 150 ms per hook on CI runners | hook benchmark test |
| Cross-platform | All tests green on Windows, macOS, Linux | CI matrix |
| Install | `claude plugin validate` clean; local marketplace install passes | CI |
