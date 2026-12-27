# codeneym: System Architecture

> **Archived record, kept as written.** Built in Stage 3. Since then: 22 skills instead of 17, 7 agents, the orchestration layer, and edits made through the shell count. Current: [Architecture](../../03-architecture.md).

> Stage 2 deliverable 5 of 19 · 2026-12-15 · Status: for review
> Labels: [V] verified (official docs) · [A] assumption · [R] recommendation · [U] unresolved.
> Finding IDs (F-nn) are in [STAGE_1_FOUNDATION_ASSESSMENT.md](STAGE_1_FOUNDATION_ASSESSMENT.md);
> decisions (ADR-nnn) in [TECHNICAL_DECISIONS.md](TECHNICAL_DECISIONS.md).

## 1. Architecture at a glance

codeneym is a **marketplace repository** that ships **two Claude Code plugins**:

| Plugin | Role | Required? | Contains |
|---|---|---|---|
| `codeneym` | Lifecycle methodology, evidence, review | Yes | 17 skills, 6 agents, core hooks, 1 optional workflow, bundled CLI helper, shared references and templates |
| `codeneym-guard` | Safety guardrails | Optional (recommended) | PreToolUse hooks for destructive commands, secrets and protected files |

Four mechanisms, each used for what it is best at (ADR-004):

- **Skills judge.** Methodology and procedure, loaded on demand. They work on every surface.
- **Hooks check.** Mechanical facts: evidence recorded, risky command detected, session digest.
- **Agents isolate.** Fresh context, least privilege, fixed output contracts.
- **Files remember.** Specs, plans, briefs, ledgers and config survive compaction and sessions.

```mermaid
flowchart TB
  U([User]) -->|prompts, /codeneym:* commands| CC

  subgraph CC["Claude Code (host)"]
    LOOP[Agent loop + model]
    PERM[Permission system, modes, auto-mode classifier]
    TOOLS[Built-in tools: Read Edit Write Bash Grep Glob WebFetch Agent Skill Workflow ...]
    EXPLORE[Built-in agents: Explore, Plan, general-purpose]
    UI[TUI / IDE / Desktop]
  end

  subgraph CORE["Plugin: codeneym"]
    SK[Skills x17<br/>12 model-invocable, 5 command-only]
    AG[Agents x6<br/>codeneym:reviewer, implementer, ...]
    HK[Core hooks<br/>SessionStart · PostToolUse · PostToolUseFailure · Stop]
    WF["Workflow: review-lenses.js (optional)"]
    CLI[dist/cli.mjs<br/>workspace · brief · review-package · ledger · status · doctor]
    REF[references/ + templates/]
  end

  subgraph GUARD["Plugin: codeneym-guard (optional)"]
    GH[PreToolUse hooks<br/>bash-guard · write-guard]
  end

  subgraph STATE["State (files)"]
    PD[("${CLAUDE_PLUGIN_DATA}/sessions/&lt;session_id&gt;.json<br/>evidence ledger, change generation")]
    WS[(".codeneym/run/&lt;work-id&gt;/<br/>briefs, review packages, reports, decisions")]
    CFG[(".codeneym/config.json (committed)<br/>verify commands, enforcement floor, paths")]
    ART[("docs/specs · docs/plans · docs/adr<br/>(committed artifacts)")]
  end

  LOOP -->|invokes| SK
  SK -->|delegates via Agent tool| AG
  SK -->|runs via Bash: node CLI| CLI
  SK -->|reads| REF
  LOOP -->|Workflow tool| WF --> AG
  CC -->|lifecycle events| HK
  CC -->|PreToolUse| GH
  HK --> PD
  HK -->|additionalContext / decision| CC
  GH -->|deny / ask + reason| PERM
  CLI --> WS
  CLI --> PD
  SK --> ART
  HK --> CFG
  GH --> CFG
```

## 2. Layered view

