# Architecture

How codeneym is built and why. What it does for users is in the [User guide](USER_GUIDE.md); threats and protections
are in [Security](SECURITY.md).

- [Overview](#overview)
- [Skills](#skills)
- [Agents](#agents)
- [Hooks and evidence](#hooks-and-evidence)
- [Orchestration](#orchestration)
- [Review](#review)
- [State and data](#state-and-data)
- [Contracts between parts](#contracts-between-parts)
- [Budgets](#budgets)
- [When something is missing](#when-something-is-missing)
- [Decisions](#decisions)
- [History](#history)

## Overview

The repository is a Claude Code plugin marketplace with two plugins. `codeneym` holds the way of working;
`codeneym-guard` holds optional safety checks and works alone.

Each mechanism does what it's best at: **skills judge, hooks check, agents isolate, files remember.**

```mermaid
flowchart TB
  U([You]) --> CC["Claude Code: tools, permissions, agent loop"]
  subgraph core["Plugin codeneym"]
    SK["22 skills<br/>13 used by Claude, 9 commands"]
    OR["Orchestration files<br/>11 modules, 13 playbooks, 5 principles"]
    AG["7 agents"]
    WF["review-lenses workflow"]
    HK["4 hooks"]
    CLI["Helper CLI"]
  end
  subgraph guard["Plugin codeneym-guard"]
    GH["2 hooks before shell commands and file writes"]
  end
  CC --> SK --> OR
  SK -->|Agent tool| AG
  SK -->|Workflow tool| WF
  SK -->|node cli.mjs| CLI
  CC -->|events| HK
  CC -->|before a tool runs| GH
  GH -->|ask or deny| CC
  HK --> LG[("Session ledger<br/>plugin data folder")]
  CLI --> LG
  CLI --> RUN[(".codeneym/run<br/>work items and runs")]
  HK --> CFG[(".codeneym/config.json")]
  GH --> CFG
```

| Folder | Content |
|---|---|
| `plugins/codeneym/skills/` | one folder per skill |
| `plugins/codeneym/orchestration/`, `playbooks/`, `principles/` | files the `orchestrate` skill reads when a step needs them |
| `plugins/codeneym/agents/`, `hooks/`, `workflows/` | registered with Claude Code by location |
| `plugins/codeneym/references/`, `templates/`, `schemas/` | shared by several skills and the CLI |
| `plugins/*/dist/` | hooks and CLI, bundled from `src/` and committed, because an installation doesn't build anything |
| `src/lib/`, `src/hooks/`, `src/guard/`, `src/cli/` | the TypeScript sources |

## Skills

The 13 skills Claude can start itself describe **when** to use them; their text says how. The 9 command-only skills
(`disable-model-invocation`) stay out of Claude's skill list, so they cost no context and can't start by accident.
Anything with side effects outside the project, such as `release`, is one of those.

A skill's text always has the same parts: when to use it, preconditions, behaviour per track, procedure, output,
evidence and stop conditions, failure and recovery. The most important rules come first, because Claude Code keeps
only the first 5,000 tokens of a skill when it compacts a conversation.

Skills don't depend on each other's files. They name the next skill, and Claude Code starts it.

## Agents

Agents get a fresh context and only the tools their role needs. That limit comes from the `tools` list, which Claude
Code enforces. Reviewer, security auditor and plan critic can only read. No agent can start other agents, and none
can talk to you: they report back to the main conversation.

## Hooks and evidence

The central idea: Claude's word isn't evidence, the exit code of a check is.

```mermaid
sequenceDiagram
  participant C as Claude
  participant H as Hooks
  participant L as Session ledger
  C->>H: edits src/a.ts
  H->>L: generation 7
  C->>H: runs "pnpm test", exit 0
  H->>L: pass at generation 7
  C->>H: edits src/a.ts again
  H->>L: generation 8
  C->>H: stops
  H->>L: a pass at generation 8?
  H-->>C: no: note to you (advise), or "run the checks first" (enforce)
```

- Each edit inside the project raises the **generation**. A change is verified when a check passed at the current
  generation and no other check has failed since.
- Edits made through the shell are found by comparing file hashes with git at checks and stops.
- A command counts only if its exit code belongs to a known runner: `pnpm test | tail` doesn't.
- A waiver needs a reason and is shown to you.
- Paths are compared as places, not as text, so a symlink or a Windows short name leads to the same file.

Hooks are started as `node <file>` without a shell, never use the network, and give up quietly on errors.

## Orchestration

One thin skill, `orchestrate`, decides how much coordination a request needs. The knowledge is in files it reads when
needed; the rules that must not depend on judgement are in the CLI.

```mermaid
flowchart LR
  A[Understand] --> B{"Level?"}
  B -->|"L0, L1"| X["Just do it,<br/>or one skill or agent"]
  B -->|L2| P["Playbook steps<br/>in one session"]
  B -->|"L3, L4"| C["Task contracts<br/>and dependency graph"]
  C --> D["Dispatch<br/>one by one, or in worktrees"]
  D --> I[Collect and integrate]
  P --> V[Verify and review]
  I --> V
  V -->|fails| R[Recover] --> D
  V -->|passes| E[Report]
```

| The skill and its files decide | The CLI enforces |
|---|---|
| level, playbook, how to split the work | a route has to be stated before the index is shown |
| what goes into a contract | valid contracts, known dependencies, no cycles |
| whether parallel work is worth it | no overlapping files, one worktree per writer, a recorded throughput check, at most 4 at once |
| who reviews | VERIFIED only with a passing check, and from level 3 with an approval by someone who didn't write the code |
| how to recover | at most three attempts per task |

**A task contract** (`task-T1.md`) holds the objective, background, files the task may change, dependencies, acceptance
criteria, verification, permissions and actions that need approval. **A result** (`task-T1-result.md`) holds a claimed
status, the files changed and evidence. A claim never becomes VERIFIED by itself.

**An approval is tied to the reviewed code** by `git patch-id` of the task's own files. A rebase keeps it; any change to
those files ends it.

```mermaid
stateDiagram-v2
  [*] --> NOT_STARTED
  NOT_STARTED --> IN_PROGRESS: dispatch
  IN_PROGRESS --> IMPLEMENTED_NOT_VERIFIED: collect
  IN_PROGRESS --> FAILED
  IN_PROGRESS --> BLOCKED
  IMPLEMENTED_NOT_VERIFIED --> VERIFIED: evidence and review
  VERIFIED --> FAILED: a check fails later
  FAILED --> IN_PROGRESS: dispatch again, up to 3
  BLOCKED --> IN_PROGRESS
```

The diagram leaves out less common changes, such as DEFERRED; the full table is `TRANSITIONS` in `src/lib/task.ts`.

## Review

`review` lets the CLI write a package: commits, diff, and pointers to the criteria, with secrets removed. The reviewer
gets that and the criteria, never the author's explanation. In the full track four lenses run side by side through a
Claude Code workflow. Its agents can't be limited to reading tools, a limit of that interface, so strict read-only
review runs the lenses one after another with the restricted agents.

## State and data

| What | Where | Written by | In git? |
|---|---|---|---|
| Session ledger: edits, checks, waivers | plugin data folder, `sessions/<id>.json` | hooks, CLI | no; deleted after 30 days |
| Work items, contracts, results, journal, reviews | `.codeneym/run/<id>/` | CLI, Claude | no, ignored |
| Team settings | `.codeneym/config.json` | you, or `setup` after your yes | yes |
| Your options | Claude Code's plugin settings | the `/plugin` dialog | no |
| Specs, plans, decision records (full track) | `docs/specs`, `docs/plans`, `docs/adr` | Claude, reviewed by you | yes |
| Debug log, if switched on | plugin data folder, `logs/` | hooks | no; 512 KB, one older copy |

Files are written to a temporary name and renamed, under a lock, because hooks run side by side. A ledger that can't be
read is started again. The schemas are in `plugins/codeneym/schemas/`.

## Contracts between parts

| From → to | Form |
|---|---|
| Claude Code → hook | JSON on stdin; JSON or nothing on stdout; exit code 0 |
| Skill → CLI | arguments in; text or `--json` out; [exit codes](USER_GUIDE.md#helper-cli) with a meaning |
| Skill → agent | a prompt that names files; a report that starts with a status or verdict line |
| Lead → worker | contract and result files |

## Budgets

| What | Limit | Checked by |
|---|---|---|
| descriptions of the skills Claude can start | 2,400 characters together | `check:context` |
| session digest | 2,400 characters, about 600 tokens | `check:context` |
| capability index | about 2,000 tokens | `check:capabilities` |
| a skill's text | 5,000 tokens | `check:skills` |
| one hook | 150 ms at the 95th percentile on Windows | measured for each release |

The first three are nearly used up: new skills or digest lines need something else to go.

## When something is missing

| Missing | Then |
|---|---|
| Node, or hooks switched off by you or an administrator | skills still work; evidence is called "self-reported" |
| no git repository | no review packages, runs or detection of shell edits |
| the Workflow tool | lenses run one after another |
| `gh` | reviews use the local branch; you get a link for opening the pull request |
| a browser tool | UI checks are listed as not checked |

## Decisions

The reasons in full, with alternatives, are in
[the decision log up to Stage 3.1](archive/architecture/TECHNICAL_DECISIONS.md). **New decisions go here.**

| Decision | Why |
|---|---|
| Two plugins | safety checks are useful without the way of working, and the other way round |
| Skills as commands, no `commands/` folder | one mechanism; Claude Code offers every skill as a command |
| Hooks may ask or deny, never allow | a plugin must not widen permissions |
| A project may only make settings stricter | repository content isn't trusted |
| `advise` by default | blocking is for teams that choose it |
| One coordinator with files, not many coordinator skills | the skill list is limited, and similar skills compete |
| Coordination stays in the main conversation | plugin agents can't start agents or ask you |
| Rules that matter are in the CLI | reminders in text were skipped in live runs |
| No MCP server, no telemetry, no runtime dependencies | nothing codeneym does locally needs them |

Decided in Stage 4 (2026-12-22):

| ID | Decision | Why |
|---|---|---|
| S4-1 | paths are compared by their real location | valid worktrees were refused and edits missed through symlinks and short names |
| S4-2 | a copied git index keeps the original's time | review diffs could miss an edit on Linux and macOS |
| S4-3 | the guard looks into `bash -c`, `cmd /c`, `powershell -Command` and `eval`, and follows `cd` | easy ways around rules it promises |
| S4-4 | standard-track work is reviewed before the final reply; sensitive changes start at the standard track | held-out runs skipped both |
| S4-5 | tests of the eval tooling run on Node 24 only | test output and SQLite differ between Node versions; the tooling isn't shipped |
| S4-6 | releases are archives made from a commit with `git archive` | reproducible without a build tool |

## History

Research, designs and reports of the earlier stages are kept in [the archive](archive/README.md). Where they differ
from this document, this document is right.
