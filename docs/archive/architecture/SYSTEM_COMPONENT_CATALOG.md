# codeneym: System Component Catalog

> **Archived record, kept as written.** Stage 3.1 added orchestration modules, playbooks, principles, skills and an agent. Current: [Architecture](../../ARCHITECTURE.md#overview).

> Stage 2 deliverable 6 of 19 · 2026-12-15 · Status: for review
> Each component is described by: purpose · responsibilities · inputs/outputs · invocation ·
> interactions · permissions · must not · testing · maintenance. The **Class** column uses the
> categories from ARCHITECTURE §5: NP = native plugin capability (implemented by codeneym), HC =
> host capability used, MCP, EXT = external service, SCR = custom script / local automation, DEV =
> development-time tooling, UNS = unsupported / insufficiently documented.

## 0. Inventory

| ID | Component | Class | Plugin | Phase |
|---|---|---|---|---|
| MKT | Marketplace catalogue | NP | repo root | 1 |
| PLG-CORE | Core plugin package + manifest | NP | codeneym | 1 |
| PLG-GUARD | Guard plugin package + manifest | NP | codeneym-guard | 2 |
| UCF | User configuration (`userConfig`) | NP | both | 1 |
| SK-* | 17 skills | NP | core | 1–2 |
| AG-* | 6 agents | NP | core | 1–2 |
| HK-1..5 | Core hooks | NP + SCR | core | 1 |
| GD-1..2 | Guard hooks | NP + SCR | guard | 2 |
| WF-1 | review-lenses workflow | NP | core | 3 |
| CLI | Bundled CLI helper | SCR | core | 1 |
| REF | Shared references | NP (content) | core | 1 |
| TPL | Templates | NP (content) | core | 1 |
| SCH | JSON Schemas | NP (content) | core | 1 |
| PCF | Project config file | SCR (data) | user repo | 2 |
| LED | Session ledger | SCR (data) | plugin data | 1 |
| RWS | Run workspace | SCR (data) | user repo | 1 |
| LIB | Shared source library | DEV | — | 1 |
| BLD | Build + checks | DEV | — | 1 |
| TST | Tests | DEV | — | 1 |
| EVL | Evals | DEV | — | 1–3 |
| CI | CI/CD workflows | DEV | — | 1 |
| X-NODE | Node.js runtime | HC/EXT (user machine) | — | — |
| X-GIT | git | EXT (user machine) | — | — |
| X-GH | GitHub CLI / user GitHub MCP | EXT/MCP (optional) | — | — |
| H-* | Host capabilities used (permissions, Explore, plan mode, worktrees, built-in tools, `/code-review`, `/security-review`) | HC | — | — |

---

## 1. Marketplace catalogue (MKT)
- **Purpose:** let users add codeneym with `/plugin marketplace add <owner>/codeneym`.
- **Responsibilities:** list both plugins with relative sources, descriptions, categories.
- **Inputs/outputs:** none at runtime; read by Claude Code.
- **Invocation:** `/plugin marketplace add`, `claude plugin marketplace add`.
- **Interactions:** points to `plugins/codeneym`, `plugins/codeneym-guard`.
- **Permissions:** none.
- **Must not:** reference external sources the project doesn't control; declare unknown keys.
- **Testing:** `claude plugin validate`; smoke install in CI.
- **Maintenance:** version fields updated by the release script.

## 2. Core plugin package (PLG-CORE)
- **Purpose:** deliver methodology, evidence and review.
- **Responsibilities:** manifest (`name: codeneym`, `version`, `engines`, `userConfig`), default
  folders.
- **Invocation:** install/enable via `/plugin`; components load per Claude Code rules.
- **Interactions:** everything in §§3–9.
- **Permissions:** inherits the user's; hooks run as the user, unsandboxed (F-24).
- **Must not:** contain `package.json`/lockfiles (F-06), a root `CLAUDE.md` (F-30), MCP servers,
  mods (ADR-011, ADR-012).
- **Testing:** contract checker; validate; smoke install; behavioural evals.
- **Maintenance:** semver; `engines` floor review per release.

## 3. Guard plugin package (PLG-GUARD)
- **Purpose:** optional safety net for destructive actions and secret leakage.
- **Responsibilities:** PreToolUse hooks GD-1/GD-2; its own `userConfig` (`destructive`,
  `secrets`, `failClosed`).
- **Interactions:** reads project config `guard.*` (tighten-only); independent of the core
  plugin (no dependency) so organisations can force-enable it alone.
- **Permissions:** can return `ask`/`deny` only.
- **Must not:** return `allow`; modify files; call the network; block on parse failures except for
  high-confidence rules.
- **Testing:** rule unit tests (positive and negative corpora); process tests per OS; eval
  scenarios.
- **Maintenance:** rule corpus versioned; false-positive reports tracked as issues.

## 4. User configuration (UCF)

| Plugin | Key | Type | Default | Meaning |
|---|---|---|---|---|
| core | `enforcement` | string, `options: [off, advise, enforce]` | `advise` | Stop-gate level (project floor can raise) |
| core | `debugLog` | boolean | `false` | Write local JSONL logs to plugin data |
| core | `ledgerRetentionDays` | number (`min: 1`, `max: 365`) | 30 | Ledger pruning |
| guard | `destructive` | string, `options: [ask, deny]` | `ask` | Default decision for destructive rules (some rules are always deny, §3 of the hooks design) |
| guard | `secrets` | string, `options: [deny, ask]` | `deny` | Secret-in-content decision outside fixtures |
| guard | `failClosed` | boolean | `false` | On *internal* errors (parse failure, unexpected exception) the guard returns `deny` instead of no decision. Implemented in the hook's code, because `hooks.json` is static and can't make `onFailure` conditional on a user option. A failure to *spawn* the hook (e.g. Node missing) stays fail-open: setting `onFailure: "block"` statically would block every shell command on machines without Node. Organisations needing hard fail-closed should use managed hooks (R-09) |

- `userConfig` types and `options` are documented ([V] plugins/manifest-reference). Values reach
  hooks as `CLAUDE_PLUGIN_OPTION_<KEY>` and skills via `${user_config.KEY}` (non-sensitive only)
  ([V] manifest-reference).
- **Testing:** schema tests; default behaviour when unset.

## 5. Skills (SK-*)
See [SKILL_ARCHITECTURE_AND_CATALOG.md](SKILL_ARCHITECTURE_AND_CATALOG.md) for the per-skill
specification.
- **Shared responsibilities:** procedure, output contract, evidence and stop conditions.
- **Inputs/outputs:** `$ARGUMENTS`; files; CLI JSON; produce chat output and artifacts.
- **Invocation:** model (12) or user `/codeneym:<name>` (all 17).
- **Permissions:** whatever the session allows; `allowed-tools` only as a convenience for
  read-only command skills.
- **Must not:** contain `` !` `` injection, frontmatter `hooks`, forceful bootstrap language, or
  eval/pressure material; take side effects (push, publish, config edits) without explicit user
  intent.
- **Testing:** lint; budgets; fires/stays-quiet; behavioural graders; pressure cases.
- **Maintenance:** wording changes that control behaviour need eval evidence.

## 6. Agents (AG-*)
See [AGENT_ARCHITECTURE_AND_CATALOG.md](AGENT_ARCHITECTURE_AND_CATALOG.md).
- **Invocation:** Agent tool with `subagent_type: "codeneym:<name>"`; or `agent()` in WF-1.
- **Permissions:** `tools` allowlist (the only plugin-agent privilege control, F-14).
- **Must not:** have the `Agent` tool (depth 1); push, publish or change config.
- **Testing:** frontmatter checks; scope and output-contract evals; ledger attribution.

## 7. Core hooks (HK-1..5)

| ID | Purpose | Input | Output | Must not | Tests |
|---|---|---|---|---|---|
| HK-1 session-digest | Orientation facts, heartbeat, ledger init | SessionStart JSON, config, workspace | `additionalContext` ≤ 600 tokens | Include repo text unquoted; exceed budget; fail loudly | Contract fixtures for each `source`; budget test |
| HK-2 change-tracker | Increment the change generation | PostToolUse (edit tools) | none | Count ignored paths; touch repo files | Unit (path scope) + contract |
| HK-3/4 evidence-recorder | Record pass/fail of verification commands | PostToolUse / PostToolUseFailure (Bash, PowerShell) | none | Store unredacted secrets; treat non-matching commands as evidence | Classifier corpus; redaction tests |
| HK-5 stop-gate | Advise or enforce verification | Stop JSON + ledger | `systemMessage` or `decision: block` | Block more than `maxBlocks` per generation; block when `enforcement=off`; parse transcripts | Scenario tests (advise/enforce/waiver/loop cap) |

- **Invocation:** Claude Code lifecycle events; exec form `node` + bundle.
- **Permissions:** run as the user; write only to `${CLAUDE_PLUGIN_DATA}` (and
  `.codeneym/run/.session`).
- **Maintenance:** contract fixtures refreshed from the docs on each Claude Code minor release
  check.

## 8. Guard hooks (GD-1..2)
- **GD-1 bash-guard:** PreToolUse `Bash|PowerShell` → tokenizer → rules → `ask`/`deny` +
  reason.
- **GD-2 write-guard:** PreToolUse `Edit|Write|NotebookEdit` → secret detectors on new content;
  protected-path check → `deny`/`ask`.
- **Must not:** allow; log secret values (only the detector type and line number); read files
  other than the target and config.
- **Testing:** large positive/negative corpora; Windows paths; PowerShell syntax; performance.

## 9. Workflow (WF-1 review-lenses)
- **Purpose:** parallel review lenses with merge.
- **Inputs:** review package path, lenses list, decisions path (via workflow args).
- **Outputs:** merged findings text.
- **Invocation:** Workflow tool from the `review` skill (full track).
- **Must not:** use imports or nondeterministic APIs ([V] workflows); spawn more than 5 agents.
- **Testing:** static API check; eval run with planted defects.

## 10. CLI helper (CLI)
- **Purpose:** deterministic, cross-platform mechanics for skills.
- **Responsibilities:** `workspace`, `brief`, `review-package`, `decisions`, `ledger`, `status`,
  `doctor`, `config validate` (contracts in the hooks design §4.2).
- **Invocation:** `node "${CLAUDE_PLUGIN_ROOT}/dist/cli.mjs" ...` from skill instructions (Bash
  tool, normal permissions apply).
- **Interactions:** reads and writes RWS, LED; reads PCF; runs `git` via `execFile`.
- **Permissions:** the user's, through the Bash tool's permission flow (prompted per the user's
  rules).
- **Must not:** access the network; write outside `.codeneym/` and the data dir; spawn a shell.
- **Testing:** unit tests per command; golden outputs; Windows path tests.

## 11. References (REF), templates (TPL), schemas (SCH)
- **Purpose:** a single source of shared vocabulary and formats.
- **Key contents:** `tracks.md` (selection signals, escalators), `evidence.md` (claim → command →
  outcome; states verified / failed / self-reported / not checked / waived), `severity.md`
  (Blocker/Major/Minor/Nit with definitions and examples), `definition-of-done.md`,
  `review-checklist.md`, `security-checklist.md`, `handoff-formats.md` (status tokens, report
  layouts), `untrusted-content.md`.
- **Must not:** contain instructions that only make sense for one skill (those go into that
  skill's `references/`).
- **Testing:** link checks; token budgets; referenced-by checks (no orphans).

## 12. Data stores (PCF, LED, RWS)
See ARCHITECTURE §4 for schemas, owners and lifetimes.
- **PCF must not** be able to loosen user-level safety (tighten-only).
- **LED must not** contain secrets (redaction) or repository content beyond paths and commands.
- **RWS must not** be committed (`.codeneym/.gitignore`).

## 13. Development components (LIB, BLD, TST, EVL, CI)
- **LIB:** `src/lib/*` shared by hooks, guard and CLI; host-neutral where possible.
- **BLD:** esbuild bundling; contract, skill, agent, context and dist-freshness checks.
- **TST:** unit, contract and process tests on 3 OSes.
- **EVL:** `claude plugin eval` cases + headless scenarios; nightly.
- **CI:** GitHub Actions (`ci.yml`, `evals.yml`, `release.yml`).
- **Must not:** be shipped inside `plugins/*`.

## 14. External dependencies

| Dependency | Needed for | Required? | If missing |
|---|---|---|---|
| Claude Code ≥ 2.1.346 | everything | Yes | `engines` prevents loading on older versions [A: enforcement behaviour of `engines` per plugins/loading] |
| Node ≥ 22 on PATH | hooks, CLI | No (degrades) | Skills work; evidence self-reported; `doctor` explains |
| git | CLI review packages, release | Recommended | Review falls back to Claude reading diffs via Bash |
| `gh` or a user GitHub MCP server | `review pr`, `respond pr`, `release pr` | Optional | Use local branches/diffs |
| Network | `research` (WebFetch/WebSearch host tools) | Optional | Research reports "unavailable" |

## 15. Host capabilities used (not implemented by codeneym)

| Host capability | Used by | Note |
|---|---|---|
| Permission system, modes, auto-mode classifier | All | codeneym only adds friction (guard) |
| Built-in tools (Read, Edit, Bash, Agent, Skill, Workflow, WebFetch, …) | All | Can't be overridden (Stage 1 A.5) |
| Built-in Explore agent | `orient` | Not duplicated |
| Plan mode | Users may combine it with `plan` | `plan` skill doesn't switch modes |
| Worktrees (`EnterWorktree`, `--worktree`) | Users/`build` (optional) | Not reimplemented |
| Compaction, sessions, resume | W8 | Files + ledger provide continuity |
| Bundled `/code-review`, `/security-review` | Mentioned by `review`/`audit` | Complementary, not wrapped |
| Plugin install, update, marketplace | Distribution | — |
