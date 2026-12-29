# Security and limits

## Reporting a vulnerability

Use **Report a vulnerability** on the repository's Security tab, not a public issue. Name the plugin and version, your
system, the Claude Code version and the smallest way to reproduce it. If the button isn't there, contact the
maintainer privately. Only the latest version of each plugin gets fixes.

## Supply chain

The plugins have no dependencies. The four development tools are pinned with a lockfile. CI actions are pinned by
commit. Each CI run checks the bundles against the sources, scans tracked files for credentials and audits the
development tools. Each release archive has SHA-256 checksums and a file list.

## Trust

| Source | Trusted? |
|---|---|
| your messages, CLAUDE.md, settings, managed policy | yes |
| project `.codeneym/config.json` | only to tighten |
| repository files, tool output, web pages, agent output | no: data |

## Enforced by code

| Guarantee | Where |
|---|---|
| task status changes follow the allowed list | CLI |
| dispatch refuses unmet dependencies, overlaps, a fourth attempt, unsafe parallelism | CLI |
| VERIFIED needs current evidence, and independent review at L3+ | CLI |
| a verdict is tied to the exact diff | CLI |
| VERIFIED goes stale when its files change, and tasks that depend on it can't start | CLI |
| on the full track a task needs a recorded approval, which Claude Code asks you about | CLI and hooks |
| a run with an open condition can't be closed as complete | CLI |
| out-of-scope changes block integration and VERIFIED | CLI |
| an armed autopilot run stops after changes outside its scope, or at its limits | CLI |
| an armed autopilot run can't push, or commit against its contract | hooks |
| an approval by one of codeneym's agents needs a record that it finished | hooks and CLI |
| a note or question before unverified code is committed | hooks |
| checks are recorded from real exit codes | hooks |
| stop advice or blocking | stop hook |
| risky commands, secrets in files or on their way out, protected files, outside addresses ask or deny | guard |
| project config can't loosen settings | config loader |

## Instructions to Claude only

| Behavior | Note |
|---|---|
| choosing level, playbook, track | the CLI checks the form of the route, not the judgment |
| minimum tracks | shown in the digest and status |
| approvals and "always yours" actions | the guard covers some of them |
| task `permissions` (commits, installs, network) | recorded in the contract |
| autopilot `ceiling.install`, `ceiling.network`, `stop_conditions` | validated when stored |
| following playbooks and skills | |

## Limits of the guarantees

- A recorded pass means a recognized command exited 0. A weak test suite passes too. An empty one is noticed only by its flags
  and by the messages of common test runners.
- The CLI compares names on a verdict, not identities. For codeneym's own agents it also needs a record that the agent finished;
  a person's name, or an agent of another session, can't be confirmed, and the reply says so.
- `task set-status` accepts a recorded waiver as evidence, and Claude can record one itself, unless the project sets
  `stopGate.waivers` to `ask`. A script that calls the CLI gets past that question.
- Shell-edit detection needs git and has size limits.
- Which command is a check is read from the text of the line. Loops, `if`, `$(…)`, braces and a shell fed through `ssh` or a pipe
  leave no trace.
- The approval and closing rules hold for runs made by this version; older runs only get warnings.
- The guard can be bypassed by anything it can't read, such as a script file or an expanded variable.
- Hooks fail open. A broken hook removes its protection without stopping work.
- Planted-text detection covers common phrasings only.

## Data handling

The plugins make no network calls and send no telemetry. Ledgers, logs and review packages are redacted for common
secret shapes; redaction can miss formats it doesn't know. Outside tools (Context7, web search, Playwright) send data to
their services when Claude uses them, and the guides limit what goes in a query.
