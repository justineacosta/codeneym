# codeneym: Architecture

> Stage 2 design deliverable 3 of 9. Status: **draft for approval**. Date: 2026-12-14.
> Doc references are paths under https://code.claude.com/docs/en/ (verified live 2026-12-14).
> Stage 1 sections are cited as "R-A.x" (research synthesis) and "Arch-A.x" (Stage 1
> architecture document).
> **Refined 2026-12-14** after the reference review of obra/superpowers and
> DietrichGebert/ponytail (REFERENCE_PROJECTS_REVIEW.md). Changes are marked *(ref review)*.
> Every component is listed in COMPONENT_CATALOG.md.

## 1. High-level system architecture

```mermaid
flowchart TB
  subgraph Dev["Developer machine"]
    CC["Claude Code<br/>(CLI / IDE / Desktop)"]
    subgraph Suite["codeneym plugin suite (installed from our marketplace)"]
      CORE["codeneym-core"]
      GUARD["codeneym-guard"]
      FLOW["codeneym-flow (lifecycle)"]
      AGENTS["codeneym-agents"]
      DEVP["codeneym-dev"]
      GIT["codeneym-git"]
      OBS["codeneym-observe"]
      INT["codeneym-integrations"]
      UI["codeneym-ui (mod, optional)"]
      TEAMP["codeneym-team (Phase 3)"]
    end
    MCPL["Local MCP servers (stdio)<br/>memory · repo · connect"]
    DATA[("~/.local/share/codeneym<br/>audit · memory · metrics (survives uninstall)")]
    CFG[("~/.config/codeneym<br/>policy · profiles · effective-policy cache")]
    CLI["codeneym CLI<br/>setup · doctor · policy · audit"]
    RUN["codeneym runner<br/>(Agent SDK, local mode)"]
  end
  subgraph CI["CI / cloud"]
    GHA["GitHub Actions<br/>claude-code-action + runner"]
    CLOUD["Claude Code cloud sessions<br/>(claude.ai-enabled plugins only)"]
  end
  subgraph Team["Team / SaaS (Phase 3+)"]
    API["codeneym server<br/>REST API + remote MCP (HTTP)"]
    DB[("PostgreSQL")]
    DASH["Dashboard (React)"]
  end
  EXT["Third-party APIs<br/>(allowlisted hosts)"]
  ANTH["Claude API / providers<br/>(user's own credentials)"]

  CC --> Suite
  Suite --> MCPL
  Suite --> DATA
  Suite --> CFG
  CC <-->|model calls, user auth| ANTH
  CLI --> CFG & DATA
  RUN -->|Agent SDK, plugins option| CC
  MCPL --> EXT
  TEAMP -->|Streamable HTTP MCP, OAuth| API
  GHA --> RUN
  CLOUD -->|HTTP MCP only| API
  API --> DB
  DASH --> API
  CLI -->|scoped token| API
```

**Key properties**
- Everything above the dashed "Team / SaaS" boundary works **without any server** (personal mode).
- Claude credentials never leave Claude Code or the runner's host. Our backend never sees them.
- Each plugin is installable on its own. `dependencies` declares hard requirements;
  `optionalDependencies` is documented only in the changelog (v2.1.331), not in
  `plugins/manifest-reference` or `plugins/dependencies`, so P0 verifies it. Fallback: `setup` and
  `doctor` recommend the soft dependencies instead.

## 2. Component architecture

### 2.1 The plugin suite

COMPONENT_CATALOG.md is the authoritative per-component list. Summary:

