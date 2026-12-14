# Claude Code: Architecture and Component Relationships

> Stage 1 research deliverable 3 of 5, compiled 2026-12-14 from the official documentation at
> https://code.claude.com/docs/en/ (228 English pages) and official external sources.
> Every statement is drawn from the research notes; the source URL appears inline or in the
> per-group relationship appendix (Part B). Diagrams are my synthesis of documented behaviour.
> Anything marked **Note** is an interpretation, not a documented fact.

Companion documents in this folder:
[Complete research](CLAUDE_CODE_COMPLETE_DOCUMENTATION_RESEARCH.md) ·
[Feature matrix](CLAUDE_CODE_FEATURE_COVERAGE_MATRIX.md) ·
[Glossary](CLAUDE_CODE_TECHNICAL_GLOSSARY.md) ·
[Coverage checklist](CLAUDE_CODE_DOCUMENTATION_COVERAGE.md)

---

## Part A: System architecture

### A.1 The layered model

Claude Code is one agent runtime (the *agentic loop*) exposed through many surfaces. The runtime
reads layered configuration, calls a model through one of several providers, and executes tools.
Almost every extension point attaches to one of five seams: **context** (what the model sees),
**tools** (what it can do), **control** (what is allowed and when), **interface** (what the
human sees) and **distribution** (how extensions arrive).

```mermaid
flowchart TB
  subgraph Surfaces["Surfaces (clients)"]
    CLI[Terminal CLI]
    IDE["VS Code / JetBrains extensions"]
    DESK["Desktop app: Code tab, Cowork"]
    WEB["Web / cloud sessions, claude.ai Projects"]
    RC["Remote Control / mobile"]
    SLACK[Claude Tag in Slack]
    CI["GitHub Actions / GitLab / headless -p"]
    SDK["Agent SDK: TypeScript / Python"]
  end

  subgraph Runtime["Agent runtime (the agentic loop)"]
    LOOP["Loop: prompt → model → tool calls → results → model"]
    CTX["Context assembly: system prompt + system reminders<br/>CLAUDE.md, rules, auto memory, skill list, hook context"]
    COMP[Compaction + prompt caching]
    SESS["Sessions, transcripts JSONL, checkpoints"]
  end

  subgraph Control["Control plane"]
    SET["Settings scopes: managed > CLI > local > project > user"]
    PERM["Permission rules + modes: default, acceptEdits, plan, auto, dontAsk, bypassPermissions"]
    HOOKS["Hooks: ~31–37 events, 5 handler types"]
    MODS["Mods: in-process JS/TS hooks modules"]
    SBX["OS sandbox for Bash / PowerShell / Monitor"]
    TRUST[Workspace trust]
  end

  subgraph Tools["Tool layer"]
    BUILTIN["Built-in tools: Read, Edit, Write, Bash, Grep, Glob, WebFetch, WebSearch, Agent, Skill, Workflow, Monitor, LSP, REPL ..."]
    MCP["MCP servers: stdio / HTTP / SSE / SDK in-process"]
    SUB["Subagents, agent teams, dynamic workflows"]
  end

  subgraph Model["Model access"]
    API["Anthropic API / claude.ai login"]
    CLOUD["Amazon Bedrock / Google Vertex AI / Microsoft Foundry"]
    GW[LLM gateways]
  end

  subgraph Ext["Extension packaging & distribution"]
    PLUG["Plugins: skills, commands, agents, hooks, MCP, LSP, monitors, output styles, themes, workflows, channels, mods, bin/"]
    MKT["Marketplaces: marketplace.json in git / URL / local"]
    MANAGED["Managed policy: managed-settings.json, server-managed, MDM"]
  end

  Surfaces --> LOOP
  LOOP <--> CTX
  CTX --> COMP
  LOOP --> SESS
  LOOP --> Model
  LOOP -->|tool call| Control
  Control -->|allowed| Tools
  Tools -->|result| LOOP
  SET --> PERM & HOOKS & SBX
  MKT --> PLUG
  MANAGED --> SET & MKT
  PLUG --> CTX & Tools & HOOKS & MODS
```

### A.2 Component inventory

| Layer | Component | Role | Key documentation |
|---|---|---|---|
| Surface | Terminal CLI (`claude`) | Interactive REPL and headless `-p` print mode; reference implementation of every feature | cli-reference, interactive-mode, headless |
| Surface | IDE extensions | VS Code and JetBrains front-ends; add the `mcp__ide__*` / `mcp__claude-vscode__*` tools | vs-code, jetbrains |
| Surface | Desktop app | Code tab (local, SSH, WSL, cloud sessions), Cowork, scheduled tasks, previews | desktop |
| Surface | Web / cloud | Sessions on Anthropic-managed VMs, claude.ai Projects threads, routines (cloud scheduled tasks) | claude-code-on-the-web, claude-projects, routines |
| Surface | Remote Control / mobile | Drive a local session from another device | remote-control |
| Surface | Claude Tag (Slack) | Claude in Slack with per-scope plugins and skills | claude-tag |
| Surface | CI | GitHub Actions, GitLab CI/CD, headless mode, Code Review / PR Steward / Claude Approvals | github-actions, gitlab-ci-cd, headless, code-review |
| Surface | Agent SDK | The same runtime as a library (TS and Python); options mirror CLI flags | agent-sdk/overview, typescript, python |
| Runtime | Agentic loop | Gather context → act with tools → verify; model decides the next tool call | how-claude-code-works |
| Runtime | Context window | System prompt plus *system reminders* (CLAUDE.md, output style, skill list, hook `additionalContext` arrive as user-message reminders) | context-window, glossary |
| Runtime | Compaction | Auto / `/compact`; root CLAUDE.md, unscoped rules, auto memory, plan file and invoked skills (within a budget) are re-injected | context-window |
| Runtime | Prompt caching | Plugin skills, commands, agents, hooks, monitors and themes append without breaking the cache; MCP tool lists and model switches can break it | prompt-caching |
| Runtime | Sessions | JSONL transcripts (internal format), resume, fork, branch, export; checkpoints rewind file edits made by edit tools only | sessions, checkpointing |
| Runtime | Memory | CLAUDE.md / AGENTS.md hierarchy, `.claude/rules/`, auto memory (`MEMORY.md`, first 200 lines / 25 KB), subagent memory | memory |
| Control | Settings | Managed > CLI args > local > project > user; arrays merge, deny wins | settings, settings-reference |
| Control | Permissions | Tool-specific rule syntax (`Bash(cmd:*)`, `Read(path)`, `WebFetch(domain:)`, `mcp__server__tool`, `Agent(Name)`, `Skill(name)`); modes | permissions, permission-modes |
| Control | Auto mode | Classifier-reviewed autonomy; hooks can annotate with `classifierContext` | permission-modes |
| Control | Sandbox | OS-level filesystem/network isolation for Bash, PowerShell and Monitor commands only | sandboxing, sandbox-reference |
| Control | Hooks | Event-driven handlers (command, http, mcp_tool, prompt, agent) that observe, block, rewrite and inject context | hooks, hooks-guide |
| Control | Mods | `register(on, options)` JS/TS module inside the Claude Code process: intercepts tools, prompts, model requests, settings reads, subagent spawns; draws UI; registers tools/commands | plugins/mods/* |
| Control | Workspace trust | Gates project hooks, `.mcp.json` approval, `headersHelper`, repo plugins, mods, status line | permissions#what-runs-before-you-trust-a-folder |
| Tools | Built-in tools | Fixed set; cannot be added to or overridden, only gated, wrapped by hooks/mods or replaced via MCP | tools-reference |
| Tools | MCP | External tools, resources, prompts, elicitation, channels, MCP-served skills, MCP tasks | mcp |
| Tools | Subagents | Isolated-context workers (`.claude/agents/*.md`); nesting depth 3; ~20 concurrent by default | sub-agents |
| Tools | Agent teams | Coordinated teammates with shared task list and messaging | agent-teams |
| Tools | Dynamic workflows | JavaScript orchestration scripts (`agent()`, `pipeline()`, `parallel()`, `phase()`); max 16 concurrent / 1,000 agents per run | workflows |
| Model | Providers | Anthropic API, Bedrock, Vertex AI, Foundry, LLM gateways | third-party-integrations, llm-gateway |
| Distribution | Plugins | Bundle of components with optional `.claude-plugin/plugin.json` | plugins, plugins-reference |
| Distribution | Marketplaces | `.claude-plugin/marketplace.json` catalogues; git/URL/local/npm sources | plugin-marketplaces |
| Governance | Managed settings | Org policy via file, MDM, or server-managed settings; force/block plugins, lock hooks, MCP and permissions | settings, plugins/org |
| Observability | OpenTelemetry, analytics, costs | Metrics/logs/traces export, usage dashboards, cost tracking | monitoring-usage, analytics, costs |

### A.3 The tool-call control pipeline

The most important interaction for extension authors is what happens between the model emitting
a tool call and the tool running. Two documents describe overlapping slices; combined:

```mermaid
sequenceDiagram
  participant M as Model
  participant R as Runtime
  participant MH as Managed PreToolUse hooks
  participant MOD as Mod tool.call hooks
  participant H as Other PreToolUse hooks (settings, plugin, skill, agent)
  participant TC as Mod tool.check
  participant P as Permission rules and mode
  participant U as Prompt / auto classifier / PermissionRequest hook / SDK canUseTool
  participant T as Tool (built-in, MCP, Agent ...)
  M->>R: tool_use
  R->>MH: PreToolUse (managed first)
  R->>MOD: tool.call (wraps the call, calls next)
  MOD->>H: remaining PreToolUse hooks
  R->>TC: tool.check
  R->>P: deny → ask → mode → allow
  alt needs a decision
    R->>U: prompt / classifier / PermissionRequest / canUseTool
  end
  R->>T: execute (Bash/PowerShell/Monitor inside sandbox if enabled)
  T-->>R: result
  R->>R: PostToolUse hooks (may rewrite output via updatedToolOutput, add classifierContext)
  R-->>M: tool_result
```

Documented invariants (sources: permissions.md#extend-permissions-with-hooks,
hooks.md#pretooluse-decision-control, agent-sdk/permissions.md, plugins/mods/events):

- A hook's `allow` never overrides a deny or ask rule; a hook's `deny` (or exit code 2) holds in
  every permission mode, including `bypassPermissions`.
- Exit code 1 or a timeout is non-blocking unless the hook sets `onFailure: "block"` (v2.1.295+).
- Plan mode ignores hook `allow` for anything non-read-only; auto mode ignores `allow` coming from
  hooks defined in a skill, command or subagent.
- Anything auto-approved never reaches the SDK's `canUseTool`, so PreToolUse is the only place
  that sees every call.
- Some calls can never be pre-approved (dangerous `rm`, network-path reads, tools flagged
  `anthropic/requiresUserInteraction`).
- PreToolUse is skipped for `@`-mentioned files, and skill `` !`cmd` `` injections fire
  `PreSkillShellCommand` instead.
- Mods can approve calls past deny/ask rules unless the built-in guard or
  `allowModsToOverrideDenyRules` prevents it; in plan mode a mod can only tighten.

### A.4 Context assembly and its extension points

```mermaid
flowchart LR
  SP["System prompt<br/>(+ --append-system-prompt / SDK systemPrompt)"] --> W[(Context window)]
  CM["CLAUDE.md / AGENTS.md hierarchy<br/>.claude/rules (paths: scoped)"] -->|system reminder| W
  AM["Auto memory MEMORY.md"] -->|system reminder| W
  OS[Output style] -->|system reminder| W
  SK["Skill names + descriptions<br/>≤1% of window, 1,536 chars each"] -->|system reminder| W
  HK["SessionStart / UserPromptSubmit hook output<br/>additionalContext"] -->|system reminder| W
  MCPT["MCP tool definitions<br/>(deferred by tool search)"] --> W
  SKB[Invoked skill body] --> W
  W --> COMP{Compaction}
  COMP -->|re-injected| CM & AM & SKB
  COMP -->|SessionStart source=compact| HK
```

**Note:** because instructions are delivered as reminders and can be summarised away, the docs
are explicit that only hooks, deny rules and managed settings are *enforced*; everything else
is guidance (best-practices, memory).

### A.5 Configuration precedence and trust

```mermaid
flowchart TB
  MAN["Managed policy<br/>server-managed · MDM/registry · managed-settings.json"] --> CLIARG["CLI flags / --settings / SDK options"]
  CLIARG --> LOCAL[".claude/settings.local.json"]
  LOCAL --> PROJ[".claude/settings.json (shared; needs workspace trust for allow rules, hooks, plugins)"]
  PROJ --> USER["~/.claude/settings.json"]
  MAN -. can lock .-> L1["hooks: allowManagedHooksOnly / disableAllHooks"]
  MAN -. can lock .-> L2["permissions: allowManagedPermissionRulesOnly"]
  MAN -. can lock .-> L3["MCP: managed-mcp.json, allowed/deniedMcpServers"]
  MAN -. can lock .-> L4["plugins: strictKnownMarketplaces, blockedMarketplaces, enabledPlugins force/block, strictPluginOnlyCustomization, disableSideloadFlags"]
  MAN -. can lock .-> L5["mods: allowManagedModsOnly, built-in guard"]
```

Rules worth remembering (settings.md, settings-reference.md, plugins/loading):
`pluginConfigs` is honoured only in user and managed scope. Committing `enabledPlugins` /
`extraKnownMarketplaces` to a repo *enables but does not install*, and waits for workspace trust.
Repo `env` cannot set telemetry, `CLAUDE_CODE_PLUGIN_*` or `CLAUDE_CODE_SYNC_*` variables.
`auto`/`bypassPermissions` as `defaultMode` are ignored from project files.

### A.6 Plugin anatomy and how each component plugs in

```mermaid
flowchart LR
  subgraph P["plugin root (${CLAUDE_PLUGIN_ROOT}, versioned cache)"]
    MF[".claude-plugin/plugin.json<br/>only name required"]
    SKD["skills/*/SKILL.md"]
    CMD["commands/*.md"]
    AG["agents/*.md"]
    HJ["hooks/hooks.json<br/>+ modules → mod"]
    MJ[".mcp.json / mcpServers"]
    LSP[lspServers]
    MON[monitors]
    OUT["output-styles/"]
    TH[themes]
    WF["workflows/"]
    CH[channels]
    BIN["bin/ executables"]
  end
  DATA[("${CLAUDE_PLUGIN_DATA}<br/>~/.claude/plugins/data/&lt;id&gt;")]
  SKD -->|/plugin:skill, Skill tool| CTXW[Context]
  CMD -->|/plugin:cmd| CTXW
  AG -->|plugin:agent subagents| SUBA["Agent tool"]
  HJ -->|events| CTRL[Control pipeline]
  MJ -->|mcp__plugin_p_s__tool| TOOLS[Tool layer]
  LSP -->|LSP tool + diagnostics| TOOLS
  MON -->|background notifications| CTXW
  OUT -->|/output-style| CTXW
  WF -->|/plugin:workflow| SUBA
  CH -->|push events| CTXW
  BIN -->|on PATH for Bash tool| TOOLS
  HJ -.-> DATA
  MJ -.-> DATA
