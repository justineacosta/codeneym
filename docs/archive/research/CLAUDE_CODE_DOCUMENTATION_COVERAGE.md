# Claude Code: Documentation Coverage Checklist

> Stage 1 research deliverable 5 of 5, compiled 2026-12-14.

Companion documents: [Complete research](CLAUDE_CODE_COMPLETE_DOCUMENTATION_RESEARCH.md) ·
[Feature matrix](CLAUDE_CODE_FEATURE_COVERAGE_MATRIX.md) ·
[Architecture](CLAUDE_CODE_ARCHITECTURE_AND_RELATIONSHIPS.md) ·
[Glossary](CLAUDE_CODE_TECHNICAL_GLOSSARY.md)

## Method

1. **Discovery.** The site publishes a machine-readable index at
   https://code.claude.com/docs/llms.txt. It lists 239 links: 228 English documentation pages in
   8 top-level sections (Getting started, Build with Claude Code, Plugins, Administration,
   Configuration, Reference, Agent SDK, Resources), plus 11 indexes of translated docs (French,
   German, Italian, Japanese, Spanish, Korean, Simplified and Traditional Chinese, Russian,
   Indonesian, Brazilian Portuguese; 228 pages each). The translations duplicate the English pages
   and were **not** reviewed.
2. **Download.** Every English page was fetched as markdown (`<url>.md`). All 228 returned HTTP 200.
   One page (`claude-tag`) was served as rendered HTML; its text was extracted and checked.
3. **Reading.** Pages were split into 12 groups by documentation section and read **in full** by
   research agents (long pages in sequential chunks). Each agent recorded a coverage row for every
   page, which is the source of the status column below. A 13th group covered external sources.
4. **Status meanings.** ✅ read in full · 🟡 read partially (reason given) · ❌ not reviewed.

**Limits of this checklist.** "Read in full" is each research agent's own record, spot-checked
but not independently re-verified page by page. Sub-pages hosted on claude.com, such as the
Claude Tag setup and routines pages, are not in the docs index. They were in scope for the
external-sources group; see the section at the end.

## Summary

- English pages in the official index: **228**
- Read in full: **227** (99.6%)
- Read partially: **1**
- Not confirmed in notes: **0**

## Official documentation pages (code.claude.com/docs/en)