```mermaid
flowchart LR
  subgraph L1["L1 Guidance (portable)"]
    S1[Skills: orient define research plan build test-first debug verify review respond audit document release]
    R1[Shared references: tracks, evidence, severity, DoD, checklists]
    T1[Templates: spec, plan, brief, review report, ADR, release notes, research note]
  end
  subgraph L2["L2 Delegation (Claude Code agents)"]
    A1[implementer · reviewer · security-auditor · plan-critic · verifier · researcher]
    W1[review-lenses workflow]
  end
  subgraph L3["L3 Enforcement (hooks)"]
    H1[session-digest · evidence-recorder · change-tracker · stop-gate]
    H2[guard: bash-guard · write-guard]
  end
  subgraph L4["L4 State & tooling (files + CLI)"]
    C1[CLI helper] --- D1[(session ledger)] --- D2[(run workspace)] --- D3[(project config)]
  end
  L1 --> L2 --> L4
  L3 --> L4
  L1 -. works without .-> L3
```

**Degradation rule (P5, F-25, F-31):** L1 must deliver value when L2's workflow, L3 or L4's
hook-written state is missing. Every skill that uses evidence handles "no ledger available" by
asking Claude to report the verification command and its output inline, labelled "self-reported".

## 3. Runtime model

### 3.1 Session start

```mermaid
sequenceDiagram
  participant CC as Claude Code
  participant SS as hook: session-digest (node, exec form)
  participant PD as plugin data
  participant CFG as .codeneym/config.json
  CC->>SS: SessionStart {session_id, cwd, source: startup|resume|clear|compact}
  SS->>CFG: read project config (if present, valid)
  SS->>PD: read/create sessions/<id>.json (on resume/compact keep ledger)
  SS-->>CC: hookSpecificOutput.additionalContext (≤600 tokens)<br/>tracks · key commands · active work pointer · health warnings
```

The digest contains facts, not commands (hooks guidance: phrase injected text as information,
[V] hooks#add-context-for-claude). Example content: active work item and its phase (from
`.codeneym/run/`), the current enforcement level, the configured verify commands, and warnings
(for example "project config invalid, using defaults").

### 3.2 Evidence capture and the Stop gate (core differentiator)

Documented inputs only (F-21, F-22, F-26):

```mermaid
sequenceDiagram
  participant M as Claude (main or subagent)
  participant CC as Claude Code
  participant CT as hook: change-tracker
  participant ER as hook: evidence-recorder
  participant SG as hook: stop-gate
  participant L as session ledger
  M->>CC: Edit / Write / NotebookEdit (code file)
  CC->>CT: PostToolUse {tool_name, tool_input.file_path}
  CT->>L: gen += 1 (if path matches evidence scope)
  M->>CC: Bash "pnpm test"
  alt exit 0
    CC->>ER: PostToolUse {tool_input.command, tool_response}
    ER->>L: record {gen, cmd, outcome: pass}
  else exit ≠ 0
    CC->>ER: PostToolUseFailure {error: "Exit code N ..."}
    ER->>L: record {gen, cmd, outcome: fail, exit: N}
  end
  M->>CC: final answer (turn ends)
  CC->>SG: Stop {stop_hook_active, last_assistant_message}
  SG->>L: verified at current gen?
  alt verified, or no code changed, or enforcement=off
    SG-->>CC: exit 0 (no output)
  else unverified and enforcement=advise
    SG-->>CC: {systemMessage: "codeneym: N edits since last passing check"} (user-visible, non-blocking)
  else unverified and enforcement=enforce and blocks < cap
    SG-->>CC: {decision: "block", reason: "Run <verify cmd> or record a waiver with a reason"}
  end
```

Rules:
- A *verification command* is any Bash/PowerShell command matching the project's configured
  `verify.commands` (exact or prefix match), or a built-in list of well-known runners when no
  config exists (`npm test`, `pnpm test`, `yarn test`, `pytest`, `go test`, `cargo test`,
  `dotnet test`, `mvn test`, `gradle test`, `make test`, `bun test`, `deno test`, ...). [R]
- **Change generation** (`gen`) increases on each successful edit tool call to a file inside the
  evidence scope (default: all files except `**/*.md`, `docs/**`, and paths in
  `evidence.ignore`). [R]
- **Verified** means a `pass` record exists whose `gen` equals the current `gen`.
- **Waivers:** Claude may record `ledger waive --reason "<why>"` via the CLI when verification
  isn't possible (no test suite, needs hardware). The next Stop shows the waiver to the user
  (`systemMessage`). Waivers are never silent.
- **Loop safety:** enforce mode blocks at most `stopGate.maxBlocks` (default 2) times per
  generation. It respects `stop_hook_active` and Claude Code's own 8-continuation cap (F-21).
