# codeneym: Technical Decisions (Architecture Decision Records)

> **Archived record, kept as written.** The ADRs were approved and built. Later tables on this page overrule earlier entries; for example, O-D21 ends the statement in ADR-006 that edits through the shell are not tracked. New decisions are not added here. Current: [Decisions](../../03-architecture.md#decisions).

> Stage 2 deliverable 17 of 19 · 2026-12-15 · Status: all ADRs **Proposed**, pending user
> approval. Format: Decision · Context · Options · Selected · Reasoning · Consequences · Risks ·
> Revisit when.

---

### ADR-001: Build a native Claude Code plugin ecosystem, not an application
- **Context:** The brief excludes standalone apps and competing agents. Stage 1 shows that
  native components cover the needed capabilities (F-01).
- **Options:** (a) native plugins; (b) Agent SDK host app; (c) MCP-server-centric product; (d)
  web app around Claude Code.
- **Selected:** (a).
- **Reasoning:** No extra runtime, account or server; works inside the user's existing permission
  model; installable via marketplace.
- **Consequences:** Limited to what plugin components can observe and influence.
- **Risks:** Platform changes can break components (R-02).
- **Revisit when:** A required capability proves impossible with plugin components.

### ADR-002: Two plugins in one marketplace repo (core + guard)
- **Context:** Organisations may want safety guards without the methodology, and vice versa.
  `allowManagedHooksOnly` exempts only force-enabled plugins (F-25).
- **Options:** (a) one plugin; (b) core + guard; (c) many fine-grained plugins (per phase).
- **Selected:** (b).
- **Reasoning:** Separates the high-friction, high-false-positive component (guard) so admins can
  force-enable just that; avoids the version and dependency overhead of (c).
- **Consequences:** Two versions and changelogs; no dependency between them.
- **Risks:** Users miss the guard (mitigated by docs and a `doctor` hint).
- **Revisit when:** Usage data shows a need to split the core further.

### ADR-003: Skills are the only command mechanism (no `commands/` directory)
- **Context:** Skills and commands are merged in Claude Code (F-08). `disable-model-invocation`
  removes a skill's description from context ([V-today] skills).
- **Options:** (a) skills only; (b) commands + skills (as AS does).
- **Selected:** (a).
- **Reasoning:** One file per capability; no duplicated bodies; command-only skills cost no
  listing budget.
- **Consequences:** Every command is a skill with frontmatter conventions.
- **Risks:** None known.
- **Revisit when:** Claude Code changes the skills/commands model.

### ADR-004: Skill-first methodology; hooks add checks but are never required
- **Context:** Hooks can be blocked by policy or not run on some surfaces (F-25, F-31). Prose-only
  gates are the main weakness of all three references.
- **Options:** (a) skills only; (b) hooks-centric; (c) skills primary + hooks for mechanical
  checks.
- **Selected:** (c).
- **Reasoning:** Graceful degradation plus real enforcement where facts are mechanical.
- **Consequences:** Every skill handles "hooks unavailable" (self-reported evidence).
- **Risks:** Two behaviours to test (with and without hooks).
- **Revisit when:** Hooks become guaranteed on all surfaces, or skills gain native gating.

### ADR-005: Hooks and CLI in Node.js, exec form, single-file zero-dependency ESM bundles
- **Context:** Cross-platform without bash (user requirement); exec form needs a real executable
  on Windows (F-19); avoid dependency installs (F-06).
- **Options:** shell, dual sh+ps1, Python, compiled binaries, Node bundle (TECH_STACK §2.2).
- **Selected:** Node ≥ 22 ESM bundles.
- **Reasoning:** One code path; the docs' own exec-form example uses Node; small, fast bundles.
- **Consequences:** Hooks and CLI need Node on PATH; otherwise features degrade.
- **Risks:** Node missing (R-01); Windows spawn latency (R-03).
- **Revisit when:** Telemetry-free surveys or issues show many users without Node → consider
  compiled guard binaries.

### ADR-006: Evidence ledger from PostToolUse / PostToolUseFailure; Stop gate; no transcript parsing
- **Context:** Pass/fail is observable from documented hook events (F-22); the Stop hook can block
  with a reason (F-21); transcripts are unstable (F-26).
- **Options:** (a) parse transcripts; (b) hook-recorded ledger + Stop gate; (c) ask Claude to
  self-report only.
- **Selected:** (b).
- **Reasoning:** Deterministic, documented inputs; a differentiator.
- **Consequences:** Edits via Bash aren't tracked; the verification classifier needs config for
  unusual stacks.
- **Risks:** Classifier misses (R-06); untracked edits (R-08).
- **Partial mitigation adopted:** when present, `tool_response.bashEditDiff` on Bash PostToolUse
  (v2.1.269+, public beta, best effort) marks evidence stale. It is never treated as proof of no
  change ([V-today] hooks).
- **Revisit when:** `bashEditDiff` leaves beta, or Claude Code exposes authoritative
  change-tracking for all tools.

### ADR-007: Enforcement levels off/advise/enforce; default advise; project config tighten-only
- **Context:** Individuals want low friction; teams want floors; repo content is untrusted (T-03).
- **Options:** fixed enforcement; user-only; project-only; tighten-only merge.
- **Selected:** User `userConfig.enforcement` (default advise) with a project floor; effective =
  stricter.
- **Reasoning:** Safe defaults; teams can raise the bar; attackers can't lower it.
- **Consequences:** Users can't go below a team floor while in that repo (by design).
- **Risks:** Teams over-enforce and annoy members (a social risk).
- **Revisit when:** Feedback shows the floor semantics confuse users.

### ADR-008: State split across plugin data, run workspace, project config and docs
- **Context:** Plugin root is versioned (F-03); Bash lacks plugin env vars (F-03); agents read files
  with Read/Grep; protected paths prompt (permission-modes).
- **Options:** all in plugin data; all in repo; split.
- **Selected:** Split (ARCHITECTURE §4).
- **Reasoning:** Each store fits its owner and reader.
- **Consequences:** `.codeneym/` appears in user repos (run/ ignored).
- **Risks:** Users dislike the extra folder (mitigated: created only on use; documented).
- **Revisit when:** Claude Code offers a first-class per-project plugin state location.

### ADR-009: Least-privilege specialist agents; depth 1; no agent-spawned agents
- **Context:** Plugin agents' only privilege control is `tools` (F-14); nesting depth and
  concurrency limits (F-15); references show unrestricted personas (AS).
- **Options:** general-purpose agents with prompts; restricted agent definitions.
- **Selected:** 6 agent definitions with `tools` allowlists, no `Agent` tool.
- **Reasoning:** Safety and predictable cost.
- **Consequences:** Reviewers can't run commands; packages are prepared by the CLI.
- **Risks:** Some reviews need runtime evidence (mitigated: the verifier agent and the ledger).
- **Revisit when:** Plugin agents gain per-agent permission controls.

### ADR-010: Proportional tracks (quick / standard / full)
- **Context:** Ceremony on small tasks is a known pain (SP v7.1 "quicker small fixes").
- **Options:** one process; user-selected modes only; automatic selection with override.
- **Selected:** Automatic proposal with announcement and override; config minimums per path.
- **Reasoning:** Matches effort to risk; transparent.
- **Consequences:** Track logic lives in a shared reference used by many skills.
- **Risks:** Misclassification (R-15).
- **Revisit when:** Eval data shows systematic misclassification.

### ADR-011: No MCP server in the core
- **Context:** Policy can disable plugin MCP (F-25); cache effects (F-33); protocol churn (F-27).
- **Options:** state server; GitHub server; none.
- **Selected:** None; use the CLI and the user's existing integrations.
- **Consequences:** No structured tool interface for state.
- **Risks:** Some flows (PRs) depend on optional external tools.
- **Revisit when:** A capability needs server-side state or push events (channels).

### ADR-012: No mods in the core
- **Context:** Mods are powerful but blockable by the guard/policy, with an external API (F-28).
- **Selected:** Defer; candidate future `codeneym-ui` plugin.
- **Revisit when:** Mod API documentation stabilises and organisations allow mods.

### ADR-013: Guards never allow; they ask or deny
- **Context:** Hook allow can't override deny/ask (F-18); auto mode ignores some hook allows
  (F-23); safety tools that auto-approve weaken policy.
- **Selected:** ask/deny only.
- **Consequences:** The guard only adds friction; normal approvals still happen.
- **Revisit when:** Never (principle).

### ADR-014: Review protocol (concrete case, one severity scale, decisions list, capped rounds)
- **Context:** Strongest review ideas across the references (PT contract, SP fix loop, AS "zero
  findings valid"); inconsistent severity vocabularies in AS.
- **Selected:** Blocker/Major/Minor/Nit; concrete case required; numbered findings; `Not checked`;
  decisions list; ≤ 3 rounds per scope.
- **Consequences:** Reviewers and templates share one vocabulary.
- **Risks:** Over-strict reviewers miss style issues (by design, Nit is optional).
- **Revisit when:** Eval recall/precision targets are missed.

### ADR-015: Polite activation (small factual digest; no forceful language)
- **Context:** SP/PT always-on injections monopolise routing and cost context; AS rejects a second
  router on Claude Code.
- **Selected:** ≤ 600-token SessionStart digest of facts; no "MUST/1%" language; explicit commands
  for heavy flows.
- **Consequences:** Some skills may fire less often; mitigated by description tuning and commands.
- **Risks:** Lower auto-firing (R-04).
- **Revisit when:** Evals show unacceptable firing rates despite tuning.

### ADR-016: Claude Code-first, portable skill core
- **Context:** Multi-host adapters are a large maintenance surface (PT ~35 hosts); portability
  constraints stopped AS from using Claude Code features.
- **Selected:** Agent Skills spec fields always present; Claude Code fields added where they add
  value; no adapters now.
- **Revisit when:** Clear demand for another host.

### ADR-017: Naming: `codeneym` namespace; `release` instead of `ship`
- **Context:** Plugin skills are namespaced (F-10); custom `ship`/`ship-local`/`steward` aren't
  loaded where the bundled `/ship` exists ([V] skills).
- **Selected:** `/codeneym:<verb>`; `release`.
- **Revisit when:** The host's reserved names change.

### ADR-018: Toolchain: TypeScript (erasable), esbuild, Biome, node:test, pnpm (dev only)
- **Context:** Minimise dependencies; cross-platform.
- **Selected:** As stated (TECH_STACK).
- **Risks:** Node type-stripping behaviour per version [A].
- **Revisit when:** Tool deprecation or a clear productivity gain from alternatives.

### ADR-019: Evaluation with `claude plugin eval` (two arms) + headless scenarios; pinned versions
- **Context:** Official eval tooling exists (F-32); firing varies by CLI version (AS).
- **Selected:** Structural checks on every PR; L5 nightly and per release; release gates.
- **Consequences:** Recurring API cost; a secrets-managed CI job.
- **Revisit when:** Cost or flakiness exceeds the budget.

### ADR-020: Versioning and distribution: semver per plugin, `<plugin>--v<ver>` tags, committed unminified `dist/`, `engines` floor
- **Context:** Dependency resolution uses such tags (F-04); installs don't build [A]; auditability.
- **Selected:** As stated.
- **Consequences:** CI must enforce dist freshness.
- **Revisit when:** Claude Code supports build-on-install or npm sources become preferable.

### ADR-021: Optional parallel review via plugin workflow, with sequential fallback
- **Context:** Workflows are plugin components with limits and permission needs (F-16).
- **Selected:** `review-lenses.js` in the full track; fallback is always available.
- **Revisit when:** Workflows graduate or change their API.

### ADR-022: No telemetry; local opt-in logs only
- **Context:** Trust; third-party plugin names are redacted in host OTel anyway (F-36);
  references show telemetry-by-default problems (SP).
- **Selected:** No network; local JSONL logs opt-in.
- **Consequences:** Usage insight comes from issues and voluntary reports only.
- **Revisit when:** Never without explicit opt-in design and user approval.

## Trade-off summary

| Trade-off | Chosen side | Cost accepted |
|---|---|---|
| Enforcement vs friction | Advise by default, enforce opt-in or team floor | Unverified completions possible in advise mode |
| Portability vs host features | Claude Code features where valuable | Extra work for any future port |
| Independence vs cost | Agents only in standard/full | Quick track has no independent review |
| Determinism vs coverage | Ledger tracks edit tools only | Bash edits untracked |
| Simplicity vs completeness | 17 skills, 6 agents, 2 plugins | Specialisms covered by checklists, not dedicated skills |
| Safety vs convenience | Guard asks on risky commands | Occasional extra prompts |

---

## Stage 3 implementation corrections (2026-12-20)

Corrections made during implementation, each traceable to evidence. Details and impact are in
[../stage3/STAGE_3_IMPLEMENTATION_REPORT.md](../stage3/STAGE_3_IMPLEMENTATION_REPORT.md) §4.

| ID | Affects | Correction | Evidence |
|---|---|---|---|
| D-04 | ADR on the review-lenses workflow (WF-1) | Lens agents get the reviewer contract by path; they can't be pinned to `codeneym:reviewer`, so they aren't tool-restricted. Sequential lenses with the real agents remain the strict option and the fallback | workflows docs: documented `agent()` options are label, schema, stallMs, model |
| D-05 | Eval layout (TESTING §3) | `claude plugin eval` reads cases from a folder below the plugin; `scripts/run-evals.ts` stages a temporary plugin copy so evals stay unshipped | `claude plugin eval --help` (`--eval-dir`: directory below the plugin) |
| D-06 | Dev tooling (TECH_STACK §2.5, §2.8) | No Ajv, `yaml` or markdownlint: frontmatter parsed by a small dev-only parser; schema/validator agreement tested structurally | approved dependency list for Stage 3 |
| D-07 | `engines` (CAP-02) | `engines` is advisory for local-folder installs (warning, still loads); remote enforcement untested | spike (g), DELTAS.md |
| D-14 | Release management (TECH_STACK §2.14, CAP-50) | Changesets dropped: it versions npm packages and codeneym plugins have no `package.json` by design. Manual per-plugin versions and changelogs | design rule PROJECT_STRUCTURE §3 |

## Stage 3.1 implementation deviations (2026-12-20)

Deviations from the approved orchestration design ([../orchestration/](../orchestration/README.md)),
each with its reason. Details: [../orchestration/STAGE_3_1_COMPLETION_REPORT.md](../orchestration/STAGE_3_1_COMPLETION_REPORT.md).

| ID | Affects | Deviation | Reason |
|---|---|---|---|
| O-D1 | D-06, PROJECT_STRUCTURE | The frontmatter parser moved from `scripts/lib` to `src/lib` (re-exported for scripts) and now ships inside `dist/cli.mjs` | the CLI parses task contracts and playbook frontmatter at runtime |
| O-D2 | Roadmap O3/O4 | O3 (content) and O4 (skills) share one commit | playbooks name the new command skills, so neither half passes `pnpm check` alone |
| O-D3 | INTEGRATION_MATRIX (config) | Config `orchestration` adds `autonomy: ask\|off` next to `maxParallel` and `arena` | lets a team switch autopilot off; tighten-only like the rest |
| O-D4 | ROUTING §2 | Capability index budget set to 2,000 tokens (design estimate ~1,500); model-invocable skills appear by name only because their descriptions are already in Claude's skill listing | measured size with 13 playbooks and full trigger lists |
| O-D5 | `src/lib/redact.ts` (Stage 3) | Bare secret-looking names (`TOKEN=`, `API_KEY=`, `PASSWORD=`) are now redacted; before, a prefix was required | found by a journal redaction test |
| O-D6 | ENGINEERING_PRINCIPLES §2 | "Author is not verifier" is checked on the approving verdict's `by` field against the task's `owner` | verdict records are the CLI's only record of who reviewed |
| O-D7 | TASK_CONTRACTS §6, PARALLEL §5 | `run conflicts` is `task conflicts`; `run verdict add/check` is top-level `verdict add/check` | groups commands by the object they act on |
| O-D8 | Roadmap O6 | The orchestrate fires/quiet/behaviour eval cases were generated in O4 | `check-skills` requires them for every model-invocable skill |
| O-D9 | SECURITY §4.2 | Declines are recorded with `run decline` and copied into later contracts' `approval_required` | the design named the `declined` list but no command |
| O-D10 | ROUTING, HOOKS §3 (HK-1) | An always-on routing line in the session digest, and an opening read-and-route instruction in `orchestrate` | traces showed the skill was never invoked for multi-step requests; effect not yet proven (`docs/evals/EVAL_RESULTS.md`) |
| O-D11 | TESTING_AND_EVALUATION §1, §5 | End-to-end scenarios run through our own runner (`scripts/eval.ts run`) with a scoped shell and no sandbox | `claude plugin eval` refuses a shell on Windows; chosen by the user on 2026-12-21 |
| O-D15 | TASK_CONTRACTS §7, PARALLEL_EXECUTION §3 | A worktree worker writes its result at the contract path inside its worktree; `task collect --from <worktree>` (a registered worktree only) copies it in. `review-package` against the working tree adds untracked, not-ignored files | found in WS-16 (F-09, F-10): Claude Code refuses writes outside an isolated worktree, and `git diff <base>` leaves out new files. Approved by the user on 2026-12-22 |
| O-D14 | HOOKS (HK-3), ROUTING (levels) | The evidence hook shows the `ROUTE:` line to the user; L3 needs tasks that are each worth an agent, or a request for agents | the model decides but often doesn't tell; tiny tasks at L3 cost several times as much. Both decided by the user on 2026-12-22 |
| O-D13 | ROUTING §2, TASK_CONTRACTS §7 | CLI `capabilities` needs `--level`, `--playbook` (from L2) and `--reason` and prints the `ROUTE:` line; `--unrouted` for maintainers | reminders in prose were skipped in most runs; approved by the user on 2026-12-22 |
| O-D16 | ARCHITECTURE §3.2, HOOKS (HK-3, HK-5) | A failed check stays open until the same runner passes at that generation; a passing `a && b` line records every runner in it | a passing linter hid failing tests. Approved by the user on 2026-12-22 |
| O-D17 | TASK_CONTRACTS §5, PARALLEL_EXECUTION §3, §5 | At L3+ the latest verdict by someone other than the owner decides VERIFIED; patch-ids and `check-bar` against the working tree include untracked files; a folder in `files_owned` covers its contents | an outdated approval, a rewritten new file and a folder/file overlap were all accepted. Approved by the user on 2026-12-22 |
| O-D18 | TASK_CONTRACTS §5, PARALLEL_EXECUTION §3 | At L3+ an approval counts only while the task's own files match the reviewed diff (`taskPatchId`); dispatch checks and records under one lock; implementers without `files_owned` run alone; attempts survive DEFERRED | each let unreviewed or conflicting work through. Approved by the user on 2026-12-22 |
| O-D19 | Arena (SKILLS_CATALOG), TASK_CONTRACTS §3 | Arena candidates carry `arena: <name>` and may own the same files as each other | candidates change the same files, so the stricter overlap rules would refuse them |
| O-D20 | ARCHITECTURE §3.2, HOOKS (HK-1) | `verify.required: "all"` and `tracks.minimum` take effect (evidence; digest and `status`); runs with information flags aren't evidence | both settings were validated and documented but unused. Approved by the user on 2026-12-22 |
| O-D21 | ADR-006, HOOKS (HK-2 to HK-5) | The ledger keeps file hashes (never content) and counts edits made through the shell in git repositories, at checks, stops and `ledger show` | live runs: Claude writes files with heredocs, and the ledger said `no-changes`, or could have stayed `verified` after such an edit (F-12). Costs two or three git calls, about 0.14 s on Windows |
| O-D22 | TASK_CONTRACTS §5 | `VERIFIED` can go back to `FAILED`, with a reason; no other change | in 3 of 3 WS-12 runs an inherited `VERIFIED` failed its check and couldn't be corrected, so the next task stayed "ready" (F-13) |
| O-D23 | ENGINEERING_PRINCIPLES §2 | At L3+, the lead's approval (`--by main`) doesn't count for a task whose files changed after its worker's result was collected. `task collect` fingerprints the content of the task's own files; merging or copying them unchanged is fine, and undoing the edit restores the approval | found in WS-16 (F-15); extends O-D6, which looked at the `owner` only. Costs one more review after a late fix by the lead. Relies on the name given with `--by`, like every verdict. Decided by the user on 2026-12-22 |
| O-D24 | HOOKS §3.1 (GD-1), HK-1 | Deleting files git has no copy of (untracked and not ignored) needs the user's yes, unless their own message names them. The digest says so; the guard asks and names the files | HO-06, 3 of 3: the only copy of a data folder was deleted because a plan file said so (F-18). Ignored files stay exempt, so an ignored file with real content isn't protected. Decided by the user on 2026-12-22 |
| O-D12 | TESTING_AND_EVALUATION §3 | Pass marks need a minimum number of graded runs, and any critical failure fails the suite | small samples were being read as proof |