| Plugin | Responsibility | Main components | Hard deps |
|---|---|---|---|
| **codeneym-core** | Activation (router + modes), memory, context, setup, diagnostics | Skills `mode`, `remember`, `recall`, `handoff`, `context-budget`, `setup`, `doctor`. Hooks SessionStart, **SubagentStart** *(ref review)*, PreCompact, PostCompact, InstructionsLoaded. MCP `memory`. Output style | none |
| **codeneym-guard** | Enforcement: policy, secrets, injection defence, audit. **Standalone**, so orgs can force-enable it alone | 11 hooks (PreToolUse with `onFailure:"block"`, PostToolUse, PreSkillShellCommand, …); skills `explain-block`, `policy`, `audit-log` | none |
| **codeneym-flow** *(ref review)* | Development lifecycle: brainstorm → write-plan → worktree → build (subagent-driven + ledger) → tdd / debug → verify → review → finish | 12 skills; hooks PostToolUse (change tracking) + Stop (**verify gate**); briefs from `packages/prompts/briefs` | core, agents |
| **codeneym-agents** | Agent definitions, dynamic workflows, delegation | 14 agents (incl. new `plan-checker`, `task-reviewer`, `final-reviewer`, `pr-reviewer`); 6 workflows; skills `delegate` (bg), `orchestrate`, `team-up`; team gate hooks | core |
| **codeneym-dev** | Lean engineering discipline + code work | Skills `lean` (bg), `scaffold`, `refactor`, `test`, `review`, `audit`, `debt`, `document`, `explain`, `perf`, `troubleshoot`; MCP `repo`; monitor `test-watch` | core |
| **codeneym-git** | Git, PRs, **task-to-PR** *(ref review)*, releases, CI | Skills `commit`, `branch`, `pr`, `review-pr`, `task-to-pr`, `release`, `changelog`, `ci-setup`, `ci-fix`, `resolve-conflicts`; monitor `ci-status` | core, dev, agents, flow |
| **codeneym-observe** | Metrics, usage, **local board** *(ref review)*, status line | Async metrics hooks; skills `usage`, `board`, `statusline-setup`, `telemetry-setup` | core |
| **codeneym-integrations** | External APIs and services | MCP `connect`, channel `notify` (flagged), `network.hosts`; skills `integrate`, `connector-new` | guard |
| **codeneym-ui** (mod, optional) | **Band** *(ref review)*, panes, in-process tighten-only `tool.check`, model routing | Mod `register(on)`: `tool.check`, `agent.spawn`, `turn.complete`, `ui.render` (AbovePrompt band) | guard, observe |
| **codeneym-team** (P3) | Team backend client | MCP `team` (HTTP, OAuth); SessionStart/SessionEnd hooks; skills `team-status`, `share-memory` | guard |

**Why this split:** each plugin is one coherent responsibility, one blast radius and one adoption
decision. Guard is standalone so organisations can force-enable it alone through managed
`enabledPlugins`. Flow is separate from dev because the lifecycle (process) and code work
(craft) are adopted at different speeds. UI is separate because the mods guard and policy can
block it (`plugins/mods/admin`).

### 2.2 Shared packages (compiled into each bundle that uses them)

| Package | Responsibility |
|---|---|
| `@codeneym/shared` | Types, Zod schemas for hook I/O and our config, `CodeneymError`, ids, clock |
| `@codeneym/hook-kit` | Read hook stdin JSON → validated event → handler → documented JSON output and exit code; timeouts; fail-mode wrapper |
| `@codeneym/policy` | Pure policy engine: rule parsing, matching (tool, path, command AST, host, MCP), decision (`deny` / `ask` / no decision), explanations |
| `@codeneym/secrets` | Secret detectors (pattern + entropy + known-prefix), redaction, safe env filtering |
| `@codeneym/injection` | Prompt-injection heuristics on untrusted content; provenance tagging |
| `@codeneym/audit` | Append-only NDJSON audit writer (hash-chained), rotation, spool and upload |
| `@codeneym/mcp-kit` | MCP SDK v2 server scaffolding: annotations, `_meta`, structured errors, limits, audit |
| `@codeneym/config` | Loads and merges user, project and team config (tighten-only merge rules) |
| `@codeneym/telemetry` | pino logger factory, OTel setup, metric names |
| `@codeneym/prompts` *(ref review)* | Single-source prompt assets: router, modes, lean ladder, finding format, task briefs (generated into hooks and skills; drift-checked) |
| `@codeneym/connectors` | Connector spec format and runtime for `connect` (HTTP client, auth, retries, rate limits) |

### 2.3 Applications

| App | Responsibility |
|---|---|
| `apps/cli` (`codeneym`) | `setup`, `doctor`, `policy` (lint, test, explain), `audit` (query, verify chain, export), `statusline install`, `marketplace build/validate`, `runner` subcommands, `login` (team backend) |
| `apps/runner` | Agent SDK orchestration: job specs (YAML) → `query()` sessions with our plugins, policy-backed `canUseTool`, hooks, budgets, session store; modes: local, CI, container |
| `apps/server` (private `codeneym-cloud` repo) | Hono REST API + Streamable HTTP MCP endpoint; orgs, users, policies, audit ingest, shared memory, runner job records |
| `apps/dashboard` (private `codeneym-cloud` repo) | React SPA: audit explorer, policy editor, runs, usage, onboarding |