```

Constraints that shape plugin design (plugins/components, plugins-reference, plugins/security):
plugin agents ignore `hooks`, `mcpServers`, `permissionMode`, `initialPrompt`; a plugin-root
`CLAUDE.md` is never loaded; hooks, monitors, MCP/LSP servers and mods run **outside** the sandbox
with the user's privileges; `${CLAUDE_PLUGIN_ROOT}` changes on every update, so durable state
belongs in `${CLAUDE_PLUGIN_DATA}`; `${user_config.*}` is substituted only in exec-form hooks,
otherwise use `$CLAUDE_PLUGIN_OPTION_<KEY>`.

### A.7 Surface parity: what each surface loads

| Surface | Repo CLAUDE.md / rules / skills / agents / commands | Repo `.mcp.json` | Repo hooks | Plugins | Notes (source) |
|---|---|---|---|---|---|
| CLI / IDE / Desktop local | yes | yes (approval, trust) | yes (trust) | yes | Reference behaviour |
| Desktop SSH | remote repo yes | remote | remote | copied to `~/.claude/remote/plugins/`; hooks may be omitted | desktop.md |
| Desktop WSL | yes | yes | yes | **not supported** | desktop.md |
| Cloud sessions (web) | yes | yes (single-repo) | SessionStart hooks run | only plugins enabled on claude.ai account; repo `extraKnownMarketplaces` not added in hosted envs | cloud-environments.md |
| claude.ai Projects threads | yes | **no** | **no** | claude.ai-enabled only | claude-projects.md |
| Agent SDK | only with `settingSources` | per `settingSources` | settings hooks per source + callback hooks | `plugins` option only | agent-sdk/claude-code-features |
| GitHub Action | yes | yes | yes | `plugin_marketplaces` + `plugins` inputs | github-actions.md |
| Claude Tag | n/a | n/a | n/a | admin-configured per scope | claude-tag |

### A.8 Feature interaction map (who can extend what)

```mermaid
flowchart TB
  PLUGIN((Plugin)) --> SKILL[Skill] & SUBAGENT[Subagent] & HOOK[Hook] & MCPS[MCP server] & MOD[Mod] & WORK[Workflow] & MONI[Monitor] & LSPS[LSP] & STYLE[Output style / theme] & CHAN[Channel]
  SKILL -->|context: fork + agent| SUBAGENT
  SKILL -->|frontmatter hooks, on invoke| HOOK
  SUBAGENT -->|skills: preload| SKILL
  SUBAGENT -->|SubagentStart/Stop| HOOK
  HOOK -->|mcp_tool handler| MCPS
  HOOK -->|deny/allow/ask, updatedInput| PERMS[Permissions]
  MOD -->|tool.call / tool.check| PERMS
  MOD -->|$.tool.register| TOOLSR["mcp__plugin__name tools"]
  MOD -->|agent.spawn| SUBAGENT
  MOD -->|skill.prompt| SKILL
  MCPS -->|Skills extension| SKILL
  MCPS -->|claude/channel| CHAN
  WORK -->|agent()| SUBAGENT
  MANAGEDP["Managed policy"] -->|can disable or force| PLUGIN & HOOK & MCPS & MOD & PERMS
  SDKX["Agent SDK host"] -->|plugins, hooks callbacks, canUseTool, in-process MCP, agents| PLUGIN & HOOK & PERMS & MCPS & SUBAGENT
