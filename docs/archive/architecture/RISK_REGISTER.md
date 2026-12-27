# codeneym: Risk Register

> **Archived record, kept as written.** Several risks have been settled. R-08, edits through the shell, was rated unlikely, happened in live runs and is fixed. Current: [Known limits](../../SECURITY.md#limits-of-the-guarantees) · [open issues](../../../reports/STAGE_4_REPORT.md#21-outstanding-issues-and-accepted-risks).

> Stage 2 deliverable 18 of 19 · 2026-12-15 · Status: for review
> Scale: Likelihood (L) and Impact (I) are 1 (low) to 3 (high); **Severity = L × I** (1–9).
> Owner = recommended role: **Maint** (maintainers), **Eval** (eval owner), **Rel** (release
> manager), **Sec** (security owner).

## 1. Risk register

| ID | Category | Risk | L | I | Sev | Mitigation | Owner | Trigger / status |
|---|---|---|---|---|---|---|---|---|
| R-01 | Compatibility | `node` not on PATH for some users (native installer doesn't need Node, G-07), so hooks and CLI don't run | 2 | 2 | 4 | Fail-open; skills work without hooks; `doctor`; docs; consider compiled guard binary later (ADR-005) | Maint | Issues mentioning missing hooks; open |
| R-02 | Technical | Claude Code changes hook payloads, skill budgets or manifest fields | 3 | 2 | 6 | Contract tests from docs; weekly latest-CLI job; `engines`; Stage 3 doc re-check | Rel | Weekly job failure; open |
| R-03 | Performance | Node spawn latency on Windows makes hooks feel slow | 2 | 2 | 4 | Small bundles; one bundle per event; latency gates; Phase 0 spike measures it | Maint | p95 > 300 ms on Windows CI; open |
| R-04 | Behavioural | Skill auto-firing is unreliable and varies by CLI version (AS evidence) | 3 | 2 | 6 | Explicit commands for every flow; description tuning with fires/stays-quiet evals; pinned versions in reports | Eval | Firing < 80%; open |
| R-05 | Technical | `${CLAUDE_SESSION_ID}` substitution unavailable in some contexts | 1 | 1 | 1 | Verified for plugin skills ([V-today]); `.codeneym/run/.session` fallback | Maint | Mitigated |
| R-06 | Behavioural | Verification classifier misses unusual commands, producing false "unverified" | 2 | 2 | 4 | Project `verify.commands`; broad defaults; `setup` discovery; advise default | Maint | User reports; open |
| R-07 | Behavioural | Enforce mode loops or annoys; SubagentStop not gated (delegated "done" without evidence) | 2 | 2 | 4 | Block cap per generation; waivers; main-thread Stop gate covers the final claim; evaluate SubagentStop gating in P3 | Maint | Scenario failures; open |
| R-08 | Technical | Edits via Bash/other tools not tracked → evidence looks current when it isn't | 1 | 2 | 2 | File hashes compared in git repositories (O-D21); outside them `bashEditDiff` when present; reviewer and verify steps | Maint | Mitigated in git repositories. Was rated 2; live runs showed shell edits are common |
| R-09 | Security | Guard can't be fully fail-closed (static `onFailure`; spawn failures) | 2 | 2 | 4 | In-process `failClosed`; recommend managed hooks for orgs needing hard guarantees; host sandbox is the real boundary | Sec | Accepted |
| R-10 | Compatibility | Plugin hooks/skills behave differently on cloud, Desktop SSH, claude.ai Projects, Claude Tag (F-31) | 2 | 2 | 4 | Skill-first design; surface matrix in docs; `doctor` heartbeat | Maint | Open (per-surface tests limited) |
| R-11 | Operational | Claude Code CLI availability, auth and cost in CI (validate, smoke, evals) | 2 | 2 | 4 | Pin CLI version; static gates without API on PRs; evals nightly with secret; never on forks | Rel | Open |
| R-12 | Usability | Guard false positives cause friction and uninstalls | 2 | 2 | 4 | `ask` default; corpora with negatives; easy per-rule override in user config; telemetry-free feedback via issues | Sec | Open |
| R-13 | Cost | Delegated per-task execution consumes many tokens | 2 | 2 | 4 | Full-track only; opt-in `--delegate`; measure in P3 | Maint | Open |
| R-14 | Compatibility | Workflow tool unavailable, changed or denied | 2 | 1 | 2 | Sequential fallback always present | Maint | Accepted |
| R-15 | Behavioural | Track misclassification (too heavy or too light) | 2 | 2 | 4 | Announced track; override; config minimums per path; eval cases | Eval | Open |
| R-16 | Ecosystem | Coexistence conflicts with other methodology plugins (e.g. Superpowers' "1% rule" bootstrap) | 2 | 2 | 4 | codeneym claims no priority; namespaced; document coexistence; an eval with both installed (P3) | Eval | Open |
| R-17 | Operational | Eval flakiness and cost undermine release gates | 2 | 2 | 4 | ≥ 5 runs, mean/range; judge self-tests; budgets per release | Eval | Open |
| R-18 | Security | Supply-chain compromise (dist tampering, maintainer account) | 1 | 3 | 3 | Zero runtime deps; dist freshness check; signed tags; provenance; branch protection | Sec | Open |
| R-19 | Compatibility | Exact behaviour of `engines` on older Claude Code versions unknown [A] | 2 | 1 | 2 | Phase 0 spike (g); docs state the minimum version | Rel | Open |
| R-20 | Technical | Assumption: `session_id` is unchanged across compaction [A] | 1 | 2 | 2 | Phase 0 check; if false, the ledger keys by `transcript_path` stem or a carry-over on SessionStart `compact` | Maint | Open |
| R-21 | Distribution | Assumption: marketplace installs don't run a build, so `dist/` must be committed [A] | 1 | 2 | 2 | Commit dist; freshness check; revisit if build-on-install is documented | Rel | Open |
| R-22 | Maintenance | Small maintainer team; bus factor | 2 | 3 | 6 | Documented architecture, contributor guides, automation, simple code base | Maint | Open |
| R-23 | Legal | Attribution and originality (reference projects are MIT) | 1 | 2 | 2 | No copied text or code; acknowledgements in NOTICE; review checklist item | Maint | Mitigated |
| R-24 | Technical | Token-budget approximation (chars ÷ 3.5) inaccurate for some content | 2 | 1 | 2 | 10% safety margin; calibrate against a tokenizer in Phase 0 if available | Maint | Open |
| R-25 | Dev tooling | Node type-stripping and test-coverage flags differ across Node versions [A] | 2 | 1 | 2 | Pin the dev Node version (24+); CI matrix for shipped bundles only | Maint | Open |
| R-26 | Adoption | Enterprises block plugin hooks (`allowManagedHooksOnly`) and don't force-enable codeneym | 2 | 2 | 4 | Skill-first value; admin guide for force-enabling the guard; `doctor` explains | Maint | Accepted (by design) |
| R-27 | Security | Prompt injection via repo, PR or web content steers Claude despite skill rules | 2 | 3 | 6 | Untrusted-content reference; injection evals; host permission prompts; guard | Sec | Accepted residual |
| R-28 | Behavioural | Evidence gaming (a verify command that does nothing) | 1 | 2 | 2 | Reviewer checks that tests exist and assert behaviour; documented | Eval | Accepted |
| R-29 | UX | `.codeneym/` folder in user repos unwanted | 1 | 1 | 1 | Created on demand; `run/` ignored; documented removal | Maint | Accepted |
| R-30 | Scope | Feature creep toward many specialised skills | 2 | 2 | 4 | Overlap check; listing budget; eval evidence required for new skills | Maint | Open |

## 2. Top risks (severity ≥ 6)

1. **R-02** platform change → contract tests + weekly compatibility job.
2. **R-04** skill firing variance → explicit commands + tuned descriptions + evals.
3. **R-22** bus factor → documentation and automation.
4. **R-27** prompt injection → layered mitigations; accepted residual.

## 3. Unresolved questions (explicit)

| ID | Question | Why it matters | How to resolve | When |
|---|---|---|---|---|
| U-01 | How common is "no Node on PATH" among target users? | Hook availability (R-01) | Issue reports; optional survey; Phase 0 spike on clean machines | Phase 0–1 |
| U-02 | Does `engines` prevent loading on older Claude Code, or only warn? | Compatibility messaging | Spike (g) | Phase 0 |
| U-03 | Is `session_id` stable across compaction? | Ledger continuity | Spike | Phase 0 |
| U-04 | On Windows without Git Bash, are failing commands (PowerShell tool) delivered via PostToolUseFailure with `Exit code N`? | Evidence capture on Windows | Spike (e) | Phase 0 |
| U-05 | Which plugin components run in cloud sessions enabled via claude.ai (hooks? workflows?) | Surface support | Test in a cloud session; docs re-check | Phase 1 |
| U-06 | Should SubagentStop gate delegated completions? | Evidence rigour vs friction | P3 experiment | Phase 3 |
| U-07 | Are `paths`-scoped skills worth using (e.g. audit on auth paths)? | Firing precision | Eval experiment | Phase 3 |
| U-08 | Can a plugin ever ship settings (permissions/env)? Currently undocumented (F-30) | Would allow presets | Monitor docs/changelog | Ongoing |
| U-09 | Best default for the verifier `model` (`haiku` vs `inherit`) under org restrictions | Cost/quality | Eval A/B | Phase 2 |
| U-10 | Does the bundled `/code-review` overlap enough that `review` should defer to it in some contexts? | Duplication | Compare on fixtures | Phase 2 |
| U-11 | ~~What isolation env vars are current for eval arms?~~ **Resolved:** `CLAUDE_CODE_DISABLE_CLAUDE_MDS`, `CLAUDE_CODE_DISABLE_AUTO_MEMORY`, `--setting-sources` and `CLAUDE_CONFIG_DIR` are documented ([V-today] env-vars, cli-reference) | Eval validity | — | Done |

## 4. Review cadence

- The risk register is reviewed at each milestone (M0–M4) and when the weekly compatibility job
  fails.
- New risks need an owner and a mitigation before the related feature merges.