| Reviewed | Section / subsection | Page | URL | Research group | Reading status (from group notes) |
|---|---|---|---|---|---|
| ✅ | Getting started / Getting started | Overview | https://code.claude.com/docs/en/overview | `01-core-usage` | yes |
| ✅ | Getting started / Getting started | Quickstart | https://code.claude.com/docs/en/quickstart | `01-core-usage` | yes |
| 🟡 | Getting started / Getting started | Claude Code changelog | https://code.claude.com/docs/en/changelog | `10-changelog` | partial: all 458 version headers and every non-'Fixed' bullet read in full (0.2.21 to 2.1.346); the 6,716 'Fixed …' bullets were keyword-searched only |
| ✅ | Getting started / Core concepts | How Claude Code works | https://code.claude.com/docs/en/how-claude-code-works | `01-core-usage` | yes |
| ✅ | Getting started / Core concepts | Extend Claude Code | https://code.claude.com/docs/en/features-overview | `01-core-usage` | yes |
| ✅ | Getting started / Core concepts | Explore the .claude directory | https://code.claude.com/docs/en/claude-directory | `01-core-usage` | yes (interactive tree rendered as text in download) |
| ✅ | Getting started / Core concepts | Explore the context window | https://code.claude.com/docs/en/context-window | `01-core-usage` | yes (interactive timeline; written breakdown + token table captured) |
| ✅ | Getting started / Core concepts | How Claude Code uses prompt caching | https://code.claude.com/docs/en/prompt-caching | `01-core-usage` | yes |
| ✅ | Getting started / Use Claude Code | How Claude remembers your project | https://code.claude.com/docs/en/memory | `01-core-usage` | yes |
| ✅ | Getting started / Use Claude Code | Manage sessions | https://code.claude.com/docs/en/sessions | `01-core-usage` | yes |
| ✅ | Getting started / Use Claude Code | Common workflows | https://code.claude.com/docs/en/common-workflows | `01-core-usage` | yes |
| ✅ | Getting started / Use Claude Code | Prompt library | https://code.claude.com/docs/en/prompt-library | `01-core-usage` | yes (filter UI not in download; all prompts present) |
| ✅ | Getting started / Use Claude Code | Best practices for Claude Code | https://code.claude.com/docs/en/best-practices | `01-core-usage` | yes |
| ✅ | Getting started / Platforms and integrations | Platforms and integrations | https://code.claude.com/docs/en/platforms | `02-platforms` | yes |
| ✅ | Getting started / Platforms and integrations | Continue local sessions from any device with Remote Control | https://code.claude.com/docs/en/remote-control | `02-platforms` | yes |
| ✅ | Getting started / Platforms and integrations | Let Claude coordinate ongoing work with Projects | https://code.claude.com/docs/en/claude-projects | `02-platforms` | yes |
| ✅ | Getting started / Platforms and integrations | Claude Code on mobile | https://code.claude.com/docs/en/mobile | `02-platforms` | yes |
| ✅ | Getting started / Platforms and integrations | Use Claude Code with Chrome | https://code.claude.com/docs/en/chrome | `02-platforms` | yes |
| ✅ | Getting started / Platforms and integrations | Let Claude use your computer from the CLI | https://code.claude.com/docs/en/computer-use | `02-platforms` | yes |
| ✅ | Getting started / Platforms and integrations | JetBrains IDEs | https://code.claude.com/docs/en/jetbrains | `02-platforms` | yes |
| ✅ | Getting started / Platforms and integrations | Claude Tag | https://code.claude.com/docs/en/claude-tag | `02-platforms` | yes (**served as HTML, not markdown**: the file is the rendered HTML of https://claude.com/docs/claude-tag/overview, ~196 KB, mostly scripts, nav JSON and compiled MDX. I extracted the visible text (~250 lines) and checked every MDX text string against it; all were present. Only the overview page was downloaded. Claude Tag sub-pages such as setup, routines, memory and "For Claude Code users" were NOT part of this group and were not read.) |
| ✅ | Getting started / Platforms and integrations | Get started with Claude Code in the cloud | https://code.claude.com/docs/en/web-quickstart | `02-platforms` | yes |
| ✅ | Getting started / Platforms and integrations | Use Claude Code in the cloud | https://code.claude.com/docs/en/claude-code-on-the-web | `02-platforms` | yes |
| ✅ | Getting started / Platforms and integrations | Share a cloud or Remote Control session | https://code.claude.com/docs/en/share-sessions | `02-platforms` | yes |
| ✅ | Getting started / Platforms and integrations | Automate work with scheduled tasks | https://code.claude.com/docs/en/routines | `02-platforms` | yes (**served as HTML, not markdown**: the file is the rendered HTML of https://claude.com/docs/claude-tag/overview, ~196 KB, mostly scripts, nav JSON and compiled MDX. I extracted the visible text (~250 lines) and checked every MDX text string against it; all were present. Only the overview page was downloaded. Claude Tag sub-pages such as setup, routines, memory and "For Claude Code users" were NOT part of this group and were not read.) |
| ✅ | Getting started / Platforms and integrations | Get started with the desktop app | https://code.claude.com/docs/en/desktop-quickstart | `02-platforms` | yes |
| ✅ | Getting started / Platforms and integrations | Desktop application | https://code.claude.com/docs/en/desktop | `02-platforms` | yes |
| ✅ | Getting started / Platforms and integrations | Claude Desktop on Linux (beta) | https://code.claude.com/docs/en/desktop-linux | `02-platforms` | yes |
| ✅ | Getting started / Platforms and integrations | Claude Code Desktop in WSL | https://code.claude.com/docs/en/desktop-wsl | `02-platforms` | yes |
| ✅ | Getting started / Platforms and integrations | Schedule recurring tasks in Claude Code Desktop | https://code.claude.com/docs/en/desktop-scheduled-tasks | `02-platforms` | yes |
| ✅ | Getting started / Platforms and integrations | Test iOS apps in the simulator | https://code.claude.com/docs/en/desktop-ios-simulator | `02-platforms` | yes |
| ✅ | Getting started / Platforms and integrations | Use Claude Code in VS Code | https://code.claude.com/docs/en/vs-code | `02-platforms` | yes |
| ✅ | Getting started / Platforms and integrations | Use the VS Code extension | https://code.claude.com/docs/en/vs-code-guide | `02-platforms` | yes |
| ✅ | Getting started / Platforms and integrations | VS Code extension settings and shortcuts | https://code.claude.com/docs/en/vs-code-settings | `02-platforms` | yes |
| ✅ | Getting started / Platforms and integrations | Troubleshoot the VS Code extension | https://code.claude.com/docs/en/vs-code-troubleshooting | `02-platforms` | yes |
| ✅ | Getting started / Code review and pull requests | Claude Ship | https://code.claude.com/docs/en/claude-ship | `03-review-automation-agents` | yes |
| ✅ | Getting started / Code review and pull requests | Claude Code with GitHub Enterprise Server | https://code.claude.com/docs/en/github-enterprise-server | `03-review-automation-agents` | yes |
| ✅ | Getting started / Code review and pull requests | Code Review | https://code.claude.com/docs/en/code-review | `03-review-automation-agents` | yes |
| ✅ | Getting started / Code review and pull requests | Set up Code Review | https://code.claude.com/docs/en/code-review-setup | `03-review-automation-agents` | yes |
| ✅ | Getting started / Code review and pull requests | Customize Code Review | https://code.claude.com/docs/en/code-review-customize | `03-review-automation-agents` | yes |
| ✅ | Getting started / Code review and pull requests | Read and request reviews on a pull request | https://code.claude.com/docs/en/code-review-pull-requests | `03-review-automation-agents` | yes |
| ✅ | Getting started / Code review and pull requests | Code Review costs and usage | https://code.claude.com/docs/en/code-review-costs | `03-review-automation-agents` | yes |
| ✅ | Getting started / Code review and pull requests | Troubleshoot Code Review | https://code.claude.com/docs/en/code-review-troubleshooting | `03-review-automation-agents` | yes |
| ✅ | Getting started / Code review and pull requests | PR Steward | https://code.claude.com/docs/en/pr-steward | `03-review-automation-agents` | yes |
| ✅ | Getting started / Code review and pull requests | Set up PR Steward | https://code.claude.com/docs/en/pr-steward-setup | `03-review-automation-agents` | yes |
| ✅ | Getting started / Code review and pull requests | Work with PR Steward on a pull request | https://code.claude.com/docs/en/pr-steward-pull-requests | `03-review-automation-agents` | yes |
| ✅ | Getting started / Code review and pull requests | What PR Steward can access | https://code.claude.com/docs/en/pr-steward-security | `03-review-automation-agents` | yes |
| ✅ | Getting started / Code review and pull requests | Troubleshoot PR Steward | https://code.claude.com/docs/en/pr-steward-troubleshooting | `03-review-automation-agents` | yes |
| ✅ | Getting started / Code review and pull requests | Claude Approvals | https://code.claude.com/docs/en/approvals | `03-review-automation-agents` | yes |
| ✅ | Getting started / Code review and pull requests | Set up Claude Approvals | https://code.claude.com/docs/en/approvals-setup | `03-review-automation-agents` | yes |
| ✅ | Getting started / Code review and pull requests | Work with Claude Approvals on a pull request | https://code.claude.com/docs/en/approvals-pull-requests | `03-review-automation-agents` | yes |
| ✅ | Getting started / Code review and pull requests | Claude Approvals and your GitHub rules | https://code.claude.com/docs/en/approvals-github-rules | `03-review-automation-agents` | yes |
| ✅ | Getting started / Code review and pull requests | Claude Approvals policy file reference | https://code.claude.com/docs/en/approvals-policy | `03-review-automation-agents` | yes |
| ✅ | Getting started / Code review and pull requests | Claude Approvals classifiers | https://code.claude.com/docs/en/approvals-classifiers | `03-review-automation-agents` | yes |
| ✅ | Getting started / Code review and pull requests | Troubleshoot Claude Approvals | https://code.claude.com/docs/en/approvals-troubleshooting | `03-review-automation-agents` | yes |
| ✅ | Getting started / Code review and pull requests | Get a pull request ready with /ship and /steward | https://code.claude.com/docs/en/ship-command | `03-review-automation-agents` | yes |
| ✅ | Getting started / Code review and pull requests | Troubleshoot /ship and /steward | https://code.claude.com/docs/en/ship-command-troubleshooting | `03-review-automation-agents` | yes |
| ✅ | Getting started / Code review and pull requests | Review locally with /code-review | https://code.claude.com/docs/en/code-review-local | `03-review-automation-agents` | yes |
| ✅ | Getting started / Code review and pull requests | Test and tune code review with /eval-builder | https://code.claude.com/docs/en/eval-builder | `03-review-automation-agents` | yes |
| ✅ | Getting started / Code review and pull requests | Find bugs with ultrareview | https://code.claude.com/docs/en/ultrareview | `03-review-automation-agents` | yes |
| ✅ | Getting started / Code review and pull requests | Catch security issues as Claude writes code | https://code.claude.com/docs/en/security-guidance | `03-review-automation-agents` | yes |
| ✅ | Getting started / Code review and pull requests | Scan your codebase for vulnerabilities | https://code.claude.com/docs/en/claude-security | `03-review-automation-agents` | yes |
| ✅ | Getting started / Code review and pull requests | Claude Code GitHub Actions | https://code.claude.com/docs/en/github-actions | `03-review-automation-agents` | yes |
| ✅ | Getting started / Code review and pull requests | Use Claude Code GitHub Actions with cloud providers | https://code.claude.com/docs/en/github-actions-cloud-providers | `03-review-automation-agents` | yes |
| ✅ | Getting started / Code review and pull requests | Claude Code GitLab CI/CD | https://code.claude.com/docs/en/gitlab-ci-cd | `03-review-automation-agents` | yes |
| ✅ | Build with Claude Code / Agents and parallel work | Run agents in parallel | https://code.claude.com/docs/en/agents | `03-review-automation-agents` | yes |
| ✅ | Build with Claude Code / Agents and parallel work | Create custom subagents | https://code.claude.com/docs/en/sub-agents | `03-review-automation-agents` | yes |
| ✅ | Build with Claude Code / Agents and parallel work | Manage multiple agents with agent view | https://code.claude.com/docs/en/agent-view | `03-review-automation-agents` | yes |
| ✅ | Build with Claude Code / Agents and parallel work | Orchestrate teams of Claude Code sessions | https://code.claude.com/docs/en/agent-teams | `03-review-automation-agents` | yes |
| ✅ | Build with Claude Code / Agents and parallel work | Message your other Claude Code sessions | https://code.claude.com/docs/en/cross-session-messaging | `03-review-automation-agents` | yes |
| ✅ | Build with Claude Code / Agents and parallel work | Orchestrate subagents at scale with dynamic workflows | https://code.claude.com/docs/en/workflows | `03-review-automation-agents` | yes |
| ✅ | Build with Claude Code / Agents and parallel work | Run parallel sessions with worktrees | https://code.claude.com/docs/en/worktrees | `03-review-automation-agents` | yes |
| ✅ | Build with Claude Code / MCP | Connect to MCP servers | https://code.claude.com/docs/en/mcp-quickstart | `04-mcp-skills-mods` | yes |
| ✅ | Build with Claude Code / MCP | Connect Claude Code to tools via MCP | https://code.claude.com/docs/en/mcp | `04-mcp-skills-mods` | yes |
| ✅ | Build with Claude Code / Skills | Extend Claude with skills | https://code.claude.com/docs/en/skills | `04-mcp-skills-mods` | yes (1,134 lines, 3 chunks) |
| ✅ | Build with Claude Code / Artifacts | Share session output as artifacts | https://code.claude.com/docs/en/artifacts | `01-core-usage` | yes |
| ✅ | Build with Claude Code / Automation | Automate actions with hooks | https://code.claude.com/docs/en/hooks-guide | `03-review-automation-agents` | yes |
| ✅ | Build with Claude Code / Automation | Push events into a running session with channels | https://code.claude.com/docs/en/channels | `03-review-automation-agents` | yes |
| ✅ | Build with Claude Code / Automation | Run prompts on a schedule | https://code.claude.com/docs/en/scheduled-tasks | `03-review-automation-agents` | yes |
| ✅ | Build with Claude Code / Automation | Keep Claude working toward a goal | https://code.claude.com/docs/en/goal | `03-review-automation-agents` | yes |
| ✅ | Build with Claude Code / Automation | Run Claude Code programmatically | https://code.claude.com/docs/en/headless | `03-review-automation-agents` | yes |
| ✅ | Build with Claude Code / Automation | Launch sessions from links | https://code.claude.com/docs/en/deep-links | `03-review-automation-agents` | yes |
| ✅ | Build with Claude Code / Guides | Set up Claude Code in a monorepo or large codebase | https://code.claude.com/docs/en/large-codebases | `01-core-usage` | yes |
| ✅ | Build with Claude Code / Troubleshooting | Troubleshoot installation and login | https://code.claude.com/docs/en/troubleshoot-install | `08-troubleshooting` | yes (lines 1–1327, 3 chunks) |
| ✅ | Build with Claude Code / Troubleshooting | Troubleshooting | https://code.claude.com/docs/en/troubleshooting | `08-troubleshooting` | yes |
| ✅ | Build with Claude Code / Troubleshooting | Debug your configuration | https://code.claude.com/docs/en/debug-your-config | `08-troubleshooting` | yes |
| ✅ | Build with Claude Code / Troubleshooting | Error reference | https://code.claude.com/docs/en/errors | `08-troubleshooting` | yes (lines 1–7002, ~16 chunks) |
| ✅ | Plugins / Plugins | Plugins overview | https://code.claude.com/docs/en/plugins/overview | `05-plugins` | yes |
| ✅ | Plugins / Use plugins | Install and manage plugins | https://code.claude.com/docs/en/plugins/install | `05-plugins` | yes |
| ✅ | Plugins / Use plugins | Anthropic's marketplaces | https://code.claude.com/docs/en/plugins/anthropic-marketplaces | `05-plugins` | yes |
| ✅ | Plugins / Use plugins | Code intelligence plugins | https://code.claude.com/docs/en/plugins/code-intelligence | `05-plugins` | yes |
| ✅ | Plugins / Use plugins | Plugin security and trust | https://code.claude.com/docs/en/plugins/security | `05-plugins` | yes |
| ✅ | Plugins / Create plugins | Create a Claude Code plugin | https://code.claude.com/docs/en/plugins/create | `05-plugins` | yes |
| ✅ | Plugins / Create plugins | Add components to a plugin | https://code.claude.com/docs/en/plugins/components | `05-plugins` | yes |
| ✅ | Plugins / Create plugins | Plugin dependencies | https://code.claude.com/docs/en/plugins/dependencies | `05-plugins` | yes |
| ✅ | Plugins / Create plugins | Test plugins with evals | https://code.claude.com/docs/en/plugin-evals | `05-plugins` | yes |
| ✅ | Plugins / Create plugins | Publish and distribute a plugin | https://code.claude.com/docs/en/plugins/publish | `05-plugins` | yes |
| ✅ | Plugins / Create plugins | Measure plugin cost and usage | https://code.claude.com/docs/en/plugins/measure | `05-plugins` | yes |
| ✅ | Plugins / Create plugins | Recommend your plugin from your CLI | https://code.claude.com/docs/en/plugins/cli-hints | `05-plugins` | yes |
| ✅ | Plugins / Mods | Mods overview | https://code.claude.com/docs/en/plugins/mods/overview | `04-mcp-skills-mods` | yes |
| ✅ | Plugins / Mods | Create a mod | https://code.claude.com/docs/en/plugins/mods/create | `04-mcp-skills-mods` | yes |
| ✅ | Plugins / Mods | Mods reference | https://code.claude.com/docs/en/plugins/mods/reference | `04-mcp-skills-mods` | yes |
| ✅ | Plugins / Mods | Draw in the interface with a mod | https://code.claude.com/docs/en/plugins/mods/interface | `04-mcp-skills-mods` | yes (1,421 lines, 3 chunks) |
| ✅ | Plugins / Mods | Interface gallery for mods | https://code.claude.com/docs/en/plugins/mods/gallery | `04-mcp-skills-mods` | yes |
| ✅ | Plugins / Mods | React to events with a mod | https://code.claude.com/docs/en/plugins/mods/events | `04-mcp-skills-mods` | yes |
| ✅ | Plugins / Mods | Use the mods API | https://code.claude.com/docs/en/plugins/mods/api | `04-mcp-skills-mods` | yes |
| ✅ | Plugins / Mods | Test a mod | https://code.claude.com/docs/en/plugins/mods/test | `04-mcp-skills-mods` | yes |
| ✅ | Plugins / Mods | Troubleshoot a mod | https://code.claude.com/docs/en/plugins/mods/troubleshoot | `04-mcp-skills-mods` | yes |
| ✅ | Plugins / Run a marketplace | Create a marketplace | https://code.claude.com/docs/en/plugins/create-marketplace | `05-plugins` | yes |
| ✅ | Plugins / Run a marketplace | Host and maintain a marketplace | https://code.claude.com/docs/en/plugins/host-marketplace | `05-plugins` | yes |
| ✅ | Plugins / Run a marketplace | Recommend plugins for your org | https://code.claude.com/docs/en/plugins/relevance | `05-plugins` | yes |
| ✅ | Plugins / Manage plugins for your organization | Manage Claude Code plugins for your organization | https://code.claude.com/docs/en/plugins/org | `05-plugins` | yes |
| ✅ | Plugins / Manage plugins for your organization | Manage mods for your organization | https://code.claude.com/docs/en/plugins/mods/admin | `05-plugins` | yes |
| ✅ | Plugins / Troubleshooting | Troubleshoot plugins | https://code.claude.com/docs/en/plugins/troubleshooting | `05-plugins` | yes (3 chunks) |
| ✅ | Plugins / Troubleshooting | Plugin loading reference | https://code.claude.com/docs/en/plugins/loading | `05-plugins` | yes |
| ✅ | Plugins / Reference | Plugin manifest reference | https://code.claude.com/docs/en/plugins/manifest-reference | `05-plugins` | yes (2 chunks) |
| ✅ | Plugins / Reference | Marketplace reference | https://code.claude.com/docs/en/plugins/marketplace-reference | `05-plugins` | yes (2 chunks) |
| ✅ | Plugins / Reference | Plugin commands reference | https://code.claude.com/docs/en/plugins/cli-reference | `05-plugins` | yes (3 chunks) |
| ✅ | Administration / Setup and access | Set up Claude Code for your organization | https://code.claude.com/docs/en/admin-setup | `09-administration` | yes |
| ✅ | Administration / Setup and access | Advanced setup | https://code.claude.com/docs/en/setup | `09-administration` | yes |
| ✅ | Administration / Setup and access | Authentication | https://code.claude.com/docs/en/authentication | `09-administration` | yes |
| ✅ | Administration / Setup and access | Deploy managed settings | https://code.claude.com/docs/en/managed-settings | `09-administration` | yes (2 chunks) |
| ✅ | Administration / Setup and access | Configure server-managed settings | https://code.claude.com/docs/en/server-managed-settings | `09-administration` | yes |
| ✅ | Administration / Setup and access | Control MCP server access for your organization | https://code.claude.com/docs/en/managed-mcp | `09-administration` | yes |
| ✅ | Administration / Setup and access | Configure auto mode | https://code.claude.com/docs/en/auto-mode-config | `09-administration` | yes |
| ✅ | Administration / Setup and access | Require Bash sandboxing for your organization | https://code.claude.com/docs/en/sandbox-admin-config | `09-administration` | yes |
| ✅ | Administration / Deployment | Enterprise deployment overview | https://code.claude.com/docs/en/third-party-integrations | `09-administration` | yes |
| ✅ | Administration / Deployment | Feature availability | https://code.claude.com/docs/en/feature-availability | `09-administration` | yes |
| ✅ | Administration / Deployment | Claude Code on Amazon Bedrock | https://code.claude.com/docs/en/amazon-bedrock | `09-administration` | yes |
| ✅ | Administration / Deployment | Claude Code on Claude Platform on AWS | https://code.claude.com/docs/en/claude-platform-on-aws | `09-administration` | yes |
| ✅ | Administration / Deployment | Claude Code with Claude Models on Google Cloud (Anthropic managed) | https://code.claude.com/docs/en/claude-models-on-google-cloud-anthropic-managed | `09-administration` | yes |
| ✅ | Administration / Deployment | Claude Code on Google Cloud's Agent Platform | https://code.claude.com/docs/en/google-vertex-ai | `09-administration` | yes |
| ✅ | Administration / Deployment | Claude Code on Microsoft Foundry | https://code.claude.com/docs/en/microsoft-foundry | `09-administration` | yes |
| ✅ | Administration / Deployment | Enterprise network configuration | https://code.claude.com/docs/en/network-config | `09-administration` | yes |
| ✅ | Administration / Deployment | Run Claude Code behind a corporate launcher | https://code.claude.com/docs/en/corporate-launcher | `09-administration` | yes |
| ✅ | Administration / Deployment | Development containers | https://code.claude.com/docs/en/devcontainer | `09-administration` | yes |
| ✅ | Administration / Gateways | Run Claude Code through a gateway | https://code.claude.com/docs/en/gateways | `09-administration` | yes |
| ✅ | Administration / Gateways | Claude apps gateway for Amazon Bedrock, Claude Platform on AWS, Google Cloud, and Microsoft Foundry | https://code.claude.com/docs/en/claude-apps-gateway | `09-administration` | yes |
| ✅ | Administration / Gateways | Claude apps gateway configuration | https://code.claude.com/docs/en/claude-apps-gateway-config | `09-administration` | yes (6 chunks) |
| ✅ | Administration / Gateways | Claude apps gateway spend limits | https://code.claude.com/docs/en/claude-apps-gateway-spend-limits | `09-administration` | yes |
| ✅ | Administration / Gateways | Claude apps gateway deployment and operations | https://code.claude.com/docs/en/claude-apps-gateway-deploy | `09-administration` | yes (2 chunks) |
| ✅ | Administration / Gateways | Deploy Claude apps gateway on AWS | https://code.claude.com/docs/en/claude-apps-gateway-on-aws | `09-administration` | yes |
| ✅ | Administration / Gateways | Deploy Claude apps gateway on Google Cloud | https://code.claude.com/docs/en/claude-apps-gateway-on-gcp | `09-administration` | yes |
| ✅ | Administration / Gateways | Other LLM gateways | https://code.claude.com/docs/en/llm-gateway | `09-administration` | yes |
| ✅ | Administration / Gateways | Connect Claude Code to an LLM gateway | https://code.claude.com/docs/en/llm-gateway-connect | `09-administration` | yes |
| ✅ | Administration / Gateways | Roll out an LLM gateway for your organization | https://code.claude.com/docs/en/llm-gateway-rollout | `09-administration` | yes |
| ✅ | Administration / Gateways | Claude Code gateway compatibility guide | https://code.claude.com/docs/en/llm-gateway-protocol | `09-administration` | yes |
| ✅ | Administration / Usage and costs | Monitoring | https://code.claude.com/docs/en/monitoring-usage | `09-administration` | yes (7 chunks) |
| ✅ | Administration / Usage and costs | Manage costs effectively | https://code.claude.com/docs/en/costs | `09-administration` | yes |
| ✅ | Administration / Usage and costs | Track team usage with analytics | https://code.claude.com/docs/en/analytics | `09-administration` | yes |
| ✅ | Administration / Security and data | Security | https://code.claude.com/docs/en/security | `09-administration` | yes |
| ✅ | Administration / Security and data | Data usage | https://code.claude.com/docs/en/data-usage | `09-administration` | yes |
| ✅ | Administration / Security and data | Zero data retention | https://code.claude.com/docs/en/zero-data-retention | `09-administration` | yes |
| ✅ | Administration / Security and data | Set up Claude Code (local mode) for a HIPAA-ready organization | https://code.claude.com/docs/en/hipaa-setup | `09-administration` | yes |
| ✅ | Administration / Adoption | Communications kit | https://code.claude.com/docs/en/communications-kit | `09-administration` | yes |
| ✅ | Administration / Adoption | Champion kit | https://code.claude.com/docs/en/champion-kit | `09-administration` | yes |
| ✅ | Configuration / Settings | Settings files and precedence | https://code.claude.com/docs/en/settings | `06-settings-permissions` | yes |
| ✅ | Configuration / Settings | All settings | https://code.claude.com/docs/en/settings-reference | `06-settings-permissions` | yes (read in 17 chunks, lines 1–6478) |
| ✅ | Configuration / Settings | Example settings files | https://code.claude.com/docs/en/settings-example | `06-settings-permissions` | yes |
| ✅ | Configuration / Permissions and sandboxing | Configure permissions | https://code.claude.com/docs/en/permissions | `06-settings-permissions` | yes |
| ✅ | Configuration / Permissions and sandboxing | Choose a permission mode | https://code.claude.com/docs/en/permission-modes | `06-settings-permissions` | yes |
| ✅ | Configuration / Permissions and sandboxing | Auto mode classifier request charges | https://code.claude.com/docs/en/auto-mode-classifier-billing | `06-settings-permissions` | yes |
| ✅ | Configuration / Permissions and sandboxing | Choose a sandbox environment | https://code.claude.com/docs/en/sandbox-environments | `06-settings-permissions` | yes |
| ✅ | Configuration / Permissions and sandboxing | Bash sandboxing overview | https://code.claude.com/docs/en/sandboxing | `06-settings-permissions` | yes |
| ✅ | Configuration / Permissions and sandboxing | Set up Bash sandboxing | https://code.claude.com/docs/en/sandbox-setup | `06-settings-permissions` | yes |
| ✅ | Configuration / Permissions and sandboxing | Bash sandboxing reference | https://code.claude.com/docs/en/sandbox-reference | `06-settings-permissions` | yes |
| ✅ | Configuration / Permissions and sandboxing | Troubleshoot Bash sandboxing | https://code.claude.com/docs/en/sandbox-troubleshooting | `06-settings-permissions` | yes |
| ✅ | Configuration / Environments | Configure cloud environments | https://code.claude.com/docs/en/cloud-environments | `07-env-model-interface` | yes |
| ✅ | Configuration / Environments | Self-hosted environments | https://code.claude.com/docs/en/self-hosted-environments | `07-env-model-interface` | yes |
| ✅ | Configuration / Environments | Self-hosted environments quickstart | https://code.claude.com/docs/en/self-hosted-environments-quickstart | `07-env-model-interface` | yes |
| ✅ | Configuration / Environments | Deploy self-hosted environments to production | https://code.claude.com/docs/en/self-hosted-environments-deploy | `07-env-model-interface` | yes |
| ✅ | Configuration / Environments | Customize sessions in self-hosted environments | https://code.claude.com/docs/en/self-hosted-environments-configuration | `07-env-model-interface` | yes |
| ✅ | Configuration / Environments | Test self-hosted environments end to end | https://code.claude.com/docs/en/self-hosted-environments-testing | `07-env-model-interface` | yes |
| ✅ | Configuration / Environments | Self-hosted environments reference | https://code.claude.com/docs/en/self-hosted-environments-reference | `07-env-model-interface` | yes |
| ✅ | Configuration / Environments | Verify session identity in self-hosted environments | https://code.claude.com/docs/en/self-hosted-environments-identity | `07-env-model-interface` | yes |
| ✅ | Configuration / Model and responses | Model configuration | https://code.claude.com/docs/en/model-config | `07-env-model-interface` | yes |
| ✅ | Configuration / Model and responses | Speed up responses with fast mode | https://code.claude.com/docs/en/fast-mode | `07-env-model-interface` | yes |
| ✅ | Configuration / Model and responses | Escalate hard decisions with the advisor tool | https://code.claude.com/docs/en/advisor | `07-env-model-interface` | yes |
| ✅ | Configuration / Model and responses | Run tool calls from code with Code Mode | https://code.claude.com/docs/en/code-mode | `07-env-model-interface` | yes |
| ✅ | Configuration / Model and responses | Output styles | https://code.claude.com/docs/en/output-styles | `07-env-model-interface` | yes |
| ✅ | Configuration / Interface | Configure your terminal for Claude Code | https://code.claude.com/docs/en/terminal-config | `07-env-model-interface` | yes |
| ✅ | Configuration / Interface | Fullscreen rendering | https://code.claude.com/docs/en/fullscreen | `07-env-model-interface` | yes |
| ✅ | Configuration / Interface | Use Claude Code with a screen reader | https://code.claude.com/docs/en/accessibility | `07-env-model-interface` | yes |
| ✅ | Configuration / Interface | Voice dictation | https://code.claude.com/docs/en/voice-dictation | `07-env-model-interface` | yes |
| ✅ | Configuration / Interface | Customize your status line | https://code.claude.com/docs/en/statusline | `07-env-model-interface` | yes |
| ✅ | Configuration / Interface | Customize keyboard shortcuts | https://code.claude.com/docs/en/keybindings | `07-env-model-interface` | yes |
| ✅ | Reference / Reference | CLI reference | https://code.claude.com/docs/en/cli-reference | `11-reference` | yes |
| ✅ | Reference / Reference | Commands | https://code.claude.com/docs/en/commands | `11-reference` | yes |
| ✅ | Reference / Reference | Environment variables | https://code.claude.com/docs/en/env-vars | `11-reference` | yes |
| ✅ | Reference / Reference | Tools reference | https://code.claude.com/docs/en/tools-reference | `11-reference` | yes |
| ✅ | Reference / Reference | Interactive mode | https://code.claude.com/docs/en/interactive-mode | `11-reference` | yes |
| ✅ | Reference / Reference | Checkpointing | https://code.claude.com/docs/en/checkpointing | `11-reference` | yes |
| ✅ | Reference / Reference | Hooks reference | https://code.claude.com/docs/en/hooks | `11-reference` | yes |
| ✅ | Reference / Reference | Channels reference | https://code.claude.com/docs/en/channels-reference | `11-reference` | yes |
| ✅ | Reference / Glossary | Glossary | https://code.claude.com/docs/en/glossary | `01-core-usage` | yes |
| ✅ | Agent SDK / Agent SDK | Agent SDK overview | https://code.claude.com/docs/en/agent-sdk/overview | `12-agent-sdk` | yes |
| ✅ | Agent SDK / Agent SDK | Quickstart | https://code.claude.com/docs/en/agent-sdk/quickstart | `12-agent-sdk` | yes |
| ✅ | Agent SDK / Agent SDK | Migrate to Claude Agent SDK | https://code.claude.com/docs/en/agent-sdk/migration-guide | `12-agent-sdk` | yes |
| ✅ | Agent SDK / Agent SDK | Troubleshoot the Agent SDK | https://code.claude.com/docs/en/agent-sdk/troubleshooting | `12-agent-sdk` | yes |
| ✅ | Agent SDK / Build agents | Configure your agent | https://code.claude.com/docs/en/agent-sdk/configuration | `12-agent-sdk` | yes |
| ✅ | Agent SDK / Build agents | Examples | https://code.claude.com/docs/en/agent-sdk/examples | `12-agent-sdk` | yes |
| ✅ | Agent SDK / Core concepts | How the agent loop works | https://code.claude.com/docs/en/agent-sdk/agent-loop | `12-agent-sdk` | yes |
| ✅ | Agent SDK / Core concepts | Use Claude Code features in the SDK | https://code.claude.com/docs/en/agent-sdk/claude-code-features | `12-agent-sdk` | yes |
| ✅ | Agent SDK / Core concepts | Work with sessions | https://code.claude.com/docs/en/agent-sdk/sessions | `12-agent-sdk` | yes |
| ✅ | Agent SDK / Core concepts | Persist sessions to external storage | https://code.claude.com/docs/en/agent-sdk/session-storage | `12-agent-sdk` | yes |
| ✅ | Agent SDK / Input and output | Send messages to a running agent | https://code.claude.com/docs/en/agent-sdk/streaming-vs-single-mode | `12-agent-sdk` | yes |
| ✅ | Agent SDK / Input and output | Handle approvals and user input | https://code.claude.com/docs/en/agent-sdk/user-input | `12-agent-sdk` | yes |
| ✅ | Agent SDK / Input and output | Stream responses in real-time | https://code.claude.com/docs/en/agent-sdk/streaming-output | `12-agent-sdk` | yes |
| ✅ | Agent SDK / Input and output | Get structured output from agents | https://code.claude.com/docs/en/agent-sdk/structured-outputs | `12-agent-sdk` | yes |
| ✅ | Agent SDK / Extend with tools | Give Claude custom tools | https://code.claude.com/docs/en/agent-sdk/custom-tools | `12-agent-sdk` | yes |
| ✅ | Agent SDK / Extend with tools | Connect to external tools with MCP | https://code.claude.com/docs/en/agent-sdk/mcp | `12-agent-sdk` | yes |
| ✅ | Agent SDK / Extend with tools | Scale to many tools with tool search | https://code.claude.com/docs/en/agent-sdk/tool-search | `12-agent-sdk` | yes |
| ✅ | Agent SDK / Extend with tools | Subagents in the SDK | https://code.claude.com/docs/en/agent-sdk/subagents | `12-agent-sdk` | yes |
| ✅ | Agent SDK / Customize behavior | Modifying system prompts | https://code.claude.com/docs/en/agent-sdk/modifying-system-prompts | `12-agent-sdk` | yes |
| ✅ | Agent SDK / Customize behavior | Extend agents with skills | https://code.claude.com/docs/en/agent-sdk/skills | `12-agent-sdk` | yes |
| ✅ | Agent SDK / Customize behavior | Plugins in the SDK | https://code.claude.com/docs/en/agent-sdk/plugins | `12-agent-sdk` | yes |
| ✅ | Agent SDK / Control and observability | Configure permissions | https://code.claude.com/docs/en/agent-sdk/permissions | `12-agent-sdk` | yes |
| ✅ | Agent SDK / Control and observability | Intercept and control agent behavior with hooks | https://code.claude.com/docs/en/agent-sdk/hooks | `12-agent-sdk` | yes |
| ✅ | Agent SDK / Control and observability | Rewind file changes with checkpointing | https://code.claude.com/docs/en/agent-sdk/file-checkpointing | `12-agent-sdk` | yes |
| ✅ | Agent SDK / Control and observability | Track cost and usage | https://code.claude.com/docs/en/agent-sdk/cost-tracking | `12-agent-sdk` | yes |
| ✅ | Agent SDK / Control and observability | Observability with OpenTelemetry | https://code.claude.com/docs/en/agent-sdk/observability | `12-agent-sdk` | yes |
| ✅ | Agent SDK / Control and observability | Track todos | https://code.claude.com/docs/en/agent-sdk/todo-tracking | `12-agent-sdk` | yes |
| ✅ | Agent SDK / Deployment | Hosting the Agent SDK | https://code.claude.com/docs/en/agent-sdk/hosting | `12-agent-sdk` | yes |
| ✅ | Agent SDK / Deployment | Securely deploying AI agents | https://code.claude.com/docs/en/agent-sdk/secure-deployment | `12-agent-sdk` | yes |
| ✅ | Agent SDK / SDK references | Agent SDK reference - TypeScript | https://code.claude.com/docs/en/agent-sdk/typescript | `12-agent-sdk` | yes (read in 8 chunks, all 6413 lines) |
| ✅ | Agent SDK / SDK references | TypeScript SDK V2 session API (removed) | https://code.claude.com/docs/en/agent-sdk/typescript-v2-preview | `12-agent-sdk` | yes |
| ✅ | Agent SDK / SDK references | Agent SDK reference - Python | https://code.claude.com/docs/en/agent-sdk/python | `12-agent-sdk` | yes (read in 5 chunks, all 3778 lines) |
| ✅ | Resources / SDK references | Legal and compliance | https://code.claude.com/docs/en/legal-and-compliance | `09-administration` | yes |

