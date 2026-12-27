# Stage 1 Foundation Assessment

> **Archived record, kept as written.** Describes Claude Code as documented on 2026-12-15. Current: [Architecture](../../03-architecture.md).

> Stage 2 deliverable 2 of 19 · codeneym · 2026-12-15 · Status: for review
>
> Purpose: record which Stage 1 findings shape the codeneym architecture, how far each one is
> verified, and where the evidence is thin. This is not a repeat of the Stage 1 research.

**Labels used in all Stage 2 documents**

| Label | Meaning |
|---|---|
| **[V]** Verified | Stated in official Claude Code docs; source given. "V-today" means it was re-checked on 2026-12-15 against the doc pages cached on 2026-12-14. |
| **[A]** Assumption | Believed true; not confirmed in official docs. |
| **[R]** Recommendation | A design choice made in Stage 2. |
| **[U]** Unresolved | An open question, tracked in [RISK_REGISTER.md](RISK_REGISTER.md). |

Doc links are relative to `https://code.claude.com/docs/en/`. Stage 1 documents are in
[`/research`](../research/).

---

## 1. Stage 1 materials located

| File | Content | Used for |
|---|---|---|
| [`research/CLAUDE_CODE_COMPLETE_DOCUMENTATION_RESEARCH.md`](../research/CLAUDE_CODE_COMPLETE_DOCUMENTATION_RESEARCH.md) | Synthesis (Part A), page-by-page notes (Part C), open questions (Part D) | Primary evidence |
| [`research/CLAUDE_CODE_FEATURE_COVERAGE_MATRIX.md`](../research/CLAUDE_CODE_FEATURE_COVERAGE_MATRIX.md) | 402-row capability and feasibility matrix | Feasibility classification |
| [`research/CLAUDE_CODE_ARCHITECTURE_AND_RELATIONSHIPS.md`](../research/CLAUDE_CODE_ARCHITECTURE_AND_RELATIONSHIPS.md) | Tool-call pipeline, context assembly, plugin anatomy | Architecture constraints |
| [`research/CLAUDE_CODE_TECHNICAL_GLOSSARY.md`](../research/CLAUDE_CODE_TECHNICAL_GLOSSARY.md) | 300 terms | Terminology |
| [`research/CLAUDE_CODE_DOCUMENTATION_COVERAGE.md`](../research/CLAUDE_CODE_DOCUMENTATION_COVERAGE.md) | 228 pages; 227 read fully, changelog partial | Confidence level |

No other Stage 1 files exist in this branch. It was cut from the Stage 1 commit `63266e9`. Per
the user's decision, later work on other branches was ignored.

**Overall confidence.** High for documented mechanisms (plugins, skills, hooks, agents, MCP,
settings), which were read in full. Medium for version-specific details: the product changes
almost daily (the changelog reaches v2.1.346 on 2026-12-11), so version gates must be
re-checked at implementation time. Low for anything Stage 1 recorded as undocumented.

## 2. Findings that directly shape the architecture

Each finding has an ID (`F-nn`) used for traceability in later documents.

### 2.1 Packaging and distribution