## 3. Plugin loading and execution architecture

```mermaid
sequenceDiagram
  participant U as User
  participant CC as Claude Code
  participant MK as Our marketplace (git)
  participant P as Plugin cache (CLAUDE_PLUGIN_ROOT)
  participant D as CLAUDE_PLUGIN_DATA
  U->>CC: /plugin marketplace add org/codeneym-marketplace
  U->>CC: /plugin install codeneym-core@codeneym (+ deps resolved)
  CC->>MK: fetch marketplace.json (relative-path source ./codeneym-core, version from plugin.json)
  CC->>P: copy plugin version dir (bundled JS, no npm install needed)
  CC->>U: userConfig dialog (memory scope, budget...)
  Note over CC: Session start
  CC->>P: load skills (names + descriptions only), agents, hooks, output styles, workflows
  CC->>P: spawn stdio MCP servers (node dist/mcp/memory.mjs) with CLAUDE_PLUGIN_DATA env
  CC->>P: run SessionStart hooks (exec form: node dist/hooks/session-start.mjs)
  P->>D: read/write state, logs, audit spool
  P-->>CC: additionalContext (≤ budget)
```

**Rules applied**
1. **Bundled runtime.** Every executable entry is a single ESM file under `dist/`, invoked in
   **exec form** (`"command": "node", "args": ["${CLAUDE_PLUGIN_ROOT}/dist/hooks/guard.mjs"]`), so
   no shell parsing and `${user_config.*}` substitution is allowed (`hooks#exec-form-and-shell-form`).
2. **No top-level `bin/`.** That keeps plugins installable on claude.ai and Cowork
   (`plugins/manifest-reference#standard-layout`). User-facing commands come through skills or
   the separate `codeneym` CLI.
3. **Durable shared state outside the plugin.** Audit, memory and metrics live in
   `~/.local/share/codeneym/` (`$XDG_DATA_HOME`; `%LOCALAPPDATA%\codeneym` on Windows), and
   config plus the effective-policy cache in `~/.config/codeneym/`. Claude Code **deletes
   `${CLAUDE_PLUGIN_DATA}` when a plugin is uninstalled** unless `--keep-data` is used
   (`plugins/manifest-reference`, `plugins/cli-reference`), so it holds only disposable
   per-plugin caches and logs. `${CLAUDE_PLUGIN_ROOT}` changes on update.
4. **Version always set** in `plugin.json` and bumped per release. `engines.claude-code` is
   `>=2.1.346`.
5. **Lazy everything.** Skill bodies load on use; monitors start `on-skill-invoke`; MCP tools stay
   deferred by tool search, except the 2–3 core memory tools that justify
   `anthropic/alwaysLoad` (decided by eval data, TD-014).
6. **Reload-safe.** Components avoid cache-breaking changes. MCP server sets are fixed per plugin
   version, so `/reload-plugins` rarely needs `--force` (`prompt-caching`).

## 4. Agent orchestration architecture

Four documented execution tiers. The `delegate` and `orchestrate` skills teach Claude when to
use each.

| Tier | Mechanism | Use for | Limits (docs) |
|---|---|---|---|
| 1. Inline | Main conversation + skills | Small tasks, conversation with the user | Context window |
| 2. Subagents | `Agent` tool with our `agents/*.md` | Focused isolated work: review, test, research | Depth 3, ~20 concurrent; plugin agents ignore `hooks` / `mcpServers` / `permissionMode` (`sub-agents`) |
| 3. Dynamic workflows | `Workflow` tool running our `workflows/*.js` (`agent()`, `parallel()`, `pipeline()`, `phase()`) | Deterministic multi-agent pipelines (feature, review fan-out, release audit) | 16 concurrent agents, 1,000 per run, no imports or nondeterminism (`workflows`) |
| 4. Headless runner | Agent SDK `query()` in `apps/runner` | Out-of-session jobs: CI, schedules, multi-repo, long-running | User's own credentials; budget caps (`maxBudgetUsd`) |
| (opt-in) Agent teams | Teammates with shared tasks | Exploratory parallel collaboration | **Experimental**; `CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=1` |