## External sources reviewed (group `13-external`)


| Source | Tier | Title | Read fully? | Size note |
|---|---|---|---|---|
| https://github.com/anthropics/claude-code (README, SECURITY, plugins/README, .claude-plugin/marketplace.json, .claude/commands/commit-push-pr.md, mods/README, mods plugin.json/hooks.json, examples/hooks, examples/settings, examples/mdm, examples/gateway/aws) | OFFICIAL-ANTHROPIC | Claude Code repo | yes for listed files; partial for mods/* READMEs (sec-default 62 KB, easel, telemetry: intro sections) and mods/types/claude-code.d.ts (1.06 MB, regex-extracted names only); CHANGELOG skipped per brief | tree 4823 paths |
| https://github.com/anthropics/claude-plugins-official (README, marketplace.json, tree, ~15 plugin manifests/hooks) | OFFICIAL-ANTHROPIC | Official plugin marketplace | README yes; marketplace.json analysed programmatically (all 316 entries); plugin folders by tree listing + selected manifests | marketplace.json 190 KB |
| https://github.com/anthropics/skills (README, marketplace.json, spec, template, tree) | OFFICIAL-ANTHROPIC | Agent Skills example repo | yes (individual SKILL.md bodies not read) | small |
| https://agentskills.io/specification (+ client-implementation/adding-skills-support) | OFFICIAL spec (open standard referenced by anthropics/skills) | Agent Skills specification | spec yes; client guide partial (headings + key lines) | 8 KB + 21 KB |
| https://github.com/anthropics/claude-agent-sdk-typescript (README, CHANGELOG, tree) | OFFICIAL-ANTHROPIC | TS Agent SDK | README yes; CHANGELOG partial (latest ~15 versions + grep for breaking/deprecated across all) | CHANGELOG 127 KB |
| https://github.com/anthropics/claude-agent-sdk-python (README, CHANGELOG, tree) | OFFICIAL-ANTHROPIC | Python Agent SDK | README partial (all headings + key sections); CHANGELOG partial (top + grep) | CHANGELOG 62 KB |
| https://modelcontextprotocol.io/specification/2026-07-28 (changelog, deprecated, versioning, index, architecture, basic, transports, authorization, tools, MRTR, discover) | OFFICIAL-MCP | MCP spec latest revision | changelog + deprecated + versioning (key parts) yes; others partial (headings + key sections) | ~340 KB fetched |
| https://modelcontextprotocol.io/extensions/overview, /client-matrix, /apps/overview, /tasks/overview | OFFICIAL-MCP | MCP extensions | overview + matrix yes (matrix cells empty in export); apps/tasks partial | |
| https://modelcontextprotocol.io/registry/about | OFFICIAL-MCP | MCP Registry | first half | 7 KB |
| https://platform.claude.com/docs/en/about-claude/models/overview | OFFICIAL-ANTHROPIC | Models overview | yes | 20 KB |
| https://platform.claude.com/docs/en/agents-and-tools/mcp-connector | OFFICIAL-ANTHROPIC | MCP connector | partial (config tables, limitations, beta headers) | 72 KB |
| https://platform.claude.com/docs/en/agents-and-tools/tool-use/overview | OFFICIAL-ANTHROPIC | Tool use overview | partial | 33 KB |
| https://platform.claude.com/docs/en/agents-and-tools/agent-skills/overview | OFFICIAL-ANTHROPIC | Agent Skills (API) | partial (where skills work, structure, limits) | 26 KB |
| https://platform.claude.com/docs/en/build-with-claude/prompt-caching | OFFICIAL-ANTHROPIC | Prompt caching | partial (TTL, pricing, limits, invalidation) | 157 KB |
| https://platform.claude.com/docs/en/build-with-claude/files | OFFICIAL-ANTHROPIC | Files API | partial (limits, lifecycle, migration) | 43 KB |
| https://platform.claude.com/docs/en/build-with-claude/extended-thinking | OFFICIAL-ANTHROPIC | Extended thinking | partial (status) | 24 KB |
| https://platform.claude.com/docs/en/build-with-claude/context-windows | OFFICIAL-ANTHROPIC | Context windows | partial | 19 KB |
| https://platform.claude.com/docs/en/manage-claude/rate-limits-api | OFFICIAL-ANTHROPIC | Rate Limits API | partial (limiter types only) | |
| https://claude.com/docs/claude-tag/concepts/for-claude-code-users | OFFICIAL-ANTHROPIC | Claude Tag for Claude Code users | yes | 11 KB |
| https://claude.com/docs/claude-tag/users/proactivity | OFFICIAL-ANTHROPIC | Set up routines | yes | 10 KB |
| https://claude.com/docs/claude-tag/users/memory | OFFICIAL-ANTHROPIC | What Claude Tag remembers | yes | 7 KB |
| https://claude.com/docs/claude-tag/admins/skills-repo | OFFICIAL-ANTHROPIC | Skills repository | yes | 9 KB |
| https://claude.com/docs/claude-tag/admins/setup-overview | OFFICIAL-ANTHROPIC | Set up Claude Tag | partial (requirements + headings) | 27 KB |
| https://claude.com/docs/claude-tag/concepts/how-it-works | OFFICIAL-ANTHROPIC | How Claude Tag works | partial | 32 KB |
| https://claude.com/docs/claude-tag/admins/add-connections | OFFICIAL-ANTHROPIC | Give Claude access to your tools | partial (bundles, plugins) | 41 KB |
| https://claude.com/docs/claude-tag/concepts/glossary, /users/commands, /overview | OFFICIAL-ANTHROPIC | Glossary / commands / overview | partial | |
| https://louiswang524.github.io/blog/claude-code-plugin-skill-system | THIRD-PARTY | Plugin and skill system write-up | via WebFetch summary | |
| https://y-agent.github.io/inside-claude-code/13-plugin-architecture.html | THIRD-PARTY | Inside Claude Code: plugin architecture | via WebFetch summary | |

Not read: remaining ~70 Claude Tag pages (per-service connections, federated access, use cases); MCP registry sub-pages; platform pricing, effort, thinking, server tools; individual SKILL.md bodies in anthropics/skills; third-party plugin repos referenced from marketplace.json.