| ID | Finding | Status | Architectural implication |
|---|---|---|---|
| F-01 | A plugin can contain skills, commands, agents, hooks, MCP servers, LSP servers, monitors, output styles, themes, workflows, channels, mods, `bin/` executables and `userConfig`. Only `name` is required in `.claude-plugin/plugin.json`, and the manifest itself is optional. | [V] plugins/components, plugins/manifest-reference | All codeneym capabilities must map to these component types or be classed as host, MCP or external. |
| F-02 | Manifest path keys behave three ways: `commands`, `agents`, `outputStyles`, `workflows` replace the default folder; `skills` adds to it; `hooks`, `mcpServers`, `lspServers` merge. Unknown keys inside `userConfig`, `channels`, `lspServers` and monitor entries stop the plugin from loading. | [V] plugins/manifest-reference | Use the default folders; keep manifests minimal and strictly valid; validate in CI. |
| F-03 | `${CLAUDE_PLUGIN_ROOT}` is the versioned cache path and changes on every update. `${CLAUDE_PLUGIN_DATA}` (`~/.claude/plugins/data/<id>/`) survives updates. Neither is in the Bash tool's environment. | [V] plugins/components, manifest-reference | Never write state to the plugin root. Durable plugin state lives in `${CLAUDE_PLUGIN_DATA}`. Skills must not tell Claude to run `$CLAUDE_PLUGIN_ROOT/...` from Bash. |
| F-04 | Versions are computed in order: manifest `version`, then marketplace entry `version`, then commit SHA. `dependencies` use semver ranges resolved against `<name>--v<version>` git tags. `engines` sets a minimum Claude Code version. | [V] plugins/dependencies, plugins/loading | Use explicit semver, git tags per plugin, and an `engines` floor. |
| F-05 | A marketplace is `.claude-plugin/marketplace.json` in a git repo (or URL, npm or local source). Auto-update is off by default for third-party marketplaces. Official directory submissions go through claude.ai/directory/manage. | [V] plugin-marketplaces; [V] external (claude-plugins-official README) | One git repo acts as both the source tree and the marketplace. Updates are explicit and documented for users. |
| F-06 | A marketplace-installed plugin gets npm or Bun dependencies installed automatically, but only when its root has both `package.json` and a supported lockfile. The install runs frozen, in a separate folder, without overrides. | [V-today] plugins/loading#node-js-package-dependencies | **Ship zero runtime npm dependencies** (bundle instead), so installs never depend on a package manager or network. |
| F-07 | Plugins can be installed at user, project or local scope. A project's `enabledPlugins` enables a plugin but does not install it, and waits for workspace trust. | [V] plugins/loading | Team adoption is project scope plus per-user install. Document both. |

### 2.2 Skills and commands

| ID | Finding | Status | Implication |
|---|---|---|---|
| F-08 | Skills and commands are merged; a skill directory is the recommended form. Frontmatter fields include `name`, `description`, `when_to_use`, `argument-hint`, `arguments`, `disable-model-invocation`, `user-invocable`, `allowed-tools`, `disallowed-tools`, `model`, `effort`, `context`, `agent`, `background`, `hooks`, `paths`, `shell`, `metadata`, `license`, `compatibility`. | [V-today] skills#frontmatter-reference | "Commands" in codeneym are skills with `disable-model-invocation: true`. There's no separate `commands/` directory. |
| F-09 | `description` + `when_to_use` are capped at 1,536 characters. The whole skill listing is budgeted at 1% of the context window (`skillListingBudgetFraction`), and descriptions are dropped when it overflows. Bodies load only on use. | [V-today] skills | Hard budget per skill description; a context-budget check in CI. Skill count must stay small. |
| F-10 | Plugin skills are namespaced `/<plugin>:<skill>`. | [V] plugins/components | Command names are `/codeneym:<verb>`. Short verbs matter. |
| F-11 | Only `name`, `description`, `license`, `compatibility`, `metadata` and `allowed-tools` survive outside Claude Code (Agent Skills spec, agentskills.io). | [V] skills; [V] external | Portable skill core plus Claude Code-only frontmatter extras, kept separate. |
| F-12 | `allowed-tools` pre-approves tools while a skill is active. Managed `allowManagedPermissionRulesOnly` makes Claude Code ignore it for most sources. | [V] settings-reference | Never depend on `allowed-tools` for correctness. Skills must work when every tool call prompts. |
| F-13 | `` !`cmd` `` injection in skills runs shell at expansion time, gated by `PreSkillShellCommand`. | [V] skills, hooks | Avoid `!` injection in shipped skills: it runs before the user sees anything and differs on Windows. |

### 2.3 Agents, workflows and orchestration

| ID | Finding | Status | Implication |
|---|---|---|---|
| F-14 | Plugin subagents ignore the `hooks`, `mcpServers`, `permissionMode` and `initialPrompt` frontmatter fields. | [V] sub-agents, plugins/components | Agent safety comes from the `tools` allowlist and plugin-wide hooks, never from per-agent hooks or permission modes. |
| F-15 | Subagents nest 3 levels deep; about 20 run concurrently by default. Startup warns when combined subagent descriptions exceed 15,000 tokens. | [V] sub-agents | A small agent set with short descriptions. No deep delegation chains. |
| F-16 | Dynamic workflows are a plugin component (`workflows/`): JavaScript using `agent()`, `parallel()`, `pipeline()`, `phase()`. Limits: 16 concurrent agents, 1,000 per run, no imports. In `-p` and the SDK a run needs a `Workflow(<name>)` permission. | [V] workflows | Use workflows only where parallel fan-out pays off (multi-lens review). Always keep a sequential fallback, because workflows can be unavailable. |
| F-17 | Agent teams are experimental and opt-in. | [V] agent-teams | Not used by codeneym. |