- **Subagents:** plugin hooks fire inside subagents, and `agent_id`/`agent_type` are present
  ([V-today] hooks#common-input-fields). Ledger records keep `agent_type` for attribution. The
  Stop gate runs only for the main thread's Stop. SubagentStop is not gated in v1 (R-07).

### 3.3 Guard decision path

```mermaid
sequenceDiagram
  participant M as Claude
  participant CC as Claude Code
  participant BG as guard: bash-guard
  participant P as Permission engine
  M->>CC: Bash "git push --force origin main"
  CC->>BG: PreToolUse {tool_name: Bash, tool_input.command}
  BG->>BG: tokenize → classify (destructive? protected branch? remote pipe-to-shell?)
  alt high risk and mode=deny
    BG-->>CC: permissionDecision "deny" + reason
  else risky
    BG-->>CC: permissionDecision "ask" + reason (user sees why)
  else benign / unknown
    BG-->>CC: exit 0, no output (defer to normal permissions)
  end
  CC->>P: (if not denied) normal rules, mode, classifier
```

A guard **never returns `allow`** (ADR-013): a hook allow can't override deny/ask rules anyway,
and auto mode ignores some hook allows (F-18, F-23). The guard can only add friction.

### 3.4 Review flow (standard and full tracks)

```mermaid
sequenceDiagram
  participant Main as Main thread (review skill)
  participant CLI as codeneym CLI
  participant R as codeneym:reviewer (read-only)
  participant WF as review-lenses workflow (optional)
  Main->>CLI: review-package --base <ref> --head HEAD --work <id>
  CLI-->>Main: .codeneym/run/<id>/review-<n>.md (log, stat, diff -U10, contract excerpt)
  alt full track and Workflow available
    Main->>WF: run lenses [correctness, security, tests, maintainability]
    WF->>R: parallel agent() per lens
    WF-->>Main: merged findings
  else
    Main->>R: Agent(codeneym:reviewer, "read review-<n>.md + decisions.md")
    R-->>Main: findings (concrete case each), Verdict, Not checked
  end
  Main->>Main: judge each finding: real / false positive (with case) / intended
  Main->>CLI: decisions add ... (rejected findings with reason)
  Main->>Main: fix (bounded rounds), re-run verification, re-review scoped diff
```

## 4. State and data model

| Store | Location | Owner (writer) | Readers | Lifetime | Committed? |
|---|---|---|---|---|---|
| Session ledger | `${CLAUDE_PLUGIN_DATA}/sessions/<session_id>.json` | core hooks, CLI (`ledger waive`) | stop-gate, session-digest, `status`, `verify` skill via CLI | Pruned after 30 days (configurable) | No (outside repo) |
| Run workspace | `<repo>/.codeneym/run/<work-id>/` | CLI (`workspace`, `brief`, `review-package`, `decisions`) and Claude | skills, agents (they read files) | Until `release`/cleanup, or user deletes | No (`.codeneym/.gitignore` ignores `run/`) |
| Project config | `<repo>/.codeneym/config.json` | `setup` command (with approval); humans | hooks, CLI, skills | Persistent | **Yes** (team-shared) |
| User config | Plugin `userConfig` values (`pluginConfigs` in user settings) | Claude Code `/plugin` dialog | hooks (as `CLAUDE_PLUGIN_OPTION_<KEY>`), skills (substituted) | Persistent | No |
| Lifecycle artifacts | `docs/specs/`, `docs/plans/`, `docs/adr/` (paths configurable) | Claude via skills, with user review | humans, skills, agents | Persistent | Yes |
| Debug log (opt-in) | `${CLAUDE_PLUGIN_DATA}/logs/*.jsonl` | hooks, CLI | `doctor` | Rotated, size-capped | No |

Why the split (ADR-008):
- Hook state must not live in the plugin root: it changes on every update (F-03).
- `${CLAUDE_PLUGIN_DATA}` isn't in the Bash tool's environment (F-03). Skills get the substituted
  absolute path in their text ([V] skills: substituted in plugin skills), so they pass it to the
  CLI as `--data-dir`.
- Run artifacts sit inside the repo so read-only agents can read them with `Read`/`Grep` without
  extra directory grants. `.codeneym/` is an ordinary path, not a protected one; `.git/`,
  `.claude/` settings and similar are protected paths that prompt or go to the classifier ([V]
  permission-modes#protected-paths).

### 4.1 Session ledger schema (v1) [R]

```json
{
  "schema": "codeneym.ledger/1",
  "sessionId": "abc123",
  "cwd": "/abs/project",
  "gen": 7,
  "lastEdit": { "gen": 7, "path": "src/a.ts", "agentType": null, "at": "2026-12-15T10:00:00Z" },
  "records": [
    { "kind": "verify", "gen": 7, "cmd": "pnpm test", "outcome": "pass", "exit": 0,
      "durationMs": 4187, "agentType": "codeneym:verifier", "at": "..." },
    { "kind": "waiver", "gen": 5, "reason": "no test runner for shell scripts", "at": "..." }
  ],
  "stopGate": { "gen": 7, "blocks": 0 }
}
```

Writes are atomic (temp file + rename) with a per-session lock file to tolerate parallel hook
processes (hooks for one event run in parallel, [V] hooks). Records keep the command text with
secrets redacted (SECURITY_ARCHITECTURE §5).

### 4.2 Project config schema (v1) [R]

```json
{
  "$schema": "https://<pages>/codeneym/config.schema.json",
  "version": 1,
  "verify": { "commands": ["pnpm test", "pnpm lint"], "required": "any" },
  "enforcement": { "floor": "advise" },
  "evidence": { "ignore": ["docs/**", "**/*.md"] },
  "tracks": { "minimum": [{ "paths": ["src/billing/**"], "track": "full" }] },
  "paths": { "specs": "docs/specs", "plans": "docs/plans", "adr": "docs/adr" },
  "guard": { "protectedBranches": ["main", "master", "release/*"], "destructive": "ask" }
}
```

**Precedence (tighten-only, ADR-007):** effective enforcement = the stricter of the user's
`userConfig.enforcement` and the project's `enforcement.floor`. A repository can raise strictness
but never lower it below what the user chose. This matters because repository content is
untrusted (SECURITY_ARCHITECTURE T-03). Guard settings follow the same rule: a project can make
`destructive` stricter (`ask` → `deny`) but can't turn it off.

## 5. Capability classification (summary)

The full mapping is in [CAPABILITY_IMPLEMENTATION_MATRIX.md](CAPABILITY_IMPLEMENTATION_MATRIX.md).
Categories:

| Category | Examples in codeneym |
|---|---|
| **Native plugin capability** (implemented by codeneym) | Skills, agents, hooks, workflow, `userConfig`, marketplace |
| **Host capability used by the plugin** (not implemented by codeneym) | Permission engine and modes, auto-mode classifier, built-in tools, Explore agent, plan mode, worktrees, compaction, bundled `/code-review`, `/security-review` |
| **MCP-based integration** | None shipped. Users' own MCP servers (GitHub, trackers, browser) are used when present |
| **External service / backend** | None required. CI/CD and Git hosting belong to the user |
| **Custom script / local automation** | Bundled Node CLI, hook scripts |
| **Development-time tooling** | Build, checks, unit, contract and eval suites, release scripts |
| **Unsupported / insufficiently documented** | Plugin-shipped settings, status line, keybindings (F-30); mod API specifics (F-28) |

## 6. Degradation matrix

| Condition | Effect | What still works | Detection |
|---|---|---|---|
| `node` not on PATH (G-07) | Hook spawn fails, non-blocking (F-20) | All skills and agents; evidence becomes self-reported | `doctor`; skills see "ledger unavailable" from the CLI |
| `allowManagedHooksOnly` and the plugin isn't force-enabled | Plugin hooks don't run (F-25) | Skills, agents, workflow, CLI | `doctor` (no session ledger written) |
| `disableAllHooks` | As above, plus guard off | As above | `doctor` |
| `strictPluginOnlyCustomization` | Plugins become the only customisation channel | Everything (codeneym *is* a plugin) | n/a |
| `managed-mcp.json` | No effect (no MCP shipped) | Everything | n/a |
| Mods blocked | No effect (no mods) | Everything | n/a |
| `allowManagedPermissionRulesOnly` | `allowed-tools` in skills ignored (F-12) | Skills still work; more prompts | n/a (by design, never relied on) |
| Workflows unavailable / `Workflow` denied | No parallel lenses | Sequential review via reviewer agent | review skill falls back |
| Desktop WSL session | Plugins not loaded (F-31) | Nothing (host limitation) | Documented |
| claude.ai Projects / Claude Tag | Repo hooks don't run; plugin availability per host | Skills enabled on the account | Documented |
| Desktop SSH | Plugin hooks may be omitted (F-31) | Skills, agents | `doctor` |
| Cloud sessions | Plugins enabled on claude.ai load | Skills; hooks per host rules | Documented [U] R-10 |

## 7. Interaction contracts between components

| From → To | Contract | Format |
|---|---|---|
| Skill → CLI | `node "${CLAUDE_PLUGIN_ROOT}/dist/cli.mjs" <cmd> --data-dir "${CLAUDE_PLUGIN_DATA}" ...` (paths substituted in skill text) | argv in; JSON on stdout (`--json`) or human text; exit 0/1/2 |
| Skill → Agent | Agent tool with `subagent_type: "codeneym:<agent>"` and a prompt naming input files | Files in `.codeneym/run/<id>/`; agent returns a fixed report format |
| Agent → Main | Report template (status line + sections) | Markdown with fixed headings; full report written to file when long |
| Hook ↔ Claude Code | Documented hook JSON I/O | stdin JSON; stdout JSON or exit codes |
| Hook → Ledger | Atomic JSON write | `codeneym.ledger/1` |
| CLI ↔ Ledger | Same library as hooks | same |
| Workflow → Agents | `agent()` calls with lens prompts; returns merged findings | Workflow script API (F-16) |

## 8. Cross-cutting concerns

- **Context budget:** listing budget for codeneym's model-invocable descriptions is ≤ 2,400
  characters in total; the SessionStart digest is ≤ 600 tokens; each SKILL.md is ≤ 5,000 tokens,
  with critical rules in the first 1,500, because after compaction only each skill's first 5,000
  tokens are re-attached ([V-today] skills). Enforced by the `check-context` build step.
- **Performance:** hooks start Node with a single bundled file and no network. Target p95 ≤
  150 ms. Each hook has a self-imposed timeout below the configured hook `timeout`.
- **Error handling:** every hook catches all errors, logs them (if logging is enabled), and exits
  0 with no output (fail-open), except where the user opted into fail-closed guard behaviour
  (`onFailure: "block"`, F-20). Error codes use the `CN_<AREA>_<REASON>` format for searchability.
- **Observability:** an opt-in local JSONL debug log; `doctor` summarises it. No network
  telemetry (P7, F-36).
- **Versioning:** each plugin has its own semver and `engines.claude-code` floor `>=2.1.346` (the
  version the design was verified against, G-02). The ledger and config schemas are versioned
  independently.
- **Security:** see [SECURITY_ARCHITECTURE.md](SECURITY_ARCHITECTURE.md). Key rules: no network;
  no secrets in the ledger; repository config can only tighten; untrusted repo text is never
  executed by hooks.

## 9. Architecture validation against Stage 1 (selected checks)

| Design element | Stage 1 evidence | Status |
|---|---|---|
| Skills as commands, no `commands/` dir | F-08 | [V] |
| Command-only skills cost no listing context | skills "Control who invokes a skill" table | [V-today] |
| Agents' safety via `tools` allowlist only | F-14 (plugin agents ignore `hooks`/`mcpServers`/`permissionMode`) | [V] |
| Exec-form Node hooks cross-platform | F-19 | [V-today] |
| Stop gate with block + reason | F-21 | [V-today] |
| Pass/fail capture via PostToolUse / PostToolUseFailure | F-22 | [V-today] |
| Hooks fire in subagents with agent attribution | hooks#common-input-fields | [V-today] |
| Guard ask/deny only | F-18, F-23 | [V] |
| `${CLAUDE_PLUGIN_ROOT}`/`${CLAUDE_PLUGIN_DATA}` substituted in skill and agent text | skills "Available string substitutions"; manifest-reference | [V-today] |
| Workflow component with fallback | F-16 | [V] |
| No plugin-shipped settings | F-30 | [V] absence |
| Node availability | G-07 | [U] R-01 |
