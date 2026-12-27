# Overview

## What it is

The repository is a Claude Code plugin marketplace with two independent plugins.

| Plugin | Purpose | Needed? |
|---|---|---|
| `codeneym` | engineering workflows, review agents, a record of verification evidence | the main plugin |
| `codeneym-guard` | asks or denies before risky commands, file writes and browser addresses | optional |

## The whole picture

```mermaid
%%{init: {"theme":"base","themeVariables":{"darkMode":true,"background":"#121314","primaryColor":"#202122","mainBkg":"#202122","primaryTextColor":"#cccccc","textColor":"#cccccc","primaryBorderColor":"#1f6a8f","nodeBorder":"#1f6a8f","lineColor":"#1f6a8f","clusterBkg":"#121314","clusterBorder":"#333333","titleColor":"#cccccc","edgeLabelBackground":"#121314"}}}%%
flowchart TD
  you(["You"]) --> cc["Claude Code: tools,<br/>permissions, agent loop"]
  subgraph core["Plugin codeneym"]
    skills["22 skills<br/>2 start by themselves,<br/>20 when typed"]
    orch["Orchestration files<br/>12 modules, 13 playbooks,<br/>5 principles"]
    agents["8 agents"]
    wf["review-lenses<br/>workflow"]
    cli["Helper CLI"]
    hooks["8 hooks"]
  end
  subgraph guard["Plugin codeneym-guard"]
    g["3 hooks before shell<br/>commands, file writes<br/>and pages"]
  end
  cc --> skills
  cc -- "events" --> hooks
  cc -- "before a tool runs" --> g
  g -- "ask or deny" --> cc
  skills --> orch
  skills -- "Agent tool" --> agents
  skills -- "Workflow tool" --> wf
  skills -- "node cli.mjs" --> cli
  run[(".codeneym/run<br/>work items and runs")]
  ledger[("Session ledger<br/>plugin data folder")]
  config[(".codeneym/config.json")]
  cli --> run
  cli --> ledger
  cli --> config
  hooks --> ledger
  hooks --> config
  g --> config
```

## The problem it addresses

An AI coding assistant can say "done" or "tests pass" without having checked, can widen a task without saying so, and can
run a destructive command. codeneym answers this in four ways:

| Idea | How |
|---|---|
| **Skills judge** | written procedures say how to define, plan, build, debug, verify and review |
| **Hooks check** | scripts record what was really edited and which checks really passed |
| **Agents isolate** | reviewers get the change and the contract, not the author's explanation |
| **Files remember** | plans, contracts, verdicts and journals survive the session |

The design rule behind this: anything that must not depend on the model's judgment belongs in a hook or the CLI, not in
skill text.

## Contents of the main plugin

| Part | Count | Folder |
|---|---|---|
| Skills | 22 | `plugins/codeneym/skills/` |
| Agents | 8 | `plugins/codeneym/agents/` |
| Playbooks | 13 | `plugins/codeneym/playbooks/` |
| Orchestration modules | 12 | `plugins/codeneym/orchestration/` |
| Principle files | 5 | `plugins/codeneym/principles/` |
| References | 7 | `plugins/codeneym/references/` |
| Templates | 10 | `plugins/codeneym/templates/` |
| Integration guides | 3 | `plugins/codeneym/integrations/` |
| JSON schemas | 4 | `plugins/codeneym/schemas/` |
| Workflow | 1 | `plugins/codeneym/workflows/` |
| Hook scripts | 8, and one for the status line | `plugins/codeneym/dist/hooks/` |
| CLI | 1 | `plugins/codeneym/dist/cli.mjs`, with two more files in `dist/cli/` |

`codeneym-guard` has three hook scripts, and `dist/explain.mjs` to try out its rules.

## Properties

- **No runtime dependencies.** The shipped code is bundled JavaScript run by Node.
- **No network calls or telemetry** by the plugins.
- **Hooks fail open.** If a hook errors, Claude Code carries on as if it weren't there.
- **Repository content isn't trusted.** A project's config can only make behavior stricter.
- **Most skills wait for you.** Only `debug` and `audit` start by themselves.

## What it isn't

- It isn't a sandbox. The guard reduces accidents and isn't a security boundary.
- It doesn't force a process. Choosing routes, asking for approval and following playbooks are instructions to Claude.
- A passing check in the ledger means a recognized command exited 0. It says nothing about how good the tests are.

See [Security and limits](SECURITY.md).