### 2.4 Hooks and enforcement

| ID | Finding | Status | Implication |
|---|---|---|---|
| F-18 | Hooks are the only enforcement mechanism a plugin has without mods: exit 2 or `decision: block` blocks; JSON can rewrite input, add context or annotate for auto mode. A hook `allow` never overrides deny or ask rules. | [V] hooks, permissions | Guardrails are PreToolUse hooks that deny or ask. codeneym never auto-allows anything. |
| F-19 | Exec form (`command` + `args`) spawns without a shell. On Windows `command` must be a real `.exe`. Shell form uses `sh` (macOS/Linux), Git Bash or PowerShell (Windows). `${user_config.*}` is substituted only in exec form. The docs' own example runs a bundled Node script in exec form. | [V-today] hooks#exec-form-and-shell-form | Hooks are `node` + bundled `.mjs` in exec form. That gives one code path on all three OSes. |
| F-20 | A failing or timed-out hook is non-blocking unless `onFailure: "block"` (v2.1.295+). | [V] hooks | Guard hooks choose failure behaviour per hook. Fail closed only where the user opted in. |
| F-21 | Stop hooks receive `stop_hook_active` and `last_assistant_message`, and can block with `decision: "block"` and `reason`. An 8-consecutive-continuation cap applies. | [V-today] hooks#stop-input | An evidence gate at Stop is feasible and bounded. |
| F-22 | A Bash command that exits non-zero fires `PostToolUseFailure`, with `error` beginning `Exit code N`. Success fires `PostToolUse` with `tool_response` (`stdout`, `stderr`, `interrupted`). | [V-today] hooks#posttoolusefailure | Verification runs can be recorded deterministically (pass or fail) without parsing transcripts. |
| F-23 | Auto mode ignores `allow` from hooks defined in skills, commands or subagents (v2.1.345). Auto mode is the default mode since v2.1.284. | [V] permissions; changelog | Design for auto mode as the common case. Guards deny or ask, never allow. |
| F-24 | Hooks, MCP servers, LSP servers, monitors and mods run outside the sandbox with the user's privileges. | [V] sandbox-reference, plugins/security | Every executable component is security-critical: minimal, auditable, no network by default. |
| F-25 | Managed policy can block plugin hooks (`allowManagedHooksOnly`, unless force-enabled), all hooks (`disableAllHooks`), mods (guard, `allowManagedModsOnly`), and plugin MCP (`managed-mcp.json`). `strictPluginOnlyCustomization` makes plugins the only customisation channel. | [V] settings-reference, plugins/org, plugins/mods/admin | Graceful degradation: skills must still work with no hooks, MCP or mods. Hooks add enforcement but are never required. |
| F-26 | Transcript JSONL is internal and unstable. | [V] sessions | Never parse transcripts. Use hook payloads and the plugin's own state. |

### 2.5 MCP, mods and other components