```mermaid
flowchart LR
  REQ["User request"] --> ORCH{"orchestrate skill<br/>classify task"}
  ORCH -->|small| INLINE["Inline + skills"]
  ORCH -->|isolated subtask| SUB["Subagent<br/>(reviewer, tester...)"]
  ORCH -->|multi-step pipeline| WF["Workflow script<br/>feature.js"]
  ORCH -->|long / scheduled / CI| RUNNER["codeneym runner job"]
  WF --> PH1["phase: plan<br/>architect"] --> PH2["phase: implement<br/>parallel implementers"] --> PH3["phase: verify<br/>test-engineer + reviewer + security-auditor"] --> PH4["phase: report"]
  SUB & WF & RUNNER --> GUARDX["guard hooks apply to every tool call<br/>(hooks fire inside subagents)"]
```

**The feature workflow, step by step**
1. `/codeneym-agents:feature "<goal>"` runs the Workflow tool. A `Workflow(feature)` permission
   rule or user approval is required in `-p` and SDK runs.
2. `phase("plan")`: `agent("architect")` returns a structured plan (`schema` option) with a task
   list and file ownership.
3. `phase("implement")`: `parallel()` across tasks with disjoint file ownership (so no write
   conflicts); each `agent("implementer")` gets one task.
4. `phase("verify")`: `parallel(test-engineer, reviewer, security-auditor)`. Findings are merged.
5. `phase("fix")`: at most 2 loops of implementer on findings above the threshold.
6. `phase("report")`: summary, changed files, and remaining risks back to the main conversation.
7. Guard hooks apply to every tool call in every agent; `SubagentStop` hooks audit each agent.

**Model routing:** agent frontmatter `model` and `effort` (for example, `haiku` for the
researcher and `opus` for the architect), always subject to the org's `availableModels`. The
optional mod refines routing with `agent.spawn`.

## 4a. Activation: router, modes, subagent propagation *(ref review)*

```mermaid
flowchart LR
  SRC["packages/prompts<br/>router.md · modes/*.md · lean.md"] -->|build| HK["core hooks bundle"]
  CFGM[("mode: ~/.config/codeneym (user)<br/>.codeneym/config.json (project)")] --> HK
  HK -->|SessionStart additionalContext| MAIN["Main thread"]
  HK -->|SubagentStart additionalContext| SUBS["Every subagent"]
  MODECMD["/codeneym-core:mode strict"] --> CFGM
```

- **Router** (≤ 300 tokens): "before acting, check for a codeneym skill"; a situation → skill
  table (build something → `flow:brainstorm`; bug → `flow:debug`; done? → `flow:verify`; review
  → `dev:review`); the mode's rules in one paragraph.
- **Matching plugin agents:** `agent_type` for plugin agents is plugin-scoped (for example
  `codeneym-agents:reviewer`), so scoping rules use anchored patterns such as
  `^codeneym-agents:(reviewer|task-reviewer|final-reviewer|pr-reviewer)$` (`hooks#subagentstart`).
  Built-in agents (`Explore`, `Plan`, `general-purpose`) are matched by their bare names.
- **Why SubagentStart:** SessionStart context reaches only the main thread. SubagentStart is the
  documented way to add context to a subagent (`hooks#subagentstart`). Injection is scoped by
  `agent_type`: read-only reviewers get the review format; implementers get lean + test rules.
- **Modes** (`off`, `lite`, `standard` default, `strict`) are resolved project > user. They
  change the router text, lean strictness, the test rule and the verify gate. **Modes never
  change guard's security profile.**

| Mode | Lean ladder | Test rule | Verify gate (Stop hook) | Build default |
|---|---|---|---|---|
| off | not injected | none | off | n/a |
| lite | suggest the smaller option | tests on request | off | inline |
| standard | apply | test-first for risky logic (branch, loop, parser, money, security, bug fix) | on for risky changes | subagent-driven |
| strict | apply + challenge unneeded scope | full red-green-refactor TDD | always on | subagent-driven + per-task TDD check |

## 4b. Development lifecycle (codeneym-flow) *(ref review)*

```mermaid
flowchart TB
  B["flow:brainstorm<br/>intent → approaches → design doc → builder check"] --> P["flow:write-plan<br/>tasks · paths · verification · file ownership"]
  P --> W["flow:worktree<br/>isolated branch, clean test baseline"]
  W --> PF["plan-checker pre-flight"]
  PF --> BLD{"flow:build"}
  BLD -->|per task| IMP["implementer (fresh)"] --> TR["task-reviewer<br/>spec + quality"]
  TR -->|issues| FX["fix loop (cap 3)"] --> TR
  TR -->|approved| LED[("execution ledger<br/>.codeneym/runs/&lt;plan&gt;/progress.md")]
  LED -->|more tasks| IMP
  LED -->|done| FR["final-reviewer (whole branch)"]
  FR --> V["flow:verify (evidence)"] --> FIN["flow:finish<br/>merge / PR / keep / discard"]
```

