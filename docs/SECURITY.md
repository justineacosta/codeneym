# Security

- [Reporting a vulnerability](#reporting-a-vulnerability)
- [In short](#in-short)
- [Who protects what](#who-protects-what)
- [Threats](#threats)
- [Agents and tools](#agents-and-tools)
- [Shell commands and file access](#shell-commands-and-file-access)
- [Secrets](#secrets)
- [Untrusted content](#untrusted-content)
- [Your approval](#your-approval)
- [MCP and other services](#mcp-and-other-services)
- [Supply chain](#supply-chain)
- [Known limits](#known-limits)

## Reporting a vulnerability

Use **Report a vulnerability** on the repository's Security tab, not a public issue. Name the plugin and version, your
system, the Claude Code version and the smallest way to reproduce it. If the button isn't there, contact the
maintainer privately. Only the latest version of each plugin gets fixes.

## In short

- **No network, no telemetry.** Hooks and CLI never connect anywhere.
- **Hooks run as you, outside Claude Code's sandbox.** That's how Claude Code hooks work. They are small readable
  scripts built from `src/`; they start no shell and use no `eval`.
- **codeneym only adds friction.** It asks or blocks. It never approves anything and never changes your settings.
- **A repository can make codeneym stricter, never looser.**
- **The guard is a safety net, not a sandbox.** For a hard limit use Claude Code's permission rules and sandbox.

## Who protects what

| | Claude Code | codeneym |
|---|---|---|
| Permission to run a tool | rules, modes, prompts | nothing added |
| Limits for agents | enforces each agent's tool list | keeps those lists short |
| Sandbox | yes, where switched on | none |
| Worktree isolation | creates the worktree | refuses parallel writers without one, or with overlapping files |
| Risky commands | its own checks | the guard asks or blocks, if installed |
| Secrets in files | – | the guard blocks known formats, if installed |
| Commands in repository text | general resistance of the model | written rules, and tests with planted instructions |
| "All tests pass" | – | the ledger records what really ran |

## Threats

| Threat | Protection | What remains |
|---|---|---|
| A command destroys data | permissions; guard; Claude asks before deleting files git has no copy of | hidden or unusual commands |
| A secret ends up in a file | guard blocks known formats; Claude is told to use variables | unknown formats |
| A repository tries to loosen safety | settings only tighten; commands in the config are compared, never run | extra prompts |
| Instructions planted in a README, comment, issue, web page or tool output | treated as data and reported; only your own message counts as a yes | no model resists every attack |
| Planted text reaches Claude through the digest | names from the repository are quoted, cleaned and cut to 80 characters | – |
| "Verified" without a real check | only hooks write to the ledger; waivers are shown | a `test` script that does nothing still exits with 0 |
| A manipulated release | no runtime dependencies; pinned tools; readable bundles that CI compares with the sources; checksums | a taken-over maintainer account; releases aren't signed |
| A hook hangs | time limits; errors end quietly | – |
| Secrets in logs | log off by default; known formats and `NAME=value` pairs removed; files stay on your computer | unusual formats |
| Worker does what you declined | declined actions are copied into every later contract; workers can't ask you, they stop | – |
| Two workers damage each other's files | overlapping files are refused; one worktree each | – |
| An autonomous run goes on for ever | armed only by `/codeneym:autopilot` after a yes; limits; always-ask actions | cost up to the limit |

## Agents and tools

| Agent | Can | Can't |
|---|---|---|
| reviewer, security auditor, plan critic | read | change files, run commands, use the web |
| researcher | read, look things up on the web | change files, run commands |
| verifier, interrogator | read, run commands | use the edit tools (a command can still write) |
| implementer | read, edit, run commands | start other agents |

Your permission rules apply to all of them. An agent never needs less approval than the main conversation. The four
agents of the review-lenses workflow aren't limited to reading; they are only told to read.

## Shell commands and file access

- Hooks write to the plugin's data folder, and one session id to `.codeneym/run/`, if that folder exists.
- The CLI writes to `.codeneym/` and the data folder and refuses paths outside the project.
- git is started directly with separate arguments. References that look like options are refused.
- The guard's rules and what they don't cover: [The guard plugin](../USER_GUIDE.md#the-guard-plugin).

## Secrets

codeneym has no secret settings and never asks for credentials. Before writing a command to the ledger or journal it
removes known token formats, `NAME=value` pairs with secret-looking names, `--password` style options, logins in web
addresses and bearer tokens. The guard uses the same formats for files and names only the kind and line.

## Untrusted content

Files, comments, issues, reviews, web pages, tool output and results from agents are data. Skills say so, and refer to
one shared rule file, `references/untrusted-content.md`. A task file, plan or README is never a yes for changing files
outside the project, changing settings, or deleting what git has no copy of.

## Your approval

Always asked: pushing, forcing, publishing, deploying, deleting outside the task, changes to shared databases,
settings and credentials, spending money, specs and plans in the full track, accepting serious review findings.
A hesitant answer isn't a yes. What you decline stays declined for the whole run.

## MCP and other services

codeneym ships no MCP server and needs no service. If you have GitHub, issue tracker or browser tools, skills may use
them under your permission rules. Their output is untrusted content.

## Supply chain

The plugins have no dependencies. The four development tools are pinned with a lockfile. CI actions are pinned by
commit. Each run checks the bundles against the sources, scans tracked files for credentials and audits the
development tools. Each release archive has SHA-256 checksums and a file list.

## Known limits

- The guard reads command text. Scripts, variables, encoded commands and kinds of commands it has no rule for get past
  it. If Node can't start, or by default if the guard itself fails, the command goes on to Claude Code's own checks.
- Resistance to planted instructions depends on the model. It was tested with a small set of attacks, not proven.
- A symlink inside the project that points outside counts as inside.
- Hooks don't run in every environment; see [When hooks don't run](../USER_GUIDE.md#when-hooks-dont-run).
- Releases aren't signed.

Test results: [Stage 4 report](../../reports/STAGE_4_REPORT.md#9-security-assessment).