```

### A.9 Dependencies between features (documented prerequisites)

| Feature | Depends on | Source |
|---|---|---|
| Mods | v2.1.287+; plugin with `modules` in `hooks/hooks.json`; not blocked by guard / `allowManagedModsOnly` / `disableAllHooks` | plugins/mods/overview, admin |
| Channels | MCP server packaged as plugin, `--channels`, org allowlist (`allowedChannelPlugins`, `channelsEnabled`), feature-flag fetching; research preview | channels, channels-reference |
| Skills served by MCP | MCP protocol revision 2026-07-28, v2.1.331+, public beta | mcp, skills |
| Monitors (plugin) | feature-flag fetching (v2.1.310+); not in repo-committed plugins; blocked by `allowManagedHooksOnly` unless force-enabled | env-vars, plugins/components |
| Status line | workspace trust; not under `disableAllHooks` / `allowManagedHooksOnly` | statusline |
| Agent teams | experimental opt-in; hooks `TeammateIdle`, `TaskCreated`, `TaskCompleted` | agent-teams |
| Dynamic workflows | Workflow tool enabled; `Workflow(<name>)` permission in `-p`/SDK | workflows |
| Auto mode | supported model and plan; server-side classifier | permission-modes |
| Artifacts | Pro/Max/Ultra/Team/Enterprise plan, claude.ai login; off in SDK, `-p`, MCP-server contexts | artifacts |
| Code Mode (REPL) | experimental; mods hooking tool calls need v2.1.327+ | code-mode |
| Cloud scheduled tasks (routines) | claude.ai account; research preview; API trigger beta header `experimental-cc-routine-2026-04-01` | routines |
| Plugin auto-update | marketplace setting; off by default for third-party marketplaces | plugins/loading |

---

## Part B: Documented cross-feature relationships (by research group)

The bullets below are the cross-feature relationships recorded by each research group, each with
its source URL. They are the evidence base for Part A.

### Core concepts & everyday use (`01-core-usage`)

- CLAUDE.md -> system reminders: delivered as user message after system prompt; likewise output style, hook `additionalContext`, skill list, file-changed notes, attribution (https://code.claude.com/docs/en/glossary.md#system-reminder).
- CLAUDE.md/rules -> compaction: root CLAUDE.md, unscoped rules, auto memory re-read; path-scoped rules and nested CLAUDE.md summarized until re-triggered (https://code.claude.com/docs/en/context-window.md#what-survives-compaction).
- Hooks -> compaction: SessionStart hooks with `compact` source run after compaction; earlier hook context summarized (same URL).
- Plan mode -> compaction: plan file re-injected after each compaction (https://code.claude.com/docs/en/large-codebases.md#scope-and-plan-changes-that-span-packages).
- Skills -> compaction: invoked bodies re-added within per-skill/total budgets; oldest dropped; truncation keeps start (context-window.md).
- Plugins -> prompt cache: skills, commands, agents, hooks, monitors, themes append without invalidating; plugin MCP servers follow MCP rules; `/reload-plugins` refuses full re-read without `--force` (https://code.claude.com/docs/en/prompt-caching.md#enabling-or-disabling-a-plugin).
- MCP tool search -> prompt cache: tool list frozen from first request (prompt-caching.md#connecting-or-removing-an-mcp-server).
- Permission deny -> prompt cache: bare-tool denies only change definitions when tool search off (prompt-caching.md#denying-an-entire-tool).
- Skill/command `model` frontmatter -> cache: turn-level model switch; `context: fork` isolates to subagent cache (prompt-caching.md).
- PreModelSwitch hook -> `/model` confirmation (prompt-caching.md#switching-models).
- `@` mentions -> hooks: PreToolUse not run; Read deny respected; `CLAUDE_CODE_DISABLE_FILE_MENTIONS` restores hook path (https://code.claude.com/docs/en/common-workflows.md#reference-files-and-directories).
- `@` mentions -> CLAUDE.md: referencing a file adds CLAUDE.md from its dir and parents (same URL).
- Subagents -> CLAUDE.md/AGENTS.md: loaded except Explore/Plan and `omitClaudeMd` agents (features-overview.md, memory.md).
- Subagents -> skills: `skills:` preloads full content; others still invocable via Skill tool (features-overview.md).
- Subagent memory -> auto memory: needs auto memory on; separate store (claude-directory.md).
- Artifacts -> MCP: published page can call only claude.ai connectors using viewer's account; local `.mcp.json` servers only during build (artifacts.md#pull-live-data-with-mcp-connectors).
- Artifacts -> scheduled tasks: publish in a turn started by a session-scoped scheduled task requires approval (artifacts.md).
- Artifacts -> scratchpad: `enableArtifact: false` also removes the scratchpad (claude-directory.md).
- Artifacts -> permissions: deny `Artifact` disables; `WebFetch(domain:claude.ai)` deny/ask applies to artifact reads (artifacts.md#disable-artifacts).
- Artifacts -> background tasks: comment watches appear under `/tasks` System tasks; `Ctrl+X Ctrl+K` twice stops both bg subagents and watches (artifacts.md).
- Auto memory -> workspace trust: project-set `autoMemoryDirectory` honored under hook trust rule (memory.md#storage-location).
- AGENTS.md -> plugins: reader is built-in plugin configurable via `pluginConfigs` and disableable via `/plugin` (memory.md).
- Stop hook -> transcript: receives transcript path; can propose CLAUDE.md updates (large-codebases.md).
- SessionStart hook -> context: stdout added before first prompt; recommend plugins per path (large-codebases.md#recommend-the-right-plugin-at-session-start).
- Worktrees -> settings: project settings inside worktree come from worktree root (large-codebases.md).
- `--add-dir` vs `additionalDirectories` -> skills and CLAUDE.md loading differ (large-codebases.md#grant-access-across-packages-or-repositories).
- Sessions -> agent view: resuming a running background session attaches (sessions.md).
- Resume -> CLI flags: `--mcp-config`, `--plugin-dir`, `--add-dir`, `--settings`, `--fallback-model`, `--tools`/`--allowedTools`/`--disallowedTools` must be re-passed (sessions.md).
- Auto mode -> conversation: stated boundaries are block signals but may be lost to compaction (best-practices.md).
- Sandbox -> permission rules: sandbox picks up Read deny and WebFetch domain rules (best-practices.md).
- Managed settings -> all: override settings files and `--settings`; force `cleanupPeriodDays`; can disable artifacts; set caching env; deploy `claudeMd` (multiple pages).

### Platforms & integrations (`02-platforms`)

- Projects → plugins/skills/MCP: cloud threads load plugins and skills enabled on the claude.ai account, and connectors from claude.ai. They do NOT load repo `.mcp.json`, hooks, permission rules or `env`. They DO load repo CLAUDE.md, `.claude/rules/`, skills, agents and commands (https://code.claude.com/docs/en/claude-projects.md#what-threads-pick-up-from-your-repositories)
- Projects → Remote Control: a "thread on your computer" is an RC session that uses local hooks, permission rules and MCP servers (claude-projects.md#run-a-thread-on-your-own-computer)
- Projects → scheduled tasks: tasks created in a project run as threads; they skip runs while Project coordinator is off (claude-projects.md, routines.md)
- Cloud sessions → plugins: Claude may suggest plugins with the `SuggestPluginInstall` / `SearchPlugins` tools. You can deny both via `permissions.deny` (claude-code-on-the-web.md#plugin-suggestions-in-the-conversation)
- Cloud sessions → hooks: SessionStart hooks run in cloud sessions and are the recommended place for heavy background downloads (web-quickstart.md#new-sessions-hang-or-time-out-during-setup)
- Routines → MCP: a single-repo routine can use a repo `.mcp.json`; otherwise claude.ai connectors only (routines.md#connectors)
- Routines → artifacts: auto-mode runs publish artifacts without asking (routines.md)
- Remote Control → hooks: `--spawn worktree` needs a git repo or a `WorktreeCreate` hook (remote-control.md)
- Remote Control → MCP connectors: re-authorize a claude.ai connector with `claude mcp login "claude.ai X" --no-browser`, then `/mcp reconnect` (remote-control.md)
- Remote Control → Chrome: the server's `--chrome` flag (remote-control.md)
- Chrome → MCP / managed MCP: Chrome tools are the `claude-in-chrome` MCP server. `deniedMcpServers` or `managed-mcp.json` suppress the install prompt (chrome.md)
- Chrome → settings security: project `env.CLAUDE_CODE_ENABLE_CFC` is ignored (chrome.md)
- Computer use → MCP: it is the built-in MCP server `computer-use`, enabled through `/mcp` (computer-use.md)
- IDE extensions → hooks/permissions: tools `mcp__ide__getDiagnostics`, `mcp__ide__executeCode`, `mcp__claude-vscode__getDiagnostics`, `mcp__claude-vscode__getTerminalCommands` and `mcp__claude-vscode__getOpenEditors` can be matched by PreToolUse hooks and ask/deny rules (vs-code-settings.md, vs-code-guide.md, jetbrains.md)
- VS Code `/` menu → hooks: it views and edits hooks in user, project and local settings, but can't edit plugin or managed hooks (vs-code-settings.md#command-menu)
- Desktop SSH → plugins/hooks: plugins are copied to `~/.claude/remote/plugins/`, but hooks may be omitted. Redefine guardrail hooks in the remote managed settings, replacing `CLAUDE_PLUGIN_ROOT`, `CLAUDE_PLUGIN_DATA` and `CLAUDE_PLUGIN_OPTION_*`, and use `onFailure: "block"` (desktop.md#plugin-hooks-that-dont-run-in-an-ssh-session)
- Desktop SSH → hooks for unattended runs: PermissionRequest, Notification (matcher `permission_prompt`), Stop and StopFailure hooks (desktop.md#handle-requests-that-arrive-while-you-are-away)
- Desktop → Cowork: Cowork gets skills, plugins and connectors from claude.ai sync, not from `~/.claude` (desktop.md#extend-claude-code)
- Desktop → `claude_desktop_config.json` MCP: these servers load in Code tab sessions; the CLI imports them with `claude mcp add-from-claude-desktop` (desktop.md)
- Desktop `sshHostCommands` → hook governance: blocked by `strictPluginOnlyCustomization: ["hooks"]`, `allowManagedHooksOnly` and `disableAllHooks` (desktop.md)
- Desktop skills → `disableSideloadFlags`: withholds claude.ai-synced skills and some managed plugins in local sessions (desktop.md)
- Desktop scheduled tasks → MCP `requiresUserInteraction`: such tools stall every run (desktop-scheduled-tasks.md)
- iOS Simulator → skills: Claude may offer to export Xcode agent skills to the personal skills folder (desktop-ios-simulator.md)
- VS Code → plugin distribution: an `install-plugin` URI opens the install dialog (vs-code-settings.md#share-a-plugin-install-link)
- Claude Tag → plugins/skills: admins configure plugins and skills per scope (all of Slack, a workspace, or a channel) (claude-tag.md)

### Code review, automation, agents & parallel work (`03-review-automation-agents`)

- Code Review → Claude Approvals: `claude/code_review` classifier reads Code Review pass/fail; once `.claude/approvals.yml` exists, automatic reviews stop unless a rule names the classifier; policies can trigger billed reviews even with Code Review off (https://code.claude.com/docs/en/approvals#keep-automatic-code-reviews).
- Code Review → PR Steward: Steward works on Important findings; resolves optional findings with reply (https://code.claude.com/docs/en/pr-steward-pull-requests).
- PR Steward ↔ `/ship`/`/steward`: share `.claude/skills/steward/SKILL.md`; a PR Steward label ends/blocks a local watch; auto-fix fails on Steward-watched PRs (https://code.claude.com/docs/en/ship-command).
- REVIEW.md → `/code-review` local & managed Code Review & `/eval-builder`: same root file (local reads from origin default branch v2.1.333+) (https://code.claude.com/docs/en/code-review-customize).
- Skills → Code Review: `@.claude/skills/<x>/SKILL.md` include in REVIEW.md (body only; no `!` commands, no substitutions) (https://code.claude.com/docs/en/code-review-customize#include-a-skill-file).
- Skills/plugins → GitHub Action: `plugin_marketplaces` + `plugins` inputs, `prompt: /plugin:skill`; inline comment MCP tool must be in `--allowedTools` (https://code.claude.com/docs/en/github-actions#run-a-skill).
- Code Review ↔ GitHub Action: both respond to `@claude`; change Action `trigger_phrase` (https://code.claude.com/docs/en/code-review-pull-requests).
- Hooks → security-guidance plugin: entirely hook-based, runs separate model reviews (https://code.claude.com/docs/en/security-guidance#how-the-plugin-integrates-with-claude-code).
- Workflows → Claude Security plugin: plugin orchestrates scan via dynamic workflows, progress in `/workflows`, live view via a mod (https://code.claude.com/docs/en/claude-security).
- Plugins → Workflows: `workflows/` dir or `workflows` manifest field; namespaced `/plugin:name` (https://code.claude.com/docs/en/workflows#distribute-a-workflow-in-a-plugin).
- Plugins → Subagents: plugin `agents/` dir, subfolders become part of ID; `hooks`/`mcpServers`/`permissionMode` ignored (https://code.claude.com/docs/en/sub-agents#choose-the-subagent-scope).
- Subagents → Agent teams: subagent definitions reused as teammate roles (partial field application) (https://code.claude.com/docs/en/agent-teams#use-subagent-definitions-for-teammates).
- Agent teams → Subagents: with teams enabled, any named Agent call becomes a teammate (https://code.claude.com/docs/en/agent-teams#how-claude-starts-agent-teams).
- Hooks → Agent teams: `TeammateIdle`, `TaskCreated`, `TaskCompleted` exit-2 quality gates (https://code.claude.com/docs/en/agent-teams#enforce-quality-gates-with-hooks).
- Hooks → Subagents: `SubagentStart`/`SubagentStop` with agent-type matchers; frontmatter `Stop` becomes `SubagentStop` (https://code.claude.com/docs/en/sub-agents).
- Hooks → Worktrees: `WorktreeCreate`/`WorktreeRemove` replace git logic; `${CLAUDE_PROJECT_DIR}` stays, `cwd` follows (https://code.claude.com/docs/en/worktrees).
- Hooks → Agent view: `Notification` hook `agent_needs_input`/`agent_completed` (https://code.claude.com/docs/en/agent-view#read-session-state).
- Hooks → /goal: /goal is a session-scoped prompt Stop hook; disabled with `disableAllHooks`/`allowManagedHooksOnly` (https://code.claude.com/docs/en/goal#how-evaluation-works).
- Hooks → cross-session messaging: `CLAUDE_CODE_MESSAGING_SOCKET` exported to hooks; own-child messages delivered (https://code.claude.com/docs/en/cross-session-messaging#the-sessions-inbox-socket).
- Hooks → Workflows: `PreToolUse` returning `allow` can approve `Workflow` tool in `-p` (not plan mode) (https://code.claude.com/docs/en/workflows#approve-the-plan-before-it-runs).
- Hooks → /ship watch: project PreToolUse/PermissionRequest hooks that could approve commands block a watch (https://code.claude.com/docs/en/ship-command-troubleshooting).
- Mods → subagents/teams: mod `agent.spawn` hook can set subagent/teammate model (https://code.claude.com/docs/en/sub-agents#choose-a-model); mods can approve calls hooks block in some setups (https://code.claude.com/docs/en/hooks-guide#hooks-and-permission-modes).
- MCP → Channels: channels are MCP servers delivered as plugins, gated by `--channels` (https://code.claude.com/docs/en/channels).
- Agent view → Worktrees: dispatched sessions auto-move into worktrees, commit/push/draft PR (https://code.claude.com/docs/en/agent-view#how-file-edits-are-isolated).
- Agent view → /loop & workflows: loops carry over on background; workflows need relaunch (https://code.claude.com/docs/en/agent-view#what-carries-over-when-you-background).
- /loop → /ship: a watch is a scheduled `/steward --tend` task; starting `/loop` ends a watch (https://code.claude.com/docs/en/ship-command-troubleshooting).
- Approvals ↔ /eval-builder: classifier eval `/eval-builder classifier <name>` (https://code.claude.com/docs/en/eval-builder).
- PR Steward → Claude Tag bundles: credentials for builds (https://code.claude.com/docs/en/pr-steward-setup).
- Headless → plugins/MCP: `system/init` `plugin_errors`/`mcp_server_errors` for CI gating (https://code.claude.com/docs/en/headless#fail-ci-when-a-plugin-or-mcp-server-doesnt-load).
- GHES → plugin marketplaces: `extraKnownMarketplaces` git source and `strictKnownMarketplaces` hostPattern (https://code.claude.com/docs/en/github-enterprise-server).

### MCP, Skills & Mods (`04-mcp-skills-mods`)

- Plugins → MCP: plugins bundle servers through `.mcp.json` or `plugin.json` `mcpServers`. Tools are named `mcp__plugin_<plugin>_<server>__<tool>` and the server id is `plugin:<plugin>:<server>`. A bare `mcp__server__.*` hook matcher never fires for them (https://code.claude.com/docs/en/mcp#plugin-provided-mcp-servers).
- MCP → Hooks: the `Elicitation` hook auto-answers elicitations. The `mcp_tool` hook's `server` field uses the scoped name. Hooks and MCP servers share `CLAUDE_PROJECT_DIR` (https://code.claude.com/docs/en/mcp).
- MCP → Permissions: deny rules can name tools or whole servers (`mcp__docs`). `requiresUserInteraction` overrides allow rules and bypass mode. Organisations can set connector tools to `ask` or `blocked` (https://code.claude.com/docs/en/mcp#require-approval-for-a-specific-tool).
- MCP → Skills: servers can serve skills through the Skills extension. Rules use `Skill(mcp__server__*)`. MCP skills ignore most frontmatter (https://code.claude.com/docs/en/skills#skills-from-mcp-servers).
- MCP → Subagents/SDK: servers can be defined in a subagent file, with a trust-gated `headersHelper`. The SDK covers `type: sdk` servers, `setMcpServers()`, `canUseTool` for flagged tools, and the `failed`/`needs-auth` statuses (https://code.claude.com/docs/en/mcp).
- MCP → Channels: the `claude/channel` capability plus `--channels` lets a server push messages into the session (https://code.claude.com/docs/en/mcp#push-messages-with-channels).
- Mods → MCP: `$.tool.register` tools appear as `mcp__<plugin>__<name>` and are subject to tool search unless `isDeferred: false`. `$.mcp.call` calls server tools. `cc-plugin-easel` charts MCP time-series results (https://code.claude.com/docs/en/plugins/mods/api#add-a-tool).
- Mods → Settings hooks: `classic.<Event>` wraps settings hooks. Order on a tool call is: managed `PreToolUse`, then mod `tool.call` hooks, then other `PreToolUse` hooks (after the last `next`), then `tool.check`, then the permission prompt / classifier / `PermissionRequest` (https://code.claude.com/docs/en/plugins/mods/events#where-settings-hooks-run-in-the-order).
- Mods → Skills: `skill.prompt` rewrites skill text. A mod placed in `~/.claude/skills/<name>/` loads every session. The `plugin-authoring` skill writes mods. A skill's `!` commands fire `PreSkillShellCommand`, not `PreToolUse` (https://code.claude.com/docs/en/skills#inject-dynamic-context).
- Mods → Permissions: a mod can approve calls past deny/ask rules unless the built-in guard stops it (`allowModsToOverrideDenyRules`). In plan mode it can only tighten (https://code.claude.com/docs/en/plugins/mods/overview#what-a-mod-can-reach).
- Mods → Subagents/teams: `agent.spawn` can change the model or deny a resume. `turn.*` events carry `agentId`. `$.session.send` reaches teammates (https://code.claude.com/docs/en/plugins/mods/reference#subagent-starts).
- Mods → Prompt caching: `breakPromptCache` applies to `prompt.section`/`tool.describe`/`tool.offer`. `$.model.fork` reuses the conversation cache (https://code.claude.com/docs/en/plugins/mods/reference).
- Mods → Notification hooks: `$.ui.notify` fires them with type `plugin_notification` (https://code.claude.com/docs/en/plugins/mods/api#show-something-without-starting-a-turn).
- Skills → Subagents: `context: fork` + `agent` runs a skill in a subagent. A subagent's `skills` field preloads full skill content. `disable-model-invocation` blocks preloading (https://code.claude.com/docs/en/skills#run-skills-in-a-subagent).
- Skills → Hooks: skill `hooks` frontmatter is dropped for non-plugin skills when `strictPluginOnlyCustomization` lists hooks (https://code.claude.com/docs/en/skills#when-managed-settings-lock-hooks-to-plugins).
- Skills → Commit flow: a `verify`/`simplify` skill runs before each commit (https://code.claude.com/docs/en/skills#run-your-checks-before-each-commit).
- Workspace trust → MCP/skills/mods: trust gates `.mcp.json` approvals, `headersHelper`, skill-dir plugins and mod loading (https://code.claude.com/docs/en/mcp#project-server-approvals-and-workspace-trust).

### Plugins & marketplaces (`05-plugins`)

- Plugins → Skills: plugin skills namespaced `/<plugin>:<skill>`; names/descriptions always in context; `${CLAUDE_PLUGIN_ROOT}`/`${user_config.KEY}` substituted in body (https://code.claude.com/docs/en/plugins/components#skills)
- Plugins → Subagents: agents namespaced `<plugin>:<name>`; plugin agents cannot declare `hooks`, `mcpServers`, `permissionMode`, `initialPrompt` (https://code.claude.com/docs/en/plugins/components#agents)
- Plugins → Hooks: plugin hooks use settings-hook schema, register at load for every event; match plugin MCP tools as `mcp__plugin_<p>_<s>__<t>`; settings-hook duplicates run twice after conversion (https://code.claude.com/docs/en/plugins/components#hooks, /plugins/create)
- Plugins → MCP: plugin servers appear as `plugin:<p>:<s>`; repo-scope plugin servers require project `.mcp.json`-style approval; `mcp_tool` hooks reference same server name; reload preserves unchanged connections (https://code.claude.com/docs/en/plugins/components#mcp-servers, /plugins/loading)
- Plugins → Permissions: plugin MCP tools and `bin/` executables run via tool calls → permission rules apply; hooks/monitors/servers bypass permissions and sandbox; `allowManagedPermissionRulesOnly` ignores skill `allowed-tools` from non-exempt sources (https://code.claude.com/docs/en/plugins/security, /plugins/org)
- Plugins → Sandbox: hooks, monitors, MCP/LSP servers run outside sandbox; PowerShell tool gets `bin/` only outside sandbox; eval Bash grants force OS sandbox (https://code.claude.com/docs/en/plugins/security, /plugin-evals)
- Plugins → Prompt caching: reloads that add/remove plugin MCP servers or LSP tool are held unless `/reload-plugins --force` (https://code.claude.com/docs/en/plugins/cli-reference#reload-plugins)
- Plugins → Settings: `enabledPlugins`, `extraKnownMarketplaces`, `pluginConfigs` (non-sensitive userConfig), credential store (sensitive); 6-level precedence (https://code.claude.com/docs/en/plugins/loading)
- Plugins → Managed settings: control matrix keys; managed `enabledPlugins` force/blocks and wins name conflicts; managed hooks run before mods (https://code.claude.com/docs/en/plugins/org, /plugins/mods/admin)
- Plugins → Workspace trust: repo `extraKnownMarketplaces`, repo plugins, `--add-dir` plugin entries, project-declared headersHelper all wait for trust dialog (https://code.claude.com/docs/en/plugins/loading, /plugins/host-marketplace)
- Plugins → Agent SDK: SDK `plugins` option = `--plugin-dir` (`@inline`); `addPlugins` mid-session; blocked by `disableSideloadFlags`; `/reload-plugins` works in SDK sessions (v2.1.260+) but doesn't (dis)connect MCP (https://code.claude.com/docs/en/plugins/org#control-matrix, /plugins/cli-reference)
- Plugins → claude.ai/Cowork: same format; synced `@synced` plugins; directory submissions; org-settings marketplace sync rejects top-level `bin/`; stdio MCP not on claude.ai (https://code.claude.com/docs/en/plugins/loading#synced-plugins, /plugins/host-marketplace)
- Plugins → Channels: channel = plugin MCP server + `channels` entry; policy `allowedChannelPlugins` + `channelsEnabled` (https://code.claude.com/docs/en/plugins/manifest-reference#channels)
- Plugins → Mods: hooks module listed in `hooks/hooks.json` `modules`; mod plugins subject to marketplace controls + guard; only one hooks module per plugin name (https://code.claude.com/docs/en/plugins/mods/admin, /plugins/loading)
- Plugins → Telemetry/OTel: plugin events with tier-based redaction; `OTEL_LOG_TOOL_DETAILS=1` (https://code.claude.com/docs/en/plugins/measure)
- Plugins → Output styles / themes / workflows / monitors: plugin-provided entries in `/output-style`, `/theme`, workflow commands, task panel notifications (https://code.claude.com/docs/en/plugins/components)
- Marketplace → Dependencies: entry `dependencies`, `allowCrossMarketplaceDependenciesOn`; tag-based range resolution against hosting repo (https://code.claude.com/docs/en/plugins/dependencies)
- Marketplace → Org policy: `relevance` suggestions need `pluginSuggestionMarketplaces`; allow/blocklists match marketplace source (https://code.claude.com/docs/en/plugins/relevance)
- Evals → Skills: `tool_used: Skill` grader measures triggering; description edits ↔ always-on cost (https://code.claude.com/docs/en/plugin-evals, /plugins/measure)
- LSP plugins → Tools: add read-only `LSP` tool + post-edit diagnostics (https://code.claude.com/docs/en/plugins/code-intelligence)
- CLI hints → Bash/PowerShell tools: hint lines stripped from tool output before model sees them (https://code.claude.com/docs/en/plugins/cli-hints)

### Settings, permissions & sandboxing (`06-settings-permissions`)

- Settings → Permissions: `permissions.*` keys live in settings files; arrays merge across scopes; deny at any level wins; project `allow`/`additionalDirectories` wait for workspace trust (https://code.claude.com/docs/en/permissions.md#settings-precedence).
- Permissions → Sandbox: `Edit` allow/deny rules feed `sandbox.filesystem.allowWrite/denyWrite`; `Read` deny feeds `denyRead`; `WebFetch(domain:)` allow/deny feed network domain lists; bare `WebFetch` does not (https://code.claude.com/docs/en/settings-reference.md#sandbox-filesystem, https://code.claude.com/docs/en/permissions.md#allow-or-deny-every-fetch).
- Sandbox → Permission modes: `autoAllowBashIfSandboxed` substitutes for bare `Bash` ask rule except in plan/auto (v2.1.345+); per-command `allowed_domains` reviewed by auto classifier (https://code.claude.com/docs/en/permissions.md#how-permissions-interact-with-sandboxing).
- Hooks → Permissions: PreToolUse can deny/force prompt/allow but can't override deny/ask rules; exit 2 beats allow rules; plan mode ignores hook allow for non-read-only; auto mode ignores allow from skill/command/subagent-defined hooks (https://code.claude.com/docs/en/permissions.md#extend-permissions-with-hooks).
- Hooks → Auto mode: PostToolUse `classifierContext` annotates results for the classifier; hooks changing input after server review cause denial (https://code.claude.com/docs/en/permission-modes.md).
- Mods (plugins with code) → Permissions: `tool.check` runs after PreToolUse; built-in guard (`sec-default@builtin`) restricts non-org mods under managed settings / Team-Enterprise login; `prependPlugins`/`appendPlugins` order org mods (https://code.claude.com/docs/en/permissions.md#precedence-among-rules-hooks-and-mods).
- Plugins → Settings: `enabledPlugins` (`name@marketplace`), `extraKnownMarketplaces`, `pluginConfigs` (plugin `userConfig` answers substituted into plugin hook/MCP/LSP configs; user/managed only); managed `enabledPlugins:true` = force-enabled, exempt from `allowManagedHooksOnly` (https://code.claude.com/docs/en/settings-reference.md#enabledplugins).
- Plugins → MCP permissions: plugin MCP tools named `mcp__plugin_<plugin>_<server>__<tool>`; still subject to `allowedMcpServers`/`deniedMcpServers` (https://code.claude.com/docs/en/permissions.md#mcp).
- Plugins → Protected paths: `--plugin-dir` dirs, in-place local marketplace plugin folders and `~/.claude/dev-mods/` are protected from Claude's writes (https://code.claude.com/docs/en/permission-modes.md#protected-paths).
- Plugins → Sandbox: plugin LSP servers, monitors, mods, MCP servers and command hooks run OUTSIDE the Bash sandbox; `allowManagedHooksOnly` also blocks non-force-enabled plugin monitors (https://code.claude.com/docs/en/sandbox-reference.md#what-runs-outside-the-sandbox).
- Skills → Permissions: skill `allowed-tools` pre-approval ignored under `allowManagedPermissionRulesOnly` (most sources) and for personal/project skills with `hooks` under `strictPluginOnlyCustomization.hooks`; `Skill(skill:<name>)` deny rules; `skillOverrides` doesn't apply to plugin skills (https://code.claude.com/docs/en/settings-reference.md).
- Subagents → Permissions: `Agent(Name)` deny; `Agent(model:opus)` param rules; frontmatter `permissionMode: bypassPermissions` ignored when bypass disabled; `permissionMode` ignored in auto mode; inline `mcpServers`/frontmatter hooks in repo agents not used before trust (https://code.claude.com/docs/en/permissions.md).
- MCP → Trust: `.mcp.json` servers asked about in interactive untrusted folders but connected without asking in `-p`/SDK; `headersHelper` not run before trust (https://code.claude.com/docs/en/permissions.md#what-runs-before-you-trust-a-folder).
- Managed settings → Embedding hosts/SDK: SDK `managedSettings` = parent settings, filtered; dropped under admin tier unless `parentSettingsBehavior:"merge"` (https://code.claude.com/docs/en/settings-reference.md#parentsettingsbehavior).
- Settings → Cloud sessions: only shared project settings (single repo) and server-managed settings reach cloud; multi-repo reads only `enabledPlugins` & `extraKnownMarketplaces` (https://code.claude.com/docs/en/settings.md#settings-in-cloud-sessions).
- Settings → Status line / file suggestion: gated by `disableAllHooks`, `allowManagedHooksOnly`, `--safe-mode`, folder trust (https://code.claude.com/docs/en/settings-reference.md#status-line-and-file-suggestion-gates).
- Additional dirs → Config: `--add-dir` loads skills/commands/agents and `enabledPlugins`/`extraKnownMarketplaces`; settings `additionalDirectories` loads nothing (https://code.claude.com/docs/en/permissions.md#additional-directories-grant-file-access-not-configuration).

### Environments, models & interface (`07-env-model-interface`)

- Output styles → Plugins: plugins ship styles in `output-styles/`; `force-for-plugin: true` overrides user `outputStyle`; first loaded plugin wins (https://code.claude.com/docs/en/output-styles#frontmatter-reference)
- Output styles → Subagents: apply to main conversation and forks only; other subagents use their own system prompt (https://code.claude.com/docs/en/output-styles#how-output-styles-work)
- Themes → Plugins: `/theme` lists themes contributed by installed plugins (link plugins/components#themes-and-output-styles) (https://code.claude.com/docs/en/terminal-config#create-a-custom-theme)
- Themes → Subagents: subagent `color:` frontmatter maps to `<color>_FOR_SUBAGENTS_ONLY` tokens (https://code.claude.com/docs/en/terminal-config#create-a-custom-theme)
- Themes → Mods: `composerSidebarBackground` colors mod panes; mod `Image` needs tmux passthrough (https://code.claude.com/docs/en/terminal-config)
- Keybindings → Mods: contexts `AbovePrompt`, `AbovePromptInput`, `AbovePromptSelect`, `Pane`, `PaneField`; actions `abovePrompt:*`, `pane:*` (https://code.claude.com/docs/en/keybindings#above-prompt-actions)
- Keybindings → Slash commands: `command:<name>` action runs `/<name>` (https://code.claude.com/docs/en/keybindings#chat-actions)
- Keybindings → Built-in mod `cc-plugin-diff`: draws diff panel and handles `app:cycleDiffBase` etc.; disabling it in `/plugin` restores legacy diff viewer (https://code.claude.com/docs/en/keybindings#diff-panel-actions)
- Status line → Hooks policy: gated by workspace trust, `disableAllHooks`, `allowManagedHooksOnly` like hooks (https://code.claude.com/docs/en/statusline#troubleshooting)
- Status line → Voice/footer: custom status line hides `? for shortcuts` and voice hint (https://code.claude.com/docs/en/statusline)
- Status line → Model/fast/effort/prompt caching/rate limits/apps gateway: exposes these in JSON (https://code.claude.com/docs/en/statusline#available-data)
- Model selection → Hooks: `PreModelSwitch` hooks can block/ask; managed plugin hook load failure bypasses them (https://code.claude.com/docs/en/model-config#setting-your-model)
- Model selection → Subagents/skills: `model`/`effort` frontmatter subject to `availableModels`; `/model` switch reaches inheriting subagents (https://code.claude.com/docs/en/model-config#restrict-model-selection)
- Effort → Skills/subagents: `effort` frontmatter overrides during run; caps still apply (https://code.claude.com/docs/en/model-config#set-the-effort-level)
- Ultracode → Workflows: ultracode orchestrates dynamic workflows; unavailable when workflows off (https://code.claude.com/docs/en/model-config#adjust-effort-level)
- Advisor → Subagents: inherit advisor, pairing check per subagent model (https://code.claude.com/docs/en/advisor#choose-an-advisor-model)
- Advisor → availableModels: excluded advisor not invoked; `--advisor` exits (https://code.claude.com/docs/en/advisor)
- Fast mode → availableModels/managed settings: `fastMode: false`, `fastModePerSessionOptIn` (https://code.claude.com/docs/en/fast-mode#requirements)
- Code Mode → Hooks: PreToolUse on `REPL` (`tool_input.code`), PostToolUse on `REPL` with `updatedToolOutput` redaction; `UserPromptSubmit` no longer sees code output; `onFailure` behavior (https://code.claude.com/docs/en/code-mode#check-code-output-with-a-hook)
- Code Mode → Permissions/Sandbox: rules under real tool names, `ask: ["REPL"]`; sandbox covers shell only (https://code.claude.com/docs/en/code-mode#permissions-and-long-running-code)
- Code Mode → Mods/Plugins: mods that hook tool calls need v2.1.327+; incompatible plugins block start (https://code.claude.com/docs/en/code-mode#requirements)
- Code Mode → OpenTelemetry: `repl_`/`toolu_cc_` IDs; `claude_code.tool.execution` spans (https://code.claude.com/docs/en/code-mode#monitor-code-mode-with-opentelemetry)
- Voice → Keybindings: `voice:pushToTalk` in Chat context (https://code.claude.com/docs/en/voice-dictation#rebind-the-dictation-key)
- Voice → `language` setting: shared with Claude response language (https://code.claude.com/docs/en/voice-dictation#change-the-dictation-language)
- Terminal notifications → Notification hooks: hooks run alongside built-in notification (https://code.claude.com/docs/en/terminal-config#play-a-sound-with-a-notification-hook)
- Accessibility → Fullscreen: screen reader mode forces classic renderer (https://code.claude.com/docs/en/accessibility)
- Cloud environments → SessionStart hooks: repo hooks run each session; setup scripts cached (https://code.claude.com/docs/en/cloud-environments#setup-scripts-vs-sessionstart-hooks)
- Cloud environments → Plugins/skills/MCP: repo `.claude/skills|agents|commands`, `.mcp.json` carry over; user-scope plugins/MCP don't; `extraKnownMarketplaces` not added in hosted envs; claude.ai-enabled skills auto-load (https://code.claude.com/docs/en/cloud-environments#what-carries-over-from-your-setup)
- Cloud environments → MCP connectors: traffic via Anthropic servers, bypasses network allowlist (https://code.claude.com/docs/en/cloud-environments#network-access)
- Self-hosted → Claude Code hooks: control plane supplies hooks (python3) in `hooks/.ccr-launcher/`; Stop-hook nudge & E2E capture are runner-seeded settings hooks (https://code.claude.com/docs/en/self-hosted-environments-configuration#how-each-sessions-config-is-assembled)
- Self-hosted → Managed settings: runner image managed-settings.json; server-managed not delivered for Bedrock/AP runners; `forceRemoteSettingsRefresh` (https://code.claude.com/docs/en/self-hosted-environments-configuration)
- Self-hosted → MCP: host `.claude.json` mcpServers seeded; `managed-mcp.json` exclusive; `managedMcpServers`; `allowedMcpServers`/`deniedMcpServers` filter connectors (https://code.claude.com/docs/en/self-hosted-environments-configuration#mcp-servers)
- Self-hosted → Plugins: `enabledPlugins` & `extraKnownMarketplaces` from repo settings honored unless `--trust-workspace false`; `FORCE_AUTOUPDATE_PLUGINS`; npm/downloads egress for plugin installs (https://code.claude.com/docs/en/self-hosted-environments-configuration#repository-settings-in-sessions-with-several-repositories)
- Self-hosted → Auto mode: server-side classifier review check; `--server-auto-mode-lists` (https://code.claude.com/docs/en/self-hosted-environments-reference#auto-mode-rule-lists)
- Model config → Cloud sessions: `/autocompact` saved to account; server rejects excluded models at session start (https://code.claude.com/docs/en/model-config#save-an-auto-compact-window-for-cloud-sessions)

### Troubleshooting & errors (`08-troubleshooting`)

- Hooks → permissions: Bash deny rules aren't a security boundary; use PreToolUse hooks for robust blocking (https://code.claude.com/docs/en/debug-your-config.md#check-common-causes)
- Hooks → settings loading: a matcher array under PreToolUse/PermissionRequest/PreSkillShellCommand invalidates the whole file's hooks (https://code.claude.com/docs/en/debug-your-config.md#check-hooks)
- Skills → hooks: skill-frontmatter hooks register only when the skill is invoked (https://code.claude.com/docs/en/debug-your-config.md#check-hooks)
- Skills → PreSkillShellCommand hook: can block/allow injected `` !`cmd` `` (`Not run in /<name>`, `Ran anyway`) (https://code.claude.com/docs/en/errors.md#find-your-error)
- Hooks/mods → auto mode: PreToolUse `updatedInput` after server review causes denial (https://code.claude.com/docs/en/errors.md#a-hook-changed-this-calls-input-after-auto-mode-reviewed-it)
- PermissionRequest hook → headless auto mode: allows actions when classifier transcript exceeds context and no permission host (https://code.claude.com/docs/en/errors.md#auto-mode-cannot-determine-the-safety-of-an-action)
- PreToolUse hook/mod on Edit/Write → artifacts: disables one-step artifact updates (https://code.claude.com/docs/en/errors.md#refusing-to-apply-edits-a-hook-is-configured-for-file-edits-in-this-session)
- Elicitation hook → MCP: answers server questions in `-p` runs (https://code.claude.com/docs/en/errors.md#mcp-tool-call-timed-out-with-the-servers-question-unanswered)
- SessionStart/Setup hooks → IDE/SDK startup timeout (https://code.claude.com/docs/en/errors.md#subprocess-initialization-did-not-complete-within-60000ms)
- PreModelSwitch hooks → `/model`, SDK `setModel()`, Remote Control model picks; managed plugin hook delivery (https://code.claude.com/docs/en/errors.md#model-switch-was-blocked-by-a-premodelswitch-hook)
- Hook/SDK permission updates with `session` destination → `/tui` renderer switch refused (https://code.claude.com/docs/en/errors.md#cannot-switch-renderers-in-this-session)
- Plugins → MCP: plugin MCP full tool name includes plugin name (128-char limit); plugin stdio failures cached 15 min (https://code.claude.com/docs/en/errors.md#mcp-tool-name-over-128-characters)
- Plugin `userConfig` → hooks/monitors/MCP headersHelper: no shell-form substitution; env `CLAUDE_PLUGIN_OPTION_<KEY>` (https://code.claude.com/docs/en/errors.md#plugin-command-references-user-config)
- Managed `strictPluginOnlyCustomization` → MCP: only plugin-provided servers load (https://code.claude.com/docs/en/errors.md#cannot-add-mcp-server-when-managed-settings-allow-only-plugin-servers)
- Workspace trust → MCP headersHelper, project allow rules, teammate agent definitions, Remote Control, background sessions, ultrareview (multiple errors.md entries)
- `/logout` → MCP OAuth logins and plugin sensitive values cleared (https://code.claude.com/docs/en/troubleshoot-install.md#not-logged-in-or-token-expired)
- Customizations (CLAUDE.md, skill, subagent prompt, output style, MCP tool description) → `reasoning_extraction` refusals (https://code.claude.com/docs/en/errors.md#safeguards-flagged-a-request-for-claudes-reasoning)
- Subagents → model restrictions: org restriction substitutes subagent/skill/command `model` frontmatter (https://code.claude.com/docs/en/errors.md#model-is-restricted-by-your-organizations-settings)
- Output styles → Remote Control: only built-in styles selectable remotely; style saved to `.claude/settings.local.json` (https://code.claude.com/docs/en/errors.md#custom-output-styles-cant-be-selected-over-remote-control)
- Agent SDK → MCP: `reconnectMcpServer()`/`reconnect_mcp_server()`, `toggleMcpServer()`/`toggle_mcp_server()`, `onElicitation`, `startup().initializeTimeoutMs`, `supportedModels()`, `setModel()`/`set_model()`, `settingSources`, `applyFlagSettings()` (errors.md various)
- Read deny rules → Edit/Write tools and memory file loading (https://code.claude.com/docs/en/errors.md#file-is-covered-by-a-read-deny-rule, #instruction-file-not-loaded)
- LLM gateways → Remote Control unavailable, auto mode classifier denials, tool-search 400/401 (errors.md)

### Administration, deployment, gateways, security (`09-administration`)

- Managed settings → plugins: `strictKnownMarketplaces`, `blockedMarketplaces`, `disableSideloadFlags` (rejects `--plugin-dir`, `--plugin-url`, `--agents`, `--mcp-config`), `disableCommandPluginSources`, `pluginSuggestionMarketplaces`, `pluginTrustMessage`, `strictPluginOnlyCustomization`, `syncClaudeAiPlugins/Skills`, `enabledPlugins` fail-closed handling (https://code.claude.com/docs/en/managed-settings.md#keys-only-a-managed-source-can-set).
- strictPluginOnlyCustomization → skills/agents/hooks/MCP: blocks user/project sources so only plugins provide them; skills-directory plugins stop loading; `managedMcpServers` still load (https://code.claude.com/docs/en/managed-mcp.md).
- Hooks ↔ managed settings: `allowManagedHooksOnly`, `allowedHttpHookUrls`, `httpHookAllowedEnvVars`; server-delivered hooks require user approval dialog; `ConfigChange` hooks audit local settings edits but not server-managed/MDM changes and can't block `policy_settings` (https://code.claude.com/docs/en/server-managed-settings.md#security-considerations).
- Hooks ↔ OTel: `tool_use_id` in hook payloads joins `tool_result`/`tool_decision` events & spans; `hook_registered`/`hook_execution_*` events; `PermissionDenied` hook receives auto-mode denials (https://code.claude.com/docs/en/monitoring-usage.md, https://code.claude.com/docs/en/auto-mode-config.md).
- Hooks ↔ cost: PreToolUse `updatedInput` used to trim tool output (https://code.claude.com/docs/en/costs.md#offload-processing-to-hooks-and-skills).
- Plugins ↔ OTel: `plugin_loaded`, `plugin_installed` events; `plugin.name` redacted to `third-party` unless official; only official-marketplace plugin hooks can emit `hook_plugin_metrics`; mods' `$.model` calls attributed via `query_source` `plugin_model_*` (https://code.claude.com/docs/en/monitoring-usage.md).
- Plugins ↔ managed-mcp.json: exclusive control suppresses plugin MCP servers (https://code.claude.com/docs/en/managed-mcp.md#exclusive-control-with-managed-mcp-json).
- Mods ↔ managed MCP: mod-added tools server still loads under managed-mcp.json; block via stopping user-installed mods (https://code.claude.com/docs/en/managed-mcp.md).
- Agent SDK ↔ managed settings: SDK sessions always load managed settings even with `settingSources` excluding others; SDK `managedSettings` option = parent settings; `resolveSettings()` exposes `policyOrigin` (https://code.claude.com/docs/en/claude-apps-gateway.md#deliver-policy-to-claude-desktop-sessions).
- Agent SDK ↔ gateways: TS `options.env` replaces env; Python merges; SDK sessions on gateway-signed-in machine use gateway session (https://code.claude.com/docs/en/llm-gateway-connect.md#agent-sdk).
- Agent SDK ↔ OTel: inbound `TRACEPARENT`/`TRACESTATE` parent spans in SDK/-p sessions (https://code.claude.com/docs/en/monitoring-usage.md#traces-beta).
- Claude apps gateway → managed settings: gateway policies are remote managed settings ranked first; replace claude.ai server-managed; gateway pushes OTEL env, `modelPricing`; client login keys must come from device sources (https://code.claude.com/docs/en/claude-apps-gateway-config.md).
- Claude apps gateway → spend limits → /usage & status line `rate_limits.spend_limit` (https://code.claude.com/docs/en/claude-apps-gateway-spend-limits.md).
- Gateways ↔ HIPAA: any gateway/3P provider session ineligible (https://code.claude.com/docs/en/hipaa-setup.md).
- Gateways ↔ features: custom `ANTHROPIC_BASE_URL` disables Remote Control; skips server-managed fetch; org-disabled workflows still run (https://code.claude.com/docs/en/llm-gateway.md#keep-dynamic-workflows-off-in-gateway-sessions).
- Telemetry opt-out ↔ feature flags: `DISABLE_TELEMETRY`/NONESSENTIAL disable feature-flag fetching → Remote Control, `/auto-mode-setup` (pre-2.1.304) unavailable (https://code.claude.com/docs/en/data-usage.md#telemetry-services).
- Sandbox ↔ permissions: sandbox covers Bash; file/web tools need permission rules; hooks & MCP servers run unsandboxed (https://code.claude.com/docs/en/sandbox-admin-config.md#plan-for-tools-and-commands-that-run-unsandboxed).
- Auto mode ↔ permissions: ask/deny rules evaluated before classifier; `autoMode` not read from project settings (https://code.claude.com/docs/en/auto-mode-config.md).
- Corporate launcher ↔ agent view/Remote Control/agent teams: wraps supervisor & spawned processes; `CLAUDE_CODE_SHELL_PREFIX` wraps Bash/hook/MCP commands instead (https://code.claude.com/docs/en/corporate-launcher.md).
- Network settings ↔ background agents: supervisor inherits first shell env → set network vars in settings `env` (https://code.claude.com/docs/en/network-config.md#apply-network-settings-to-background-agents).
- Desktop ↔ managed MCP lists: Desktop applies allowed/denied lists to Code tab local servers (v5.1231.0+), `desktopMcpServersListScope` (https://code.claude.com/docs/en/managed-mcp.md).
- ZDR ↔ analytics: contribution metrics unavailable; cloud sessions/RC/feedback/artifacts disabled (https://code.claude.com/docs/en/zero-data-retention.md).
- Cost ↔ skills/plugins/subagents: cost/token counters carry `skill.name`, `plugin.name`, `agent.name`, `mcp_server.name`; /usage attribution breakdown (https://code.claude.com/docs/en/costs.md#plan-usage-breakdown).

### Reference (CLI, commands, env vars, tools, hooks) (`11-reference`)

- Plugins → Hooks: plugin `hooks/hooks.json` merges with user/project hooks; `${CLAUDE_PLUGIN_ROOT}`/`${CLAUDE_PLUGIN_DATA}` exported; `${user_config.*}` only in exec form, else `$CLAUDE_PLUGIN_OPTION_<KEY>` (https://code.claude.com/docs/en/hooks#exec-form-and-shell-form).
- Plugins → MCP → Hooks: plugin MCP tools named `mcp__plugin_<plugin>_<server>__<tool>`; mcp_tool hook `server` = `plugin:<plugin>:<server>` (https://code.claude.com/docs/en/hooks#match-mcp-tools).
- Plugin subagents → SubagentStart/Stop matchers: `^my-plugin:reviewer$` (https://code.claude.com/docs/en/hooks#subagentstart).
- Skills → Hooks: frontmatter hooks registered on invocation; `once` only honored there; per-source 1,024 hooks / 16,384 matcher chars; `strictPluginOnlyCustomization` keeps only plugin/bundled/managed skill hooks (https://code.claude.com/docs/en/hooks#hooks-in-skills-and-agents).
- Skills → PreSkillShellCommand: injected `!` commands gated here, not PreToolUse; UserPromptExpansion covers direct `/skill` typing (https://code.claude.com/docs/en/hooks#preskillshellcommand).
- Subagent frontmatter → Hooks: `Stop` converted to `SubagentStop`; trust required (https://code.claude.com/docs/en/hooks#hooks-in-skills-and-agents).
- Hooks → Permissions: hook `allow` can't override deny/ask rules; `updatedPermissions` writes rules to settings; Monitor/Bash rule interplay (https://code.claude.com/docs/en/hooks#pretooluse-decision-control).
- Hooks → Auto mode: `classifierContext`, PermissionDenied `retry`, updatedInput re-review (https://code.claude.com/docs/en/hooks#posttooluse-decision-control).
- Hooks → Agent SDK: deferred tool calls, `initialUserMessage`, SDK callback hooks time out = block (https://code.claude.com/docs/en/hooks#defer-a-tool-call-for-later).
- Hooks → Channels/Notifications: `plugin_notification` from mods; channel permission relay parallel to PermissionRequest (https://code.claude.com/docs/en/channels-reference#relay-permission-prompts).
- Channels → Plugins: packaged as plugins, enabled with `--channels plugin:<n>@<m>`; allowlist `allowedChannelPlugins` (https://code.claude.com/docs/en/channels-reference#package-as-a-plugin).
- Monitor tool → Plugins: plugins can declare auto-starting monitors (https://code.claude.com/docs/en/tools-reference#monitor-tool).
- LSP tool → Plugins: code intelligence plugins supply server config (https://code.claude.com/docs/en/tools-reference#lsp-tool-behavior).
- web-fetch subagent → Hooks: only managed SubagentStart/Stop hooks run; PreToolUse on Agent can block fetches (https://code.claude.com/docs/en/tools-reference#rules-hooks-and-claudemd-with-the-web-fetch-subagent).
- Checkpointing → Hooks/Subagents: edits by Bash, hooks, or background subagents not rewound (https://code.claude.com/docs/en/checkpointing#limitations).
- Env vars → Hooks: `CLAUDE_CODE_SESSIONEND_HOOKS_TIMEOUT_MS`, `CLAUDE_CODE_STOP_HOOK_BLOCK_CAP`, `CLAUDE_ENV_FILE`, `CLAUDE_CODE_SHELL_PREFIX` (wraps hook commands), `CLAUDE_CODE_DISABLE_PERMISSION_PROMPT_NOTIFY_HOOKS` (https://code.claude.com/docs/en/env-vars).
- Feature-flag fetching → channels, MCP tasks, skills from MCP, plugin sync, Monitor (v2.1.310+) (https://code.claude.com/docs/en/env-vars#features-that-need-feature-flag-fetching).
- `/goal` → Stop hooks (built-in prompt-based Stop hook) (https://code.claude.com/docs/en/hooks#stop).

### Agent SDK (`12-agent-sdk`)

B = https://code.claude.com/docs/en/agent-sdk/
- settingSources -> CLAUDE.md, rules, skills, commands, agents, settings hooks, permission rules, `.mcp.json`, output styles: all load only when the matching source is enabled; `[]` disables them but NOT managed policy, `~/.claude.json`, auto memory, claude.ai connectors (B+claude-code-features.md).
- Plugins -> skills/agents/hooks/MCP: `plugins` option loads a plugin dir independent of settingSources; plugin skills namespaced `plugin:skill`; plugin MCP server names `plugin_...` / `plugin:<p>:<s>` (B+plugins.md, B+mcp.md, B+typescript.md#mcpserverprovenance).
- Plugin mods -> permissions & tool search: a mod can approve calls even in dontAsk and defer/upfront-load tools (B+permissions.md, B+tool-search.md).
- Shell hooks (settings) <-> programmatic hooks: run side by side; both fire in subagents (B+claude-code-features.md).
- Hooks -> permissions: PreToolUse runs first; deny blocks even in bypass; allow doesn't skip deny/ask rules; `defer` ends turn with `tool_deferred` (B+permissions.md, B+hooks.md).
- PermissionRequest hook -> canUseTool: hook can decide before callback; with `permissionPrompts: 'none'` it is the only route to allow (B+permissions.md).
- canUseTool -> AskUserQuestion: questions arrive through the permission callback; must include tool in `tools` (B+user-input.md).
- Hooks `additionalContext` / UserPromptSubmit -> system prompt: used to change instructions mid-session since prompt is recorded (B+modifying-system-prompts.md).
- Custom tools -> tool search: SDK MCP tools deferred by default; `alwaysLoad` exempts (B+custom-tools.md).
- Custom tools `permission_policy: always_ask` -> auto/plan modes: classifier may approve unless `destructiveHint: true` (B+typescript.md#mcpservertoolpolicy).
- Subagents -> permission modes: inherit plan/acceptEdits/auto/bypass from parent; definition `bypassPermissions` never applied (B+permissions.md).
- Subagents -> budget: spend counts toward `maxBudgetUsd`; cap blocks new subagents and stops background ones (B+agent-loop.md, B+subagents.md).
- Subagents -> file checkpointing: subagent edits not tracked (B+file-checkpointing.md).
- Subagents -> streaming: stream events never include subagent deltas; use `forwardSubagentText` / `agent_id` (B+streaming-output.md, B+typescript.md).
- SessionStore -> file checkpointing / persistSession:false: incompatible (startup throw) (B+session-storage.md).
- SessionStore -> hosting hybrid pattern: required for ephemeral containers (B+hosting.md).
- Sessions -> cost: resumed calls report cumulative session spend (CLI v2.1.277+) (B+cost-tracking.md).
- Structured outputs -> streaming: JSON streams as unvalidated StructuredOutput tool input (B+streaming-output.md).
- Sandbox -> permissions: `dangerouslyDisableSandbox` requests go through permission flow; bypass + allowUnsandboxedCommands = silent escape (B+typescript.md#permissions-fallback-for-unsandboxed-commands).
- Observability -> hooks: `claude_code.hook` spans need detailed beta tracing; app spans propagate via TRACEPARENT into CLI and Bash commands (B+observability.md).
- Model switch -> auto mode: unsupported model drops session to default mode (B+permissions.md); also invalidates prompt cache (B+configuration.md).
- Output styles -> settings: TS set via `settings.outputStyle`, `updateSettings("localSettings")`, `reloadOutputStyles()` (B+typescript.md).
- Task tools -> allowedTools: naming a task tool in allowedTools opts the session in (B+todo-tracking.md).
- Python SDK -> TS SDK: Python lags in hook events, control methods, message types (see synthesis table in section 2).

### External sources (GitHub, MCP spec, API docs, third-party) (`13-external`)

- Plugins -> claude-plugins-official: Anthropic plugins developed there; anthropics/claude-code's `claude-code-plugins` marketplace re-lists 12 of them via `git-subdir` sources (https://github.com/anthropics/claude-code/blob/main/plugins/README.md).
- Marketplaces -> Skills: a skills-only repo becomes installable via `strict:false` + `skills[]` (anthropics/skills, claude-plugins-official README).
- Hooks -> Mods: one `hooks/hooks.json` can hold both classic hooks and function-hook `modules` (claude-security, code-modernization).
- Mods -> Plugins: mods are plugins; outside plugins depending on a mod's noun list it under `dependencies` and get its types in `.claude-plugin/types` (mods/README).
- Mods (sec-default) -> Managed settings: org prepend/append tiers wrap user plugins; managed `prependPlugins`/`enabledPlugins` control seating (mods/README).
- Telemetry mod -> Official marketplace: only built-in or "official" plugins may log rows (mods/telemetry/README).
- Agent Skills spec -> Claude Code skills: Claude Code uses SKILL.md format plus its own extra frontmatter; API adds reserved-word rule (`anthropic`, `claude`) (agentskills.io; platform agent-skills overview).
- API Skills <-> Claude Code skills: no sync; pre-built docx/pdf/pptx/xlsx skills not in Claude Code (platform agent-skills overview).
- Agent SDK -> Claude Code CLI: TS SDK 0.3.N tracks CLI 2.1.N; Python SDK bundles CLI (READMEs/CHANGELOGs).
- Agent SDK -> MCP SDK: TS SDK moving peer dep from `@modelcontextprotocol/sdk` v1 to `@modelcontextprotocol/server` v2 (TS CHANGELOG 0.3.340).
- MCP 2026-07-28 -> Claude Code: v2 runtime speaks it; channels (`claude/channel`) not registered on it; tasks extension used (notes/04 citing https://code.claude.com/docs/en/mcp).
- MCP connector (API) vs Claude Code MCP: API connector supports only tools over public HTTPS; Claude Code supports stdio/http/sse/ws, resources, prompts, elicitation (platform mcp-connector; notes/04).
- Claude Tag -> Claude Code: same engine; repo CLAUDE.md, rules and skills load; hooks and `.mcp.json` don't; plugins with `.mcp.json` work if attached by admin (claude.com/docs/claude-tag/...).
- Claude Tag skills repo -> Plugin marketplaces: an org skills repo is a Claude Code plugin marketplace synced to claude.ai (≤512 MiB archive) (claude.com/docs/claude-tag/admins/skills-repo).
- security-guidance plugin -> Claude Tag: available as an attachable plugin (claude.com/docs/claude-tag/admins/add-connections).