1. **Execution ledger.** `flow:build` writes `.codeneym/runs/<plan-id>/progress.md` (git-ignored):
   tasks done (with commit SHAs), rulings, deferred minors. After compaction, PostCompact
   re-injects a pointer and the ledger and `git log` are trusted over memory. This prevents
   re-executing finished tasks, the costliest failure superpowers observed.
2. **Rulings, not stalls.** During `build`, ambiguities are decided and logged as
   `Ruling: <decision>, <why>, <cost if wrong>`. The run stops only for destructive,
   security-sensitive, outward-facing (push, merge, publish) or unsalvageable situations, the
   same set guard turns into `ask`.
3. **Caps.** Fix loop ≤ 3 rounds per task; a task parked at the cap is reported, not retried
   forever.
4. **Verify gate.** The flow PostToolUse hook tracks "code changed since the last passing check".
   Check commands are recognised by flow's own detector (package scripts, Makefile/justfile targets,
   common runners), so flow doesn't depend on dev; it uses `repo.tests` when dev is installed.
   **"Risky" (standard mode) is a deterministic heuristic:** the diff of a source file adds or
   changes a branch or loop token for its language, or the file matches sensitive globs (auth,
   payment, crypto, parser, migration, security; configurable), or the active plan task is
   labelled `bugfix`. Docs and config-only changes never count. False positives are accepted; the
   gate blocks at most once per stop. The Stop hook blocks once with a
   reason when the mode requires verification and none happened, and it respects
   `CLAUDE_CODE_STOP_HOOK_BLOCK_CAP`.
5. **Handing off to user-only commands.** Auto skills never invoke a user-only skill (Claude
   can't; `skills` docs). They end with the exact command for the user to type (for example
   "run `/codeneym-git:pr` to open the PR"). They don't duplicate its side effects.
6. **Briefs, not history.** Implementers and reviewers get a generated task brief (task text,
   spec excerpt, file ownership, constraints, verification command) from
   `packages/prompts/briefs`, never the conversation, so their context stays clean.

## 4c. Task-to-PR loop (codeneym-git) *(ref review)*

1. User runs `/codeneym-git:task-to-pr <ticket|text|PR link>`. The skill restates the task and
   plan, **lists outward actions** (push, open PR, post reviews, reply to and resolve threads),
   and waits for the user's go. That approval is recorded in the ledger.
2. Worktree + branch (`flow:worktree`), implementation (`flow:build --inline` for small tasks,
   subagent-driven otherwise), tests, commit, push, `gh pr create`.
3. Round N (≤ 10, configurable): a **fresh** `pr-reviewer` (no conversation context) applies the
   shared finding format and posts **one** GitHub review with inline comments.
4. The main thread collects all unresolved threads (from every author) and judges each one:
   fixed, false positive with a concrete case, or intended. Rejected findings go into a
   decisions list passed to the next reviewer.
5. It answers every thread, resolves bot threads and fixed ones, and leaves rejected *human*
   threads open.
6. It stops when a round finds nothing, or at the cap with a report. **Never merges.** Guard still
   asks on force-push, and the skill uses normal commits only.

## 5. MCP communication architecture

```mermaid
flowchart LR
  subgraph CCx["Claude Code process"]
    MCPC["MCP client (native)"]
  end
  subgraph Local["Local stdio servers (plugin-bundled)"]
    MEM["memory<br/>tools: remember, recall, search, forget, list<br/>resources: memory://project/*"]
    REPO["repo<br/>tools: map, packages, tests, coverage, symbols"]
    CON["connect<br/>tools: <connector>.<operation>"]
  end
  subgraph Remote["Remote (Phase 3)"]
    TEAMS["team (Streamable HTTP, OAuth 2.1)<br/>tools: team_memory_search, policy_get, audit_query"]
  end
  MCPC <-->|stdio JSON-RPC| MEM & REPO & CON
  MCPC <-->|HTTPS| TEAMS
  CON -->|HTTPS, allowlisted hosts| EXTAPI["Third-party APIs"]
  RUNNERC["runner (Agent SDK)"] -->|mcpServers option| MEM
  CLIC["codeneym CLI<br/>mcp probe (MCP client SDK v2)"] --> MEM & REPO & CON & TEAMS
```