| ID | Finding | Status | Implication |
|---|---|---|---|
| F-27 | MCP full tool names must be ≤128 characters, and input schemas valid JSON Schema 2020-12; otherwise the tool is dropped silently. Plugin tools are named `mcp__plugin_<plugin>_<server>__<tool>`. Failing stdio servers are skipped for 15 minutes. MCP revision 2026-07-28 is stateless and breaking. | [V] mcp, errors; [V] external | MCP only where it clearly pays off; short names; schema tests; pin the protocol revision. |
| F-28 | Mods (v2.1.287+) are the most powerful extension point, but can be blocked by the org guard. Their full API is only in the external `claude-code.d.ts`. | [V] plugins/mods/* | No mods in the core. At most an optional, separate UI plugin later. |
| F-29 | Output styles can ship in plugins; `force-for-plugin` overrides the user's choice. | [V] output-styles | Don't force a style; at most offer an optional one. |
| F-30 | A plugin cannot ship CLAUDE.md, settings (permissions, env, sandbox), status line or keybindings through any documented mechanism. | [V] (absence verified in plugins pages, Stage 1 Part D) | Project conventions go in repo files that a skill helps create (with user approval), not in plugin config. |

### 2.6 Surfaces, quality tooling and constraints

| ID | Finding | Status | Implication |
|---|---|---|---|
| F-31 | Desktop WSL sessions don't support plugins. Desktop SSH may drop plugin hooks. Cloud sessions load plugins enabled on claude.ai. claude.ai Projects threads and Claude Tag don't run repo hooks or `.mcp.json`. | [V] desktop, claude-projects; [V] external | Skills are the portable layer. Hooks are optional and best effort per surface. |
| F-32 | `claude plugin validate`, `claude plugin eval` (with a no-plugin baseline and graders, e.g. `tool_used: Skill`) and headless `system/init` `plugin_errors` exist. | [V-today] plugin-evals, plugins/cli-reference, headless | Official tooling is the backbone of CI quality gates and behavioural evals. |
| F-33 | Prompt caching: plugin skills, hooks and agents append without breaking the cache; MCP servers can break it when tool search is off. | [V] prompt-caching | Prefer skills and hooks over MCP for per-session context. |
| F-34 | Hook payloads include `session_id`, `cwd`, `transcript_path`, `permission_mode`; SessionStart and UserPromptSubmit output can add context. | [V] hooks | Session-scoped state keyed by `session_id`; small context injections. |
| F-35 | Legal terms: no modifying the Claude Code binary, no reselling users' access, no collecting or storing users' claude.ai credentials or tokens. | [V] legal-and-compliance | codeneym never handles Anthropic credentials and never proxies model access. |
| F-36 | Third-party plugin names are redacted in OTel unless `OTEL_LOG_TOOL_DETAILS=1`. OTEL variables aren't passed to hook or MCP subprocesses. | [V] monitoring-usage | Plugin telemetry stays local and opt-in. Don't rely on host OTel. |

## 3. Gaps and inconsistencies that matter for the architecture

| ID | Issue | Effect on design | Handling |
|---|---|---|---|
| G-01 | Hook event count differs between documents (about 31 in the reference, about 37 in the guide, about 33 in the changelog). | Low: codeneym uses 6 well-established events. | Use only events documented on the hooks reference page. [R] |
| G-02 | The changelog was only partly read (bug-fix bullets keyword-searched). | Version gates may be slightly off. | Set `engines` to the version the design was verified against (2.1.346) and re-check gates in Stage 3. [U] |
| G-03 | Plugin-shipped `settings.json`, status line and keybindings are undocumented. | Can't ship permission presets. | Design without them (F-30). [U] tracked |
| G-04 | Mod API is only in an external generated `.d.ts`. | Mod-based UI is risky. | Deferred to future enhancements. |
| G-05 | Undocumented hook fields seen in official plugin code (`holdsTools`, `rewakeMessage`). | None if unused. | Not used. |
| G-06 | GA status of agent teams, Code Mode, channels and MCP-served skills is unstated. | Avoid dependency. | Not used in core. |
| G-07 | Whether `node` is on PATH for a given user is not guaranteed: Claude Code's native installer doesn't require Node. | Hooks could fail to spawn. | Fail-open by default; a SessionStart self-check and the `doctor` command report it; skills work without hooks. [U] R-01 |
| G-08 | Stage 1 used doc pages cached on 2026-12-14. | Low. | Stage 3 re-checks critical pages (hooks, skills, plugins reference) before coding. |

## 4. What Stage 1 rules out

- **A separate agent or app**: not needed. Native components cover the product (F-01). Matches
  the brief.
- **Per-agent hooks or MCP in plugin agents**: ignored by the host (F-14).
- **Shipping permission presets**: no documented mechanism (F-30).
- **Parsing transcripts for verification**: the format is unstable (F-26).
- **Mods in the core**: they can be blocked, and their API is external (F-25, F-28).
- **Runtime npm dependencies in the plugin**: they'd trigger package-manager installs (F-06).
- **Anything touching Anthropic credentials or proxying model access**: barred by the legal
  terms (F-35).

## 5. What Stage 1 makes possible (the design space used)

1. A **skill-first** methodology layer that works on every surface (F-08–F-11, F-31).
2. **Hook-based guardrails and evidence capture** with documented, deterministic inputs
   (F-18–F-22).
3. **Read-only specialist subagents** constrained by tool allowlists (F-14, F-15).
4. **Optional parallel review** via plugin workflows (F-16).
5. **CI-grade validation and behavioural evals** with official tooling (F-32).
6. **Multi-plugin marketplace** with semver, dependencies and an `engines` floor (F-04, F-05).
