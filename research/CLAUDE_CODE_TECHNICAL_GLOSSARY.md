# Claude Code: Technical Glossary

> Stage 1 research deliverable 4 of 5, compiled 2026-12-14. Terms, technologies, components,
> APIs and concepts gathered by the 13 research groups from the official documentation
> (https://code.claude.com/docs/en/, including the official glossary page
> https://code.claude.com/docs/en/glossary) and official external sources. Where groups defined a
> term differently, up to three definitions are kept (continuation rows marked ″). The Source
> column gives the documentation page.

Companion documents: [Complete research](CLAUDE_CODE_COMPLETE_DOCUMENTATION_RESEARCH.md) ·
[Feature matrix](CLAUDE_CODE_FEATURE_COVERAGE_MATRIX.md) ·
[Architecture](CLAUDE_CODE_ARCHITECTURE_AND_RELATIONSHIPS.md) ·
[Coverage checklist](CLAUDE_CODE_DOCUMENTATION_COVERAGE.md)

300 unique terms merged from 12 research groups.

## A

| Term | Definition | Source |
|---|---|---|
| `act` chain | RFC 8693 delegation chain creator → runner → pool → secret creator | https://code.claude.com/docs/en/self-hosted-environments-identity#the-act-chain |
| Adaptive thinking | Model decides how much to think, steered by effort | https://platform.claude.com/docs/en/about-claude/models/overview |
| Admin source | Remote, MDM/OS, or managed file source (not HKCU) | https://code.claude.com/docs/en/managed-settings.md#how-claude-code-combines-managed-sources |
| Advisor | Second, typically stronger model consulted at key moments; enable via `/advisor`; experimental | https://code.claude.com/docs/en/glossary.md#advisor |
| Advisor tool | Server tool consulting a stronger model with full conversation | https://code.claude.com/docs/en/advisor |
| AgentDefinition | Programmatic subagent config (description, prompt, tools, model...) | https://code.claude.com/docs/en/agent-sdk/subagents.md |
| Agentic coding | AI reads files, runs commands, makes changes autonomously, vs text-only chat assistants | https://code.claude.com/docs/en/glossary.md#agentic-coding |
| Agentic harness | Tools, context management, execution environment turning a model into an agent; Claude Code is the harness | https://code.claude.com/docs/en/glossary.md#agentic-harness |
| Agentic loop | Gather context, take action, verify, repeat; interruptible; extension points plug into phases | https://code.claude.com/docs/en/glossary.md#agentic-loop |
| Agent Proxy | Network layer injecting credentials into outbound requests outside the sandbox | https://claude.com/docs/claude-tag/concepts/glossary |
| Agent proxy / Security proxy / GitHub proxy | Anthropic proxies on hosted session egress | https://code.claude.com/docs/en/cloud-environments#github-proxy |
| Agent SDK | Library running the Claude Code binary with its tools, loop, permissions, sessions, hooks | https://code.claude.com/docs/en/agent-sdk/overview.md |
| Agent Skill | Folder with SKILL.md (+ scripts/, references/, assets/) | https://agentskills.io/specification |
| AGENTS.md | Project instruction file for AI agents; read when no CLAUDE.md (configurable); v2.1.277+ | https://code.claude.com/docs/en/glossary.md#agents-md |
| Agent teams | Independent sessions (teammates) coordinated by a team lead; experimental, disabled by default | https://code.claude.com/docs/en/glossary.md#agent-teams |
| Agent view | Screen to start background sessions and see which need input; `claude agents`; research preview | https://code.claude.com/docs/en/glossary.md#agent-view |
| Agent view / supervisor | Background session manager and service | https://code.claude.com/docs/en/errors.md#background-session-errors |
| Always-on cost | Tokens from names+descriptions(+when_to_use) added to every session | https://code.claude.com/docs/en/plugins/measure |
| Ambient task | Task not part of session work; exclude from activity indicators | https://code.claude.com/docs/en/agent-sdk/typescript.md#sdktaskstartedmessage |
| Anthropic-managed git (git proxy) | Anthropic serves git for github.com sessions | https://code.claude.com/docs/en/self-hosted-environments-deploy#use-the-anthropic-git-proxy |
| Anthropic profile | Credential profile selected by `ANTHROPIC_PROFILE` or discovered | https://code.claude.com/docs/en/errors.md#anthropic-profile-login-expired |
| ″ | Named credential config in Anthropic config dir (`user_oauth` or `oidc_federation`) | https://code.claude.com/docs/en/authentication.md#anthropic-profiles-and-federation-credentials |
| App permission tiers | View only / Click only / Full access for computer use | https://code.claude.com/docs/en/desktop.md |
| Artifact | Live interactive page published to a private claude.ai URL; updates in place; same gallery as claude.ai artifacts | https://code.claude.com/docs/en/glossary.md#artifact |
| Auto-allow | Sandbox mode approving most sandboxed Bash commands (`autoAllowBashIfSandboxed`) | https://code.claude.com/docs/en/sandbox-setup.md#choose-a-sandbox-mode |
| Auto-compact window | How full the context can get before compaction; `auto` tuned per model (400K on native-1M) | https://code.claude.com/docs/en/model-config#context-window-and-auto-compaction |
| Auto-fix | Claude watches a PR and responds to CI failures and review comments | https://code.claude.com/docs/en/claude-code-on-the-web.md |
| Automatic model fallback | Content-classifier-triggered re-run on another model | https://code.claude.com/docs/en/model-config#automatic-model-fallback |
| ″ | Session moves to flagged category's fallback model (Fable, Opus 5.5, Sonnet 5.5, Opus 5) | https://code.claude.com/docs/en/errors.md#responses-seem-lower-quality-than-usual |
| Auto memory | Claude-written notes per git repo under `~/.claude/projects/`; MEMORY.md first 200 lines/25 KB loaded | https://code.claude.com/docs/en/glossary.md#auto-memory |
| Auto mode | Permission mode where a classifier reviews actions; still asks on explicit ask rules; blocks scope escalation, untrusted infra, prompt injection; default start mode v2.1.283+ | https://code.claude.com/docs/en/glossary.md#auto-mode |
| Auto-verify | Claude verifies its changes in preview after editing | https://code.claude.com/docs/en/desktop.md |

## B

| Term | Definition | Source |
|---|---|---|
| Background session | Session running without an attached terminal; `claude --bg` or `/background` | https://code.claude.com/docs/en/glossary.md#background-session |
| ″ | Session hosted by supervisor, listed in agent view | https://code.claude.com/docs/en/agent-view |
| Bare mode | `--bare`: no hooks, skills, commands, subagents, MCP, auto memory, CLAUDE.md (except `--add-dir` skills); for CI | https://code.claude.com/docs/en/glossary.md#bare-mode |
| ″ | `--bare` skipping auto-discovery | https://code.claude.com/docs/en/headless#start-faster-with-bare-mode |
| ″ | `--bare`/`CLAUDE_CODE_SIMPLE`: no auto-discovery of hooks, skills, MCP, CLAUDE.md | https://code.claude.com/docs/en/cli-reference |
| Browser pane | Desktop's built-in tabbed browser with a clean profile | https://code.claude.com/docs/en/desktop.md |
| Budget headroom | Spend can exceed `maxBudgetUsd` by one response + running subagents | https://code.claude.com/docs/en/agent-sdk/agent-loop.md#budget-headroom |
| Built-in guard | `cc-plugin-sec-default` protecting org-managed config | https://code.claude.com/docs/en/plugins/mods/overview#what-a-mod-can-reach |
| ″ | `sec-default@builtin` policy mod loaded ahead of user mods | https://code.claude.com/docs/en/plugins/mods/admin |
| Bundle | Named set of connectors, repositories, domains, plugins and instructions | https://claude.com/docs/claude-tag/admins/add-connections |
| Bundled skill | Prompt-based skill shipped with Claude Code | https://code.claude.com/docs/en/skills#bundled-skills |
| Bundled skills | Prompt-based playbooks shipped with Claude Code (`/batch`, `/code-review`, `/debug`, `/loop`) | https://code.claude.com/docs/en/glossary.md#bundled-skills |
| Bundle plugin | Plugin with only `name` + `dependencies` to install a curated set | https://code.claude.com/docs/en/plugins/dependencies |

## C

| Term | Definition | Source |
|---|---|---|
| CacheableResult | Results with `ttlMs` and `cacheScope` | https://modelcontextprotocol.io/specification/2026-07-28/changelog |
| Capabilities (init) | Protocol behaviors the CLI advertises, e.g. `interrupt_receipt_v1` | https://code.claude.com/docs/en/agent-sdk/typescript.md#sdksystemmessage |
| capability_rejected token | Stable error token gateways use so Claude Code can auto-recover | https://code.claude.com/docs/en/claude-apps-gateway-config.md#upstream-error-messages |
| Catch-up run | Single run of the most recently missed time within 7 days | https://code.claude.com/docs/en/desktop-scheduled-tasks.md |
| Champion | Engineer advocating adoption internally | https://code.claude.com/docs/en/champion-kit.md |
| Channel | MCP server pushing events into a running session; can be two-way; Telegram/Discord/iMessage research preview | https://code.claude.com/docs/en/glossary.md#channel |
| ″ | MCP server pushing events into a running session | https://code.claude.com/docs/en/channels |
| ″ | MCP server that pushes messages into a session | https://code.claude.com/docs/en/mcp#push-messages-with-channels |
| Channel memory | Notes kept per channel (plus workspace notes) | https://claude.com/docs/claude-tag/users/memory |
| Check-in | Each wakeup of a watch / goal background check | https://code.claude.com/docs/en/ship-command-troubleshooting |
| Checkpoint | Restore point per turn-starting prompt; file snapshots; `Esc Esc`/`/rewind`; saved with conversation | https://code.claude.com/docs/en/glossary.md#checkpoint |
| ″ | Restore point for files Claude edits, one per prompt | https://code.claude.com/docs/en/checkpointing |
| ″ | User-message UUID of a turn-starting prompt used as file restore point | https://code.claude.com/docs/en/agent-sdk/file-checkpointing.md |
| Chord | Space-separated keystroke sequence, 3s per step | https://code.claude.com/docs/en/keybindings#chords |
| Classic project | The earlier kind of claude.ai project, without threads | https://code.claude.com/docs/en/claude-projects.md |
| Classifier | Model-answered question a rule can read | https://code.claude.com/docs/en/approvals-classifiers |
| ″ | Separate model that reviews actions in auto mode | https://code.claude.com/docs/en/permission-modes.md |
| claude.ai connector | MCP server added in claude.ai, loaded for claude.ai logins | https://code.claude.com/docs/en/mcp#use-mcp-servers-from-claude-ai |
| Claude apps gateway | Enterprise gateway with spend caps, pooled budgets, own sign-in | https://code.claude.com/docs/en/errors.md#spend-limit-reached |
| ″ | Anthropic self-hosted gateway in `claude` binary with IdP sign-in, policies, telemetry | https://code.claude.com/docs/en/claude-apps-gateway.md |
| claude-code-hint | Stderr tag a CLI emits to recommend its plugin | https://code.claude.com/docs/en/plugins/cli-hints |
| `.claude` directory | Project config dir; user defaults at `~/.claude/` | https://code.claude.com/docs/en/glossary.md#claude-directory |
| CLAUDE.md | Persistent instructions loaded each session as user message after system prompt; concatenated; root survives compaction | https://code.claude.com/docs/en/glossary.md#claude-md |
| Claude Models on Google Cloud (Anthropic managed) | Anthropic-run Claude API via a GCP project | https://code.claude.com/docs/en/claude-models-on-google-cloud-anthropic-managed.md |
| Claude Platform on AWS | Anthropic-operated Claude API with AWS auth/IAM/Marketplace billing | https://code.claude.com/docs/en/claude-platform-on-aws.md |
| Claude Ship | PR-readiness agents: Code Review, PR Steward, Claude Approvals | https://code.claude.com/docs/en/glossary.md#claude-ship |
| ″ | Set of agents (Code Review, PR Steward, Claude Approvals) for GitHub PRs | https://code.claude.com/docs/en/claude-ship |
| Claude Tag | Claude in Slack channels with admin-governed access | https://code.claude.com/docs/en/claude-tag.md |
| ″ | Claude in Slack channels with admin-governed access, a Claude Code session per thread | https://claude.com/docs/claude-tag/overview |
| Cloud environment | Saved configuration for network access, env vars and setup scripts | https://code.claude.com/docs/en/web-quickstart.md |
| ″ | Configuration (network, vars, setup script) for cloud sessions | https://code.claude.com/docs/en/cloud-environments |
| Cloud scheduled task (routine) | Saved prompt + repos + connectors run by triggers | https://code.claude.com/docs/en/routines.md |
| Cloud session | Session on cloud infra (Anthropic-managed or self-hosted) that runs with laptop closed | https://code.claude.com/docs/en/glossary.md#cloud-session |
| ″ | A Claude Code session that runs on cloud infrastructure, Anthropic-managed by default or a self-hosted environment | https://code.claude.com/docs/en/claude-code-on-the-web.md |
| Code Mode | Experimental: Claude writes JavaScript making several tool calls in one step | https://code.claude.com/docs/en/glossary.md#code-mode |
| ″ | Experimental mode where Claude writes JS via `REPL` tool to make tool calls | https://code.claude.com/docs/en/code-mode |
| Command | `/name` instruction (built-in or `.claude/commands/`); also CLI subcommands and MCP `command` field (unrelated senses) | https://code.claude.com/docs/en/glossary.md#command |
| Command source | Plugin dir produced by a command on the user's machine (copy/link mode) | https://code.claude.com/docs/en/plugins/marketplace-reference#command-plugin-source |
| Compaction | Automatic summarization near auto-compact window; `/compact [focus]` | https://code.claude.com/docs/en/glossary.md#compaction |
| Computed version | Version used as update detector and cache key (manifest > entry > SHA/digest) | https://code.claude.com/docs/en/plugins/loading#how-claude-code-computes-the-version |
| Connector | MCP server on the claude.ai account; shows in `/mcp`; org-provisionable with per-tool controls | https://code.claude.com/docs/en/glossary.md#connector |
| Context window | Session working memory; `/context` | https://code.claude.com/docs/en/glossary.md#context-window |
| Contribution metrics | PR/LOC attribution via GitHub integration (public beta) | https://code.claude.com/docs/en/analytics.md |
| Corporate launcher | Mandatory wrapper for Claude Code's self-spawned processes | https://code.claude.com/docs/en/corporate-launcher.md |
| Critical-path removal | `rm`/`rmdir` of recognized critical paths; never auto-approved by allow rules | https://code.claude.com/docs/en/agent-sdk/permissions.md |
| Critical paths | Targets (root, home, working dir...) whose rm/rmdir can't be approved by rules/hooks | https://code.claude.com/docs/en/permission-modes.md#critical-paths |
| Cross-session messaging | Messages between local sessions via inbox sockets (`crossSessionInbound`) | https://code.claude.com/docs/en/errors.md#message-too-large-for-cross-session-delivery |

## D

| Term | Definition | Source |
|---|---|---|
| Deep link | `claude-cli://` URL opening a terminal session | https://code.claude.com/docs/en/deep-links |
| Default environment | Auto-created environment with Limited network access | https://code.claude.com/docs/en/web-quickstart.md |
| Defer (hook decision) | PreToolUse `defer` ends turn with `tool_deferred` for later resume | https://code.claude.com/docs/en/agent-sdk/hooks.md |
| Deferred tool call | PreToolUse `defer` pauses a `-p` run for later resume | https://code.claude.com/docs/en/hooks#defer-a-tool-call-for-later |
| Developer / provider credential | Gateway-issued per-dev credential vs gateway's single upstream credential | https://code.claude.com/docs/en/gateways.md |
| Discovery cache | Cached tool list so remote servers "connect on first use" | https://code.claude.com/docs/en/mcp#server-status-detail |
| Dispatch | Retired feature starting Desktop sessions from phone tasks | https://code.claude.com/docs/en/glossary.md#dispatch |
| ″ | Retired Desktop feature | https://code.claude.com/docs/en/desktop.md |
| `displayName` | UI label for a plugin, changeable unlike `name` | https://github.com/anthropics/claude-plugins-official |
| Dual-write | Local write first, then mirror to store | https://code.claude.com/docs/en/agent-sdk/session-storage.md#dual-write-architecture |
| Dynamic context injection | `` !`cmd` `` replaced by output before Claude reads the skill | https://code.claude.com/docs/en/skills#inject-dynamic-context |
| Dynamic workflow | Claude-written script running many subagents in background | https://code.claude.com/docs/en/glossary.md#dynamic-workflow |
| ″ | JS script orchestrating many subagents | https://code.claude.com/docs/en/workflows |

## E

| Term | Definition | Source |
|---|---|---|
| Effort level | Controls adaptive reasoning; Fable, Opus 4.6+, Sonnet 4.6+, Haiku 5.5 | https://code.claude.com/docs/en/glossary.md#effort-level |
| ″ | Controls adaptive reasoning: low/medium/high/xhigh/max | https://code.claude.com/docs/en/model-config#adjust-effort-level |
| Element tree | What `ui.render` returns | https://code.claude.com/docs/en/plugins/mods/interface#build-a-tree-from-elements |
| Elicitation | Server request for user input (form/URL) | https://code.claude.com/docs/en/mcp#respond-to-mcp-elicitation-requests |
| Endpoint-managed settings | MDM/OS policy and file-based managed settings stored on device | https://code.claude.com/docs/en/managed-settings.md#choose-a-delivery-mechanism |
| Entry name vs manifest name | Entry name = install/enable key; manifest name = component namespace | https://code.claude.com/docs/en/plugins/loading |
| Environment secret (environment key) | Shared credential runners register with; shown once; 365-day expiry | https://code.claude.com/docs/en/self-hosted-environments#key-concepts |
| Exec form / shell form | `args` present = spawn directly, no shell; absent = run via shell | https://code.claude.com/docs/en/hooks#exec-form-and-shell-form |
| Extended thinking | Step-by-step reasoning; via effort or `MAX_THINKING_TOKENS` on fixed-budget models | https://code.claude.com/docs/en/glossary.md#extended-thinking |

## F

| Term | Definition | Source |
|---|---|---|
| Fail closed (keys) | Invalid restrictive keys read as their restrictive value | https://code.claude.com/docs/en/managed-settings.md#keys-that-fail-closed |
| Fallback model chain | Ordered availability fallbacks, per turn, max 3 | https://code.claude.com/docs/en/model-config#fallback-model-chains |
| Fast mode | Same model, faster API configuration at higher price | https://code.claude.com/docs/en/fast-mode |
| Feature-flag fetching | Flags fetched from Anthropic that gate features | https://code.claude.com/docs/en/env-vars#features-that-need-feature-flag-fetching |
| Fire URL / `<routine-fire-payload>` | API trigger endpoint; the wrapper that marks fire text as untrusted | https://code.claude.com/docs/en/routines.md |
| First-byte deadline | Time to receive streaming response headers before abort/resend | https://code.claude.com/docs/en/errors.md#no-response-from-api |
| Force-enabled plugin | Plugin set `true` in managed `enabledPlugins` | https://code.claude.com/docs/en/settings-reference.md#allowmanagedhooksonly |
| Fork | Copy of conversation doing separate work, as subagent or separate session | https://code.claude.com/docs/en/glossary.md#fork |
| ″ | Subagent inheriting the full conversation | https://code.claude.com/docs/en/sub-agents#fork-the-current-conversation |
| Fork / forked subagent | Subagent inheriting full parent conversation | https://code.claude.com/docs/en/tools-reference#agent-tool-behavior |
| Fork mode | Setting letting Claude start forks; default on | https://code.claude.com/docs/en/sub-agents |
| Fork (session) | New session starting from a copy of another's history | https://code.claude.com/docs/en/agent-sdk/sessions.md |
| Fork (subagent) | Subagent copying the current conversation (`subagent_type: "fork"`) | https://code.claude.com/docs/en/agent-sdk/subagents.md#forked-subagents |
| Frontmatter | YAML between `---` lines; opening `---` must be first line; per-file-type fields | https://code.claude.com/docs/en/glossary.md#frontmatter |
| Fullscreen rendering | Alt-screen renderer with mouse support (research preview) | https://code.claude.com/docs/en/fullscreen |

## G

| Term | Definition | Source |
|---|---|---|
| Gateway hint headers | `x-claude-code-*` routing hints (request class, agent type, compaction, tool durations, prompt id) | https://code.claude.com/docs/en/llm-gateway-protocol.md#gateway-hint-headers |
| Global config | Keys stored in `~/.claude.json`, ignored in settings.json | https://code.claude.com/docs/en/settings-reference.md#global-config-settings |
| Goal | Completion condition evaluated after each turn | https://code.claude.com/docs/en/goal |
| Google Cloud's Agent Platform | Google-managed Claude (formerly Vertex AI) | https://code.claude.com/docs/en/google-vertex-ai.md |
| Grader | Pass/fail check (regex, tool_used, tool_order, file_exists, llm, baseline) | https://code.claude.com/docs/en/plugin-evals |

## H

| Term | Definition | Source |
|---|---|---|
| headersHelper | Command producing connection-time headers | https://code.claude.com/docs/en/mcp#use-dynamic-headers-for-custom-authentication |
| Helper (SSH) | Background program under `~/.claude/remote/` that keeps tasks running | https://code.claude.com/docs/en/desktop.md |
| HIPAA configuration | Enterprise org setting restricting local-mode features for BAA coverage | https://code.claude.com/docs/en/hipaa-setup.md |
| Hold / tap mode | Voice push-to-talk vs toggle recording | https://code.claude.com/docs/en/voice-dictation |
| Hook | User-defined deterministic handler at lifecycle points; event / matcher / handler | https://code.claude.com/docs/en/glossary.md#hook |
| Hook event | Lifecycle point where hooks run | https://code.claude.com/docs/en/hooks#configuration |
| Hook handler | The command, HTTP endpoint, MCP tool, prompt, or agent that runs | https://code.claude.com/docs/en/hooks#hook-handler-fields |
| Hooks module | Mod entry file exporting `register(on, options)` | https://code.claude.com/docs/en/plugins/mods/create |
| Hooks worker | Shared thread that installed mods run in | https://code.claude.com/docs/en/plugins/mods/troubleshoot |
| Hook vs settings hook | Mod handler vs settings-file shell/HTTP/prompt hook | https://code.claude.com/docs/en/plugins/mods/overview |
| HTTP hook | Hook that POSTs event JSON to a URL | https://code.claude.com/docs/en/hooks-guide#http-hooks |

## I

| Term | Definition | Source |
|---|---|---|
| IDE MCP server (`ide`) | Local MCP server the IDE extension runs for the CLI | https://code.claude.com/docs/en/vs-code-settings.md |
| Important / Nit / Pre-existing | Code Review severities 🔴/🟡/🟣 | https://code.claude.com/docs/en/code-review-pull-requests |
| Inbox socket / Peer address | Per-session socket receiving cross-session messages | https://code.claude.com/docs/en/cross-session-messaging |
| Inference hooks | Claude Enterprise org policy checks that deny requests (not retried) | https://code.claude.com/docs/en/errors.md#automatic-retries |
| Injected command | Shell command (`` !`cmd` ``) that runs while a skill loads | https://code.claude.com/docs/en/hooks#preskillshellcommand |

## J

| Term | Definition | Source |
|---|---|---|
| Jitter | Deliberate shift of scheduled task run time | https://code.claude.com/docs/en/scheduled-tasks#jitter |

## K

| Term | Definition | Source |
|---|---|---|
| Keybinding context | Scope (`Global`, `Chat`, ...) where a binding applies | https://code.claude.com/docs/en/keybindings#contexts |
| Keyless Console sign-in | Console OAuth sign-in stored as profile without creating API key | https://code.claude.com/docs/en/authentication.md#sign-in-without-an-api-key |

## L

| Term | Definition | Source |
|---|---|---|
| Lifecycle hooks | Runner-side `checkout`, `post-session`, `command`, `spawn-runner` executables | https://code.claude.com/docs/en/self-hosted-environments-configuration#lifecycle-hooks |
| (local mode) | Terminal, Desktop Code tab, or Cowork local sessions (not cloud) | https://code.claude.com/docs/en/hipaa-setup.md |
| Local/project/user scope | Where an MCP server is stored and which projects load it | https://code.claude.com/docs/en/mcp#mcp-installation-scopes |
| Local scheduled task | Desktop task that runs on your machine while the app is open | https://code.claude.com/docs/en/desktop-scheduled-tasks.md |

## M

| Term | Definition | Source |
|---|---|---|
| Machine user | User account driven by script/agent; counts as a person | https://code.claude.com/docs/en/approvals-policy |
| Managed settings | Org-enforced settings via admin console or OS-level path; not overridable | https://code.claude.com/docs/en/glossary.md#managed-settings |
| ″ | Org-deployed settings (file, MDM, server-managed, embedding host) that user/project can't override except listed security keys | https://code.claude.com/docs/en/settings.md#settings-precedence |
| ″ | Org-deployed settings applied above every other level | https://code.claude.com/docs/en/managed-settings.md |
| Manifest | `.claude-plugin/plugin.json`; optional; only `name` required | https://code.claude.com/docs/en/plugins/manifest-reference |
| Mantle | Bedrock endpoint serving Claude via native Anthropic API shape | https://code.claude.com/docs/en/amazon-bedrock.md#use-the-mantle-endpoint |
| Marketplace | Repo/dir with `.claude-plugin/marketplace.json` cataloging plugins and sources; not a hosted store | https://code.claude.com/docs/en/plugins/overview |
| Marketplace root | Directory containing `.claude-plugin/`; relative sources resolve from it | https://code.claude.com/docs/en/plugins/marketplace-reference |
| Mask (credential) | Placeholder value substituted with real secret by sandbox proxy on egress | https://code.claude.com/docs/en/settings-reference.md#sandbox-credentials |
| Mask files | 0-byte read-only placeholders at sandbox write-deny paths (Linux/WSL2) | https://code.claude.com/docs/en/errors.md#sandbox-mask-files-left-behind-at-write-deny-paths |
| Matcher | Filter object, second argument to `on` | https://code.claude.com/docs/en/plugins/mods/events#filter-which-events-a-hook-handles |
| Matcher group | Filter object selecting when a hook fires | https://code.claude.com/docs/en/hooks#configuration |
| Matches / Applies / Covers | Rule-to-file relations in Approvals | https://code.claude.com/docs/en/approvals-policy |
| MCP | Open standard connecting AI tools to data/services | https://code.claude.com/docs/en/glossary.md#mcp-model-context-protocol |
| ″ | Model Context Protocol, an open standard for AI-tool integrations | https://code.claude.com/docs/en/mcp |
| MCP extension | Optional feature `{vendor-prefix}/{name}` negotiated via capabilities | https://modelcontextprotocol.io/extensions/overview |
| MCP Registry | Official public MCP server metadata repo (preview) | https://modelcontextprotocol.io/registry/about |
| MCP server | Program providing tools/prompts/resources over MCP; via `claude mcp add`, `.mcp.json`, plugin, or connector | https://code.claude.com/docs/en/glossary.md#mcp-server |
| McpServerProvenance `source` | Where an MCP server definition came from; `sdk` is unforgeable | https://code.claude.com/docs/en/agent-sdk/typescript.md#mcpserverprovenance |
| MCP task | Long job a server runs itself (tasks extension) | https://code.claude.com/docs/en/mcp#mcp-tasks-that-run-on-the-server |
| MCP Tool Search | Defers MCP tool schemas until needed | https://code.claude.com/docs/en/glossary.md#mcp-tool-search |
| MCP toolset | `type: mcp_toolset` entry in API `tools` referencing an `mcp_servers` entry | https://platform.claude.com/docs/en/agents-and-tools/mcp-connector |
| MCP v1/v2 runtime | MCP client runtimes; v2 default (issuer check, HTTPS token endpoint), v1 via `MCP_SDK_GENERATION=v1` | https://code.claude.com/docs/en/errors.md#issuer-mismatch-in-authorization-response |
| Minimal default prompt | System prompt when `systemPrompt` unset: tool calling only, no safety text | https://code.claude.com/docs/en/agent-sdk/modifying-system-prompts.md |
| Mod | Plugin changing Claude Code's look/behavior via JS/TS event handlers | https://code.claude.com/docs/en/glossary.md#mod |
| ″ | Plugin whose JS/TS handlers run inside Claude Code | https://code.claude.com/docs/en/plugins/mods/overview |
| ″ | Plugin whose code registers hooks (e.g. `tool.check`) | https://code.claude.com/docs/en/settings-reference.md#disableallhooks |
| Model alias | Name like `opus`, `sonnet`, `haiku`, `fable`, `best`, `default`, `opusplan`, `[1m]` variants resolving to provider-specific versions | https://code.claude.com/docs/en/model-config#model-aliases |
| Modern / legacy / dual-era (MCP) | Per-request-metadata vs initialize-based vs both | https://modelcontextprotocol.io/specification/2026-07-28/basic/versioning |
| Mod / hooks module | Plugin with JavaScript hooks running inside Claude Code | https://code.claude.com/docs/en/plugins/overview |
| Mods | Plugin-delivered UI/behaviour modifications with hooks worker (`http.fetch`, `prompt.submit`) | https://code.claude.com/docs/en/errors.md#find-your-error |
| Mods API (`$`) | Namespaced methods a hook calls to act | https://code.claude.com/docs/en/plugins/mods/api |
| Monitor | Background shell command whose output reaches Claude as notifications | https://code.claude.com/docs/en/plugins/components#monitors |
| MRTR | Multi Round-Trip Requests: `InputRequiredResult` + retry with `inputResponses` | https://modelcontextprotocol.io/specification/2026-07-28/basic/patterns/mrtr |

## N

| Term | Definition | Source |
|---|---|---|
| Network secret | Key stored outside VM, injected by agent proxy | https://code.claude.com/docs/en/cloud-environments#add-network-secrets |
| New Look | VS Code extension design setting | https://code.claude.com/docs/en/vs-code-settings.md |
| Non-interactive mode | `-p`/`--print` single run (formerly headless); persisted unless `--no-session-persistence` | https://code.claude.com/docs/en/glossary.md#non-interactive-mode |
| Noun contract | A mod's `types/index.d.ts` declaring a noun it adds to `$` on `EngineInterface` | https://github.com/anthropics/claude-code/blob/main/mods/README.md |

## O

| Term | Definition | Source |
|---|---|---|
| Observe mode | Approvals mode showing what policy would decide; neutral check | https://code.claude.com/docs/en/approvals-setup |
| opusplan | Uses opus in plan mode, sonnet in execution | https://code.claude.com/docs/en/model-config#opusplan-model-setting |
| Orchestrator | Stateless process invoking `spawn-runner` per queued session | https://code.claude.com/docs/en/self-hosted-environments-configuration#on-demand-runners |
| Organization default model | Enterprise admin-set Default option ("Org default") | https://code.claude.com/docs/en/model-config#organization-default-model |
| Organization policy / config repository | `claude-config` repo with org-wide rules | https://code.claude.com/docs/en/approvals-policy#organization-policy |
| Output style | Changes Claude Code's instructions to Claude; may drop default SWE instructions | https://code.claude.com/docs/en/glossary.md#output-style |
| ″ | Session-wide instructions for role/tone/format | https://code.claude.com/docs/en/output-styles |
| Owner (runner lock) | Account or Claude Tag agent a runner is locked to | https://code.claude.com/docs/en/self-hosted-environments#key-concepts |

## P

| Term | Definition | Source |
|---|---|---|
| Pane / band | Sidebar or framed region / strip above the prompt | https://code.claude.com/docs/en/plugins/mods/interface#pick-where-to-draw |
| Parent settings | Managed policy supplied by an embedding host (SDK/IDE/Desktop) | https://code.claude.com/docs/en/settings-reference.md#parentsettingsbehavior |
| ″ | Managed settings an embedding host passes via SDK `managedSettings` | https://code.claude.com/docs/en/managed-settings.md#let-an-embedding-host-add-policy |
| Peek panel | Agent view panel showing latest output/question | https://code.claude.com/docs/en/agent-view |
| Per-command allowed domains | Hosts Claude names on a sandboxed command (`allowed_domains`) for classifier review in auto mode | https://code.claude.com/docs/en/sandbox-reference.md |
| Permission mode | Baseline approval: `default` (Manual; `manual` alias), `acceptEdits`, `plan`, `auto`, `dontAsk`, `bypassPermissions` | https://code.claude.com/docs/en/glossary.md#permission-mode |
| ″ | Baseline approval policy: default(Manual), acceptEdits, plan, auto, dontAsk, bypassPermissions | https://code.claude.com/docs/en/permission-modes.md |
| permission_policy | Per-tool `always_ask`/`always_deny` on SDK MCP servers (TS) | https://code.claude.com/docs/en/agent-sdk/typescript.md#mcpservertoolpolicy |
| Permission relay | Channel receives tool approval prompts and returns verdicts | https://code.claude.com/docs/en/channels-reference#relay-permission-prompts |
| Permission rule | allow/ask/deny by tool + argument pattern; deny->ask->allow, first match wins | https://code.claude.com/docs/en/glossary.md#permission-rule |
| Permission update entry | `{type, ..., destination}` object to add/replace/remove rules, set mode, add dirs | https://code.claude.com/docs/en/hooks#permission-update-entries |
| Pin (provider) | Endpoint variable value set in managed `env` that `allowedProviders` requires | https://code.claude.com/docs/en/settings-reference.md#allowedproviders |
| Plan mode | Research and propose plan before work; `/plan` or Shift+Tab | https://code.claude.com/docs/en/glossary.md#plan-mode |
| Plugin | Bundle of skills, hooks, subagents, MCP servers; `plugin-name:skill-name` namespace | https://code.claude.com/docs/en/glossary.md#plugin |
| ″ | Directory of skills, agents, hooks, MCP servers or other components installed/loaded as one unit | https://code.claude.com/docs/en/plugins/overview |
| Plugin id | `<name>@<origin>`; origins marketplace, `inline`, `skills-dir`, `synced` (`builtin` for built-ins) | https://code.claude.com/docs/en/plugins/loading |
| Plugin marketplace | Catalog of plugins and their fetch locations | https://code.claude.com/docs/en/glossary.md#plugin-marketplace |
| Plugin root | The plugin's own directory (passed to `--plugin-dir`), holding components | https://code.claude.com/docs/en/plugins/create |
| Plugin source / marketplace source | Where a plugin vs a marketplace.json is fetched from (different type sets) | https://code.claude.com/docs/en/plugins/marketplace-reference |
| policyHelper | Executable that computes managed settings at startup | https://code.claude.com/docs/en/managed-settings.md#compute-the-policy-with-a-helper-program |
| Policy key | Any managed key other than `managedSourcesBehavior` and `wslInheritsWindowsSettings` | https://code.claude.com/docs/en/settings-reference.md#managedsourcesbehavior |
| ″ | Any settings key other than `wslInheritsWindowsSettings` and `managedSourcesBehavior` | https://code.claude.com/docs/en/managed-settings.md#how-claude-code-combines-managed-sources |
| Prepend / user / append tier | Org-seated plugin tiers around user-installed plugins | https://github.com/anthropics/claude-code/blob/main/mods/sec-default/README.md |
| Primary working directory | Directory Claude Code was launched in (or moved to via `/cd`) | https://code.claude.com/docs/en/permissions.md#working-directories |
| Progressive disclosure | Metadata at startup, instructions on activation, resources on demand | https://agentskills.io/specification |
| Project memory | Files with a `MEMORY.md` index that every cloud thread reads | https://code.claude.com/docs/en/claude-projects.md |
| Project / Project coordinator / thread | Ongoing conversation; Claude's coordinating role in it; the worker sessions it starts | https://code.claude.com/docs/en/claude-projects.md |
| Projects | Claude coordinates related work; each task a session called a thread; public beta | https://code.claude.com/docs/en/glossary.md#projects |
| Prompt-based / agent-based hook | Hooks evaluated by a model (single turn / with tools) | https://code.claude.com/docs/en/hooks-guide |
| Prompt injection | Hostile embedded instructions; defended by permissions, trust, auto-mode server-side probe + classifier | https://code.claude.com/docs/en/glossary.md#prompt-injection |
| Prompt recording / snapshot | System prompt recorded on first request and reused until compaction | https://code.claude.com/docs/en/agent-sdk/modifying-system-prompts.md#change-the-prompt-of-an-existing-session |
| Protected file | Files controlling review (policy, classifiers, REVIEW.md, git files, CODEOWNERS) | https://code.claude.com/docs/en/approvals-policy#protected-files |
| Protected paths | Repo-state/config paths with per-mode write rules; allow rules don't pre-approve | https://code.claude.com/docs/en/permission-modes.md#protected-paths |

## Q

| Term | Definition | Source |
|---|---|---|
| Quick setup | Team/Enterprise org setting that enables `/web-setup` and simplifies onboarding | https://code.claude.com/docs/en/claude-code-on-the-web.md |

## R

| Term | Definition | Source |
|---|---|---|
| Read-before-edit | Edit/Write requirement to read file first (model-dependent) | https://code.claude.com/docs/en/tools-reference#edit-tool-behavior |
| Release tag | `<plugin-name>--v<version>` git tag for dependency range resolution | https://code.claude.com/docs/en/plugins/dependencies |
| Relevance signals | `cwd`, `cli`, `hosts`, `filesRead`, `manifestDeps` matchers for suggestions | https://code.claude.com/docs/en/plugins/relevance |
| Remote Control | Continue a local session from phone/browser; execution stays local | https://code.claude.com/docs/en/glossary.md#remote-control |
| ″ | Connects claude.ai/code or the mobile app to a session running on your machine | https://code.claude.com/docs/en/remote-control.md |
| `renames` | Marketplace map migrating old plugin slugs to new (or null = removed) | https://github.com/anthropics/claude-plugins-official |
| Render site | UI extension point, a value of `e.component` | https://code.claude.com/docs/en/plugins/mods/reference#render-sites |
| Repo-settings guard | `--confine-repo-settings` scan of committed settings | https://code.claude.com/docs/en/self-hosted-environments-deploy#harden-your-deployment |
| Restricted mode | `--restricted`: eval-harness mode removing command-running tools | https://code.claude.com/docs/en/cli-reference |
| Retry watchdog | `CLAUDE_CODE_RETRY_WATCHDOG=1` keeps retrying 429/529 past max retries in unattended runs | https://code.claude.com/docs/en/errors.md#tune-retry-behavior |
| Review level | Quick / Standard / Deep thoroughness of Code Review | https://code.claude.com/docs/en/code-review |
| REVIEW.md | Review-only instruction file read from base/default branch | https://code.claude.com/docs/en/code-review-customize |
| Routine (Claude Tag) | Standing work: scheduled job, channel watch, or PR subscription | https://claude.com/docs/claude-tag/users/proactivity |
| Rules | Modular `.claude/rules/` files, optionally `paths:`-scoped | https://code.claude.com/docs/en/glossary.md#rules |
| Runner | Long-lived process that polls and spawns session children | https://code.claude.com/docs/en/self-hosted-environments#key-concepts |

## S

| Term | Definition | Source |
|---|---|---|
| Safe mode | Session launched with customizations disabled (`--safe-mode`) | https://code.claude.com/docs/en/debug-your-config.md#test-against-a-clean-configuration |
| ″ | `--safe-mode`: customizations disabled for troubleshooting | https://code.claude.com/docs/en/cli-reference |
| Sandboxing | OS-level fs/network isolation for Bash; separate from permission rules | https://code.claude.com/docs/en/glossary.md#sandboxing |
| Sandbox runtime (`srt`) | npm package wrapping the whole process in Seatbelt/bubblewrap | https://code.claude.com/docs/en/sandbox-environments.md#sandbox-runtime |
| Saved environment | Desktop environment-selector entry that records where Claude runs and which folders it uses | https://code.claude.com/docs/en/desktop.md |
| Scheduled task | Auto-run prompt: cloud, desktop, or session-scoped (`/loop`) | https://code.claude.com/docs/en/glossary.md#scheduled-task |
| Scope | Set of people/projects a setting applies to: User, Shared project, Project local, Managed | https://code.claude.com/docs/en/settings.md |
| Screen reader mode | Plain linear labeled output | https://code.claude.com/docs/en/accessibility |
| SDK MCP server | In-process MCP server built with `createSdkMcpServer`/`create_sdk_mcp_server` | https://code.claude.com/docs/en/agent-sdk/custom-tools.md |
| SDKMessageOrigin | Provenance of a user-role message (human, peer, channel, task-notification...) | https://code.claude.com/docs/en/agent-sdk/typescript.md#sdkmessageorigin |
| Seats | Number/sets of accounts that must approve | https://code.claude.com/docs/en/approvals-policy |
| Seed directory | Prebuilt read-only plugins dir referenced by `CLAUDE_CODE_PLUGIN_SEED_DIR` | https://code.claude.com/docs/en/plugins/org#seed-containers-and-ci |
| Self-hosted environment | Named group of customer runners (API: pool, `ccpool_`) | https://code.claude.com/docs/en/self-hosted-environments#key-concepts |
| Self-paced loop | `/loop` without interval; Claude picks delay | https://code.claude.com/docs/en/scheduled-tasks |
| `server/discover` | Required RPC advertising versions, capabilities, identity | https://modelcontextprotocol.io/specification/2026-07-28/server/discover |
| Server-managed settings | Settings delivered from claude.ai admin console (or gateway), fetched at startup and hourly | https://code.claude.com/docs/en/server-managed-settings.md |
| Server mode | `claude remote-control`, which waits for remote connections and can serve multiple sessions | https://code.claude.com/docs/en/remote-control.md |
| Server-side classifier review | Server checks actions inside model requests instead of separate classifier requests | https://code.claude.com/docs/en/permission-modes.md#server-side-classifier-review |
| ″ | Auto mode safety verdicts produced server-side; 10 no-verdicts stop the turn | https://code.claude.com/docs/en/errors.md#the-server-returned-no-safety-verdict |
| Session | Directory-tied conversation with own context; resume/fork; transcript under `~/.claude/projects/` | https://code.claude.com/docs/en/glossary.md#session |
| Session access token | `sk-ant-cc-` ES256 JWT identifying session & creator | https://code.claude.com/docs/en/self-hosted-environments-identity |
| Session details panel | Cards for environment, changes, tasks and context | https://code.claude.com/docs/en/desktop.md |
| Session mods folder | `~/.claude/dev-mods/<session-id>/` | https://code.claude.com/docs/en/plugins/mods/create#ask-claude-for-a-mod |
| Session-only plugin | Loaded by `--plugin-dir`/`--plugin-url`/`CLAUDE_CODE_PLUGIN_DIRS`/SDK; `@inline` | https://code.claude.com/docs/en/plugins/cli-reference |
| SessionStore | Adapter mirroring JSONL transcripts to external storage | https://code.claude.com/docs/en/agent-sdk/session-storage.md |
| Settings layers | managed > `--settings` > local > project > user; most lists merge | https://code.claude.com/docs/en/glossary.md#settings-layers |
| SettingSource | `"user" | "project" |
| Setup script / Environment caching | Root Bash pre-launch script; filesystem snapshot reused ~2 days | https://code.claude.com/docs/en/cloud-environments#setup-scripts |
| Sibling roster | System reminder listing named agents for SendMessage | https://code.claude.com/docs/en/sub-agents#what-loads-at-startup |
| Side chat | Question that reads the session but doesn't add to it (`/btw`) | https://code.claude.com/docs/en/desktop.md |
| Single-shot vs streaming input | String prompt ending after one answer vs async-generator/ClaudeSDKClient session accepting more messages | https://code.claude.com/docs/en/agent-sdk/streaming-vs-single-mode.md |
| Size guideline | Advisory agent count for workflows | https://code.claude.com/docs/en/workflows#set-a-size-guideline |
| Skill | SKILL.md instructions/workflow; Agent Skills open standard plus invocation control and subagent execution; successor to commands | https://code.claude.com/docs/en/glossary.md#skill |
| ″ | `SKILL.md` instructions loaded when relevant or via `/name` | https://code.claude.com/docs/en/skills |
| Skill-bundle plugin | Marketplace entry with `strict:false` and explicit `skills` | https://github.com/anthropics/claude-plugins-official |
| Skill listing | Names + descriptions in context, 1% budget | https://code.claude.com/docs/en/skills#skill-descriptions-are-cut-short |
| Skills-directory plugin | Folder with `.claude-plugin/plugin.json` under `~/.claude/skills/` or `.claude/skills/`; auto-loads | https://code.claude.com/docs/en/plugins/create |
| SpareProcess / WarmQuery | Pre-started CLI processes (prewarm/startup) | https://code.claude.com/docs/en/agent-sdk/typescript.md#startup |
| Spawn mode | `same-dir`, `worktree` or `session`: how the RC server creates sessions | https://code.claude.com/docs/en/remote-control.md |
| `$.state` / `$.store` | Reactive session state / persistent JSON store | https://code.claude.com/docs/en/plugins/mods/interface#keep-state |
| Status line | Script-driven bottom row receiving session JSON on stdin | https://code.claude.com/docs/en/statusline |
| Strict mode | Entry `strict` flag deciding whether entry component fields append to or conflict with plugin.json | https://code.claude.com/docs/en/plugins/marketplace-reference#strict-mode |
| Strict sandbox mode | `allowUnsandboxedCommands:false`; disables `dangerouslyDisableSandbox` retries | https://code.claude.com/docs/en/settings-reference.md#sandbox-allowunsandboxedcommands |
| StructuredOutput tool | Tool Claude Code adds to return schema-validated output | https://code.claude.com/docs/en/agent-sdk/structured-outputs.md |
| Subagent | Specialized assistant in own context with custom prompt/tools; built-ins Explore, Plan, general-purpose | https://code.claude.com/docs/en/glossary.md#subagent |
| ″ | Specialized assistant in own context window | https://code.claude.com/docs/en/sub-agents |
| Supervisor | Background service running background sessions | https://code.claude.com/docs/en/agent-view#the-supervisor-process |
| Surface | Access point (CLI, VS Code, JetBrains, Desktop, claude.ai); same engine; cloud sessions don't read local `~/.claude/` | https://code.claude.com/docs/en/glossary.md#surface |
| Synced plugin | Plugin enabled on the user's/org's claude.ai account, loaded as `@synced` | https://code.claude.com/docs/en/plugins/loading |
| Synced plugins | Plugins synced from claude.ai (`<name>@synced`), can be org-required | https://code.claude.com/docs/en/errors.md#plugin-is-required-by-your-organization |
| Synced skill | claude.ai account skill downloaded to `~/.claude/skills/synced/` | https://code.claude.com/docs/en/skills#how-synced-skills-behave |
| System prompt | Instructions sent before conversation each request; `--append-system-prompt` / `--system-prompt`; first cache layer | https://code.claude.com/docs/en/glossary.md#system-prompt |
| System prompt attribution block | Client name/version/fingerprint block prepended to system prompt | https://code.claude.com/docs/en/llm-gateway-protocol.md#system-prompt-attribution-block |
| System reminder | Harness-inserted context message, `<system-reminder>` tags or `system`-role message | https://code.claude.com/docs/en/glossary.md#system-reminder |
| ″ | Wrapper by which hook context reaches Claude | https://code.claude.com/docs/en/hooks#add-context-for-claude |
| ″ | Context Claude Code injects into the conversation (CLAUDE.md, hook output, skill list...) | https://code.claude.com/docs/en/agent-sdk/modifying-system-prompts.md |

## T

| Term | Definition | Source |
|---|---|---|
| Team lead / teammate / mailbox | Agent team components | https://code.claude.com/docs/en/agent-teams#architecture |
| Telemetry unit | OTEL exporter/content vars that move together from the highest admin source | https://code.claude.com/docs/en/server-managed-settings.md#per-key-exceptions-across-managed-sources |
| Teleport | `/teleport` pulls a cloud session to terminal; reverse `--cloud` | https://code.claude.com/docs/en/glossary.md#teleport |
| ″ | Pull a cloud session into the terminal | https://code.claude.com/docs/en/claude-code-on-the-web.md |
| Terminal mode | VS Code icon opens the CLI instead of the chat panel | https://code.claude.com/docs/en/vs-code-settings.md |
| The fence | Claude's name for the limits on a watch | https://code.claude.com/docs/en/ship-command-troubleshooting |
| Tier | Mod chain position (guard/prepend, user, append, built-in) | https://code.claude.com/docs/en/plugins/mods/events#the-order-mods-run-in |
| Tip comment | Comment explaining why no review started | https://code.claude.com/docs/en/code-review-setup |
| Tool | An action Claude can take | https://code.claude.com/docs/en/glossary.md#tool |
| Tool search | Deferring tool definitions until needed | https://code.claude.com/docs/en/mcp#scale-with-mcp-tool-search |
| ″ | Deferring tool definitions and loading them on demand via ToolSearch | https://code.claude.com/docs/en/agent-sdk/tool-search.md |
| Transcript | Stored session file `~/.claude/projects/<project>/<session-id>.jsonl` | https://code.claude.com/docs/en/glossary.md#transcript |
| Transcript mode | Ctrl+O view with less-style search | https://code.claude.com/docs/en/fullscreen#search-and-review-the-conversation |
| Trigger (Schedule/API/GitHub) | What starts a scheduled task | https://code.claude.com/docs/en/routines.md |
| Trusted Devices | Setting that requires an enrolled device and a sign-in under 18 hours old to view or steer RC sessions | https://code.claude.com/docs/en/remote-control.md |
| Trust tiers | Official / community / third-party by marketplace name | https://code.claude.com/docs/en/plugins/security |
| Turn | One complete response; Stop hooks fire at its end | https://code.claude.com/docs/en/glossary.md#turn |
| ″ | One pass through the loop: model output, plus tool execution if it has tool calls | https://code.claude.com/docs/en/agent-sdk/agent-loop.md#turns-and-messages |

## U

| Term | Definition | Source |
|---|---|---|
| Ultracode | `/effort ultracode`: plan a dynamic workflow for each substantive task | https://code.claude.com/docs/en/glossary.md#ultracode |
| ″ | Switch that has Claude plan a multi-agent workflow per task | https://code.claude.com/docs/en/vs-code-guide.md |
| ″ | Setting/keyword making Claude plan workflows | https://code.claude.com/docs/en/workflows#let-claude-decide-with-ultracode |
| ultrathink | Prompt keyword for one-turn deeper reasoning | https://code.claude.com/docs/en/model-config#use-ultrathink-for-one-off-deep-reasoning |
| Usage credits | Billing beyond plan limits; required for fast mode on subscriptions, Fable on some plans | https://code.claude.com/docs/en/fast-mode#requirements |

## V

| Term | Definition | Source |
|---|---|---|
| v1/v2 runtime | MCP TS SDK 1.x vs 2.0 (protocol revision 2026-07-28) | https://code.claude.com/docs/en/mcp#mcp-client-runtimes |
| Verification loop | Runnable check Claude iterates against; prerequisite for `/goal`, unattended runs, workflows | https://code.claude.com/docs/en/glossary.md#verification-loop |

## W

| Term | Definition | Source |
|---|---|---|
| Watch | Claude's ongoing work on a PR from your session after /ship or /steward | https://code.claude.com/docs/en/ship-command |
| WebFetch domain safety check | Hostname sent to api.anthropic.com blocklist before fetch | https://code.claude.com/docs/en/data-usage.md#webfetch-domain-safety-check |
| With-arm / without-arm, Δ | Eval runs with and without plugin and their score difference | https://code.claude.com/docs/en/plugin-evals |
| Workflow (bundled) | Dynamic workflow fanning work across subagents in background | https://code.claude.com/docs/en/commands |
| Work order | Single-use JWT letting one spawned runner register | https://code.claude.com/docs/en/self-hosted-environments-configuration#on-demand-runners |
| Workspace trust | Directory approval; withholds project allow rules and marketplaces until trusted | https://code.claude.com/docs/en/glossary.md#workspace-trust |
| ″ | Dialog acceptance keyed on repo root that gates repo-supplied allow rules, dirs, env, marketplaces | https://code.claude.com/docs/en/permissions.md#project-allow-rules-and-workspace-trust |
| `.worktreeinclude` | gitignore-syntax list of ignored files to copy into worktrees | https://code.claude.com/docs/en/worktrees |
| Worktree isolation | Separate git worktree under `.claude/worktrees/`; `-w` or `isolation: worktree` | https://code.claude.com/docs/en/glossary.md#worktree-isolation |
| ″ | Enforcement blocking writes to main checkout | https://code.claude.com/docs/en/worktrees#how-claude-code-enforces-isolation |
| Worktree-isolation guard | Blocks writes/commands escaping a worktree-isolated session | https://code.claude.com/docs/en/errors.md#write-or-command-blocked-because-the-path-cannot-be-safely-resolved |

## Z

| Term | Definition | Source |
|---|---|---|
| ZDR | Zero Data Retention for Claude Code on Enterprise | https://code.claude.com/docs/en/zero-data-retention.md |