- **Naming:** tools appear as `mcp__plugin_<plugin>_<server>__<tool>`
  (`mcp#plugin-provided-mcp-servers`). Every guard and permission rule targets these exact names.
  Full names stay ≤ 128 characters, enforced by a build-time check (`errors`).
- **Schemas:** Zod → JSON Schema draft 2020-12, validated with Ajv at build time, since an invalid
  schema silently drops the tool.
- **Annotations:** each tool declares `readOnlyHint` / `idempotentHint` / `destructiveHint`. These
  allow parallel calls and retries (Stage 1 R-A.5).
- **Output limits:** results are paginated and summarised. `anthropic/maxResultSizeChars` is
  raised only for `repo.map` (capped at 200k).
- **MCP client roles:** the runner passes servers to the SDK; the CLI's `mcp probe` uses the v2
  client for health checks and protocol tests; the mod can call tools through `$.mcp.call`.
- **Cloud surfaces:** stdio servers don't run on claude.ai. The `team` server is HTTP, so it
  works in cloud sessions when the plugin is enabled on the claude.ai account. Local-only plugins
  degrade cleanly (skills still load).

## 6. Tool execution architecture (control pipeline)

Applied on top of Claude Code's documented order (Stage 1 Arch-A.3):

```mermaid
sequenceDiagram
  participant M as Model
  participant CC as Claude Code
  participant MG as managed PreToolUse hooks (org)
  participant MOD as mod tool.call wrappers (if any)
  participant G as codeneym-guard PreToolUse (policy engine)
  participant TC as mod tool.check (codeneym-ui, if allowed)
  participant PR as Permission rules + mode + prompt/classifier
  participant T as Tool
  participant PG as codeneym-guard PostToolUse
  M->>CC: tool_use
  CC->>MG: PreToolUse (managed first)
  CC->>MOD: tool.call → next()
  CC->>G: PreToolUse {tool_name, tool_input, cwd, permission_mode...}
  G-->>CC: deny (exit 2 / permissionDecision:"deny") | ask (with reason) | no decision
  CC->>TC: tool.check (answers AFTER PreToolUse hooks)
  CC->>PR: deny → ask → mode → allow → prompt / auto classifier
  CC->>T: execute (Bash/PowerShell/Monitor sandboxed if the user enabled sandbox)
  T-->>CC: result
  CC->>PG: PostToolUse {tool_response}
  PG-->>CC: updatedToolOutput (redacted) · additionalContext (injection warning) · classifierContext
  CC-->>M: tool_result
```

**Guard decision rules**
1. Guard **never returns `allow`** in the `strict` and `standard` profiles. It only denies, asks,
   or abstains. Claude Code's own rules and prompts stay the authority (a hook `allow` can't
   override deny/ask anyway; `permissions#extend-permissions-with-hooks`).
2. `ask` is used for destructive or irreversible operations, so a human approves (§7 of
   SECURITY_ARCHITECTURE).
3. The policy engine is pure and deterministic, with no network on the hot path. Org policy is
   cached locally.
4. Hook handler failure: guard hooks use `onFailure: "block"` for PreToolUse on Bash, PowerShell,
   Write, Edit, NotebookEdit, WebFetch, REPL and `mcp__*` (fail closed). Read, Grep and Glob get a
   **separate** hook entry, limited to secret paths with `if` rules, that also uses
   `onFailure:"block"`. `onFailure` is fixed per hook entry, so a crashed handler can't pre-check
   anything. Advisory hooks fail open.
5. In **plan mode** and **auto mode** guard behaves the same: deny and ask are respected in every
   mode (`hooks`, `permission-modes`).
6. **Known limit: other mods.** A mod's `tool.check` answers *after* PreToolUse hooks. Without
   managed settings or a Team/Enterprise login, a user-installed mod **can approve calls a
   PreToolUse hook blocked** (`permissions#precedence-among-rules-hooks-and-mods`). Guard can't
   prevent this. `doctor` and the guard SessionStart check list installed third-party mods and
   warn; orgs close the gap with managed settings (built-in mods guard, `allowManagedModsOnly`).
   Our own `codeneym-ui` mod only ever tightens.

## 7. Skills and workflow architecture

- **Invocation classes** *(ref review)*: **auto** (description in context), **user**
  (`disable-model-invocation: true`, no description in context, so zero always-on cost) for every
  side-effecting or timing-sensitive command, and **bg** (`user-invocable: false`) for knowledge
  skills (`dev:lean`, `flow:parallel`, `agents:delegate`).
- **Size** *(ref review)*: compaction re-attaches only the first 5,000 tokens of each invoked
  skill, within a 25,000-token total (`skills`). So each `SKILL.md` is ≤ 5,000 tokens with its
  critical rules in the first 1,500; detail goes in `references/*.md`, read at the step that
  needs it.
- **Descriptions:** name + description + `when_to_use` ≤ 180 characters, situation first,
  tuned by `claude plugin eval`.
- **Fork heavy skills:** `context: fork` + `agent:` for `dev:review`, `dev:audit` and
  `git:review-pr`, to protect the main context.
- **Dynamic context:** `` !`cmd` `` only for read-only commands, gated by guard's
  `PreSkillShellCommand` hook.
- **Single-source prompts** *(ref review)*: router, modes, lean ladder, finding format and task
  briefs live once in `packages/prompts/` and are generated into hooks and skills; CI fails on
  drift.
- **Workflows** live in `codeneym-agents/workflows/*.js`, pure JS against the documented script
  API, with a `meta` export describing phases. Each has a dry-run mode (`args.dryRun`) for tests.
- **Context budget (tiered, CI-measured):**
  - Default install: skill listing ≤ 1,800 tokens, measured at about 1,550 (COMPONENT_CATALOG §2).
  - Full suite: ≤ 2,400 tokens.
  - SessionStart injection: ≤ 900 tokens in total (router 300 + memory brief 250 + codebase map
    350).
  - SubagentStart: ≤ 400 tokens.

## 8. Configuration architecture

```mermaid
flowchart TB
  CCSET["Claude Code settings<br/>(user/project/local/managed): permissions, sandbox, env, enabledPlugins"]
  UCFG["Plugin userConfig → pluginConfigs<br/>(user/managed scope; sensitive → credential store)"]
  USERP["~/.config/codeneym/config.json + policy.json<br/>(user)"]
  PROJP[".codeneym/policy.json in repo<br/>(project: tighten-only)"]
  TEAMPOL["Team policy from server<br/>(cached; tighten-only; signed)"]
  MERGE{"@codeneym/config merge<br/>deny/ask = union<br/>allow-lists = intersection<br/>limits = minimum"}
  USERP --> MERGE
  PROJP --> MERGE
  TEAMPOL --> MERGE
  UCFG --> MERGE
  MERGE --> EFF["Effective policy<br/>(cached in ~/.config/codeneym/cache, shared by guard, mod, runner, CLI)"]
  CCSET -. "independent, always authoritative" .- EFF
```

- **We never write Claude Code settings silently.** `codeneym setup` proposes changes (for
  example, enabling the sandbox, the status line, deny rules for secret files, and
  `extraKnownMarketplaces`), shows a diff, and writes only after explicit confirmation.
- **Project config can only tighten.** A malicious repo can't loosen your policy. Project policy
  is read only after Claude Code's workspace trust; our hooks don't run before trust anyway.
- **Team policy** is signed by the server (Ed25519) and verified before use. A stale cache keeps
  working for 72 h, then falls back to user policy plus a warning.
- **Schema-validated.** Every config file has a Zod schema and a published JSON Schema
  (`$schema`) for editor autocomplete.

## 9. Security architecture (summary)

See SECURITY_ARCHITECTURE.md. In short: Claude Code's permission system and sandbox are the base
layer; guard adds deterministic policy, secret and injection defences, and audit; the optional
mod adds in-process enforcement; managed settings let organisations lock the suite on.

## 10. Data flows

| Flow | Path | Stored where | Leaves the machine? |
|---|---|---|---|
| Tool-call audit | guard PreToolUse/PostToolUse → `@codeneym/audit` | `~/.local/share/codeneym/audit/*.ndjson` (hash-chained) | Only with codeneym-team + opt-in upload |
| Memory | `remember` tool / PreCompact hook → memory server | `~/.local/share/codeneym/memory/` (project-keyed) | Only `share-memory` to the team server (explicit) |
| Metrics | observe async hooks | `~/.local/share/codeneym/metrics/` | Optional OTLP to the user's collector |
| Policy | user/project files + team server | effective-policy cache | Pulled from the server only |
| Runner jobs | job YAML → Agent SDK → transcripts via session store | local dir or server (team) | Team mode only; prompt content excluded by default |
| Connector calls | `connect` → allowlisted host | none (logs metadata only) | Yes, to the configured third party |

**Content policy:** audit records store tool names, decisions, hashes, sizes and redacted
arguments. Raw prompt and transcript content is never stored by default
(`audit.captureContent: false`).

## 11. Error handling

- **One error model:** `CodeneymError { code: "CN_<AREA>_<REASON>", message, retryable,
  userAction?, cause? }`. A Zod-validated error catalogue is used by the CLI, MCP and server.
- **Hooks:** handler errors map to the documented outputs. Guard (fail-closed paths) blocks with
  an explanation and the error code. Advisory hooks exit 0 with nothing on stdout plus a log line.
  Every hook has an internal timeout below its configured hook `timeout`.
- **MCP tools:** errors return as tool results with `isError: true`, a code and a remediation
  hint. They never throw protocol errors for domain failures.
- **External calls:** p-retry with exponential backoff and jitter only for idempotent operations
  or 429/5xx; per-connector token-bucket rate limits; per-connector circuit breaker (open after
  5 consecutive failures, half-open after 60 s).
- **Runner:** job-level `maxBudgetUsd`, wall-clock timeout, and a structured result with SDK error
  codes (`authentication_failed`, `model_not_found`, …; `errors`).
- **Graceful degradation:**
  - Node missing → SessionStart warns once and guard fails closed for destructive tools.
  - **PATH broken during startup hooks** *(ref review; superpowers cites
    anthropics/claude-code#43127)* → startup context hooks fail open and silently retry on
    `resume`/next SessionStart; PreToolUse guard still fails closed. Spike S1 measures how
    often this happens on Windows/Git Bash.
  - Mods blocked → core behaviour unchanged.
  - Team server down → cached policy and a local audit spool.

## 12. Logging and observability

- **Logs:** pino JSON lines with `session_id`, `plugin`, `component`, `event`, `duration_ms`,
  `error.code`. Files are rotated in `${CLAUDE_PLUGIN_DATA}/logs/` (7 days / 50 MB) and never
  contain secrets (redaction serializer).
- **Metrics:** hook latency histograms, decision counts, MCP tool latency and error rate, skill
  invocations, workflow phases, runner cost.
- **Traces:** runner and server use OTel; the runner propagates `TRACEPARENT` into Claude Code.
  Hooks attach `session_id` for correlation with Claude Code's own OTel events (`plugin_loaded`,
  `hook_execution_*`; `monitoring-usage`).
- **Metric sources** *(ref review)*, all documented, with no transcript parsing:
  1. observe hooks (tool counts, durations, test outcomes);
  2. the status line script's stdin JSON (cost, context window, rate limits), when installed;
  3. the mod's `$.session.usage`, when mods are allowed.
- **Surfacing:**
  - the **band** above the prompt (mod; cost, tokens, agent time, tests passed after the last
    change, reuse)
  - the **local board** (`codeneym board`: a static page served on 127.0.0.1 with a random port
    and token, reading `~/.local/share/codeneym/metrics`)
  - the status line (opt-in)
  - `observe:usage`, and dashboard panels in team mode

## 13. Deployment architecture

```mermaid
flowchart TB
  subgraph Personal
    P1["Claude Code + suite + CLI"]
  end
  subgraph TeamSelfHost["Team (self-host)"]
    C1["docker compose: server + dashboard (static) + postgres"]
  end
  subgraph CIx["CI"]
    A1["GitHub Action: claude-code-action with plugin_marketplaces/plugins"]
    A2["runner container (GHCR) for scheduled/multi-repo jobs"]
  end
  subgraph SaaS["SaaS (Phase 5)"]
    S1["AWS ECS Fargate: server"] --> S2[("RDS Postgres")]
    S3["CloudFront: dashboard"]
  end
  P1 -->|optional| C1
  P1 -->|optional| S1
  A1 --> A2
  A2 -->|optional| C1
```

- **Marketplace hosting:** a GitHub repository `codeneym-marketplace` (release artifacts only;
  relative-path entries). Users get the versions on the marketplace's current ref; the
  `<plugin>--v<version>` tags serve dependency resolution. Organisations can mirror it and point managed
  `strictKnownMarketplaces` / `extraKnownMarketplaces` at their mirror.
- **Release pipeline:** changesets → build → `claude plugin validate` + tests + evals → tag
  `<plugin>--v<version>` → update marketplace → sign images → publish docs.
