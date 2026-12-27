# Architecture

> **Archived record, kept as written** (0.4.0-rc.3; only link targets were adjusted). Current: [documentation](../../03-architecture.md).

How codeneym is built and why. What it does for users is in the [User guide](USER_GUIDE.md); threats and protections
are in [Security](SECURITY.md).

- [Overview](#overview)
- [Source code](#source-code)
- [Skills](#skills)
- [Agents](#agents)
- [Hooks](#hooks)
- [Evidence](#evidence)
- [Orchestration](#orchestration)
- [Review](#review)
- [The guard](#the-guard)
- [State and data](#state-and-data)
- [Contracts between parts](#contracts-between-parts)
- [Budgets](#budgets)
- [When something is missing](#when-something-is-missing)
- [Decisions](#decisions)
- [History](#history)

## Overview

The repository is a Claude Code plugin marketplace with two plugins. `codeneym` holds the way of working;
`codeneym-guard` holds optional safety checks. Neither needs the other.

Each mechanism does what it's best at: **skills judge, hooks check, agents isolate, files remember.** A rule that must
not depend on judgement goes into a hook or the CLI, not into a skill's text.

```mermaid
flowchart TB
  U([You]) --> CC["Claude Code: tools, permissions, agent loop"]
  subgraph core["Plugin codeneym"]
    SK["22 skills<br/>2 start by themselves, 20 when typed"]
    OR["Orchestration files<br/>12 modules, 13 playbooks, 5 principles"]
    AG["8 agents"]
    WF["review-lenses workflow"]
    HK["5 hooks"]
    CLI["Helper CLI"]
  end
  subgraph guard["Plugin codeneym-guard"]
    GH["3 hooks before shell commands, file writes and pages"]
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
  CLI --> CFG
  GH --> CFG
```

| Folder in `plugins/codeneym/` | Content | Read |
|---|---|---|
| `skills/` | one folder per skill | by Claude Code, when a skill starts |
| `agents/`, `hooks/`, `workflows/` | registered with Claude Code by their location | by Claude Code |
| `orchestration/`, `playbooks/`, `principles/` | plain files, not skills, so they cost nothing until needed | by the `orchestrate` skill, one at a time |
| `references/`, `templates/`, `schemas/` | rules, formats and JSON Schemas that several skills share | by skills and agents |
| `dist/` | hooks and CLI, bundled from `src/` and committed, because an installation builds nothing | by Node |

## Source code

| Folder | Content |
|---|---|
| `src/hooks/`, `src/guard/`, `src/cli/` | the three programs. They don't depend on each other |
| `src/*/entry/` | a few lines per hook: read stdin, call the handler, print the answer. The logic is one folder up |
| `src/lib/` | shared: evidence, git, task contracts, runs, settings, paths, redaction |

`scripts/build-config.ts` maps each bundle in `dist/` to its entry file. esbuild writes nine readable bundles, each at
most 150 KB, the CLI 180 KB. The main modules in `src/lib/`:

| Module | Job |
|---|---|
| `hook-io.ts` | `runHook`: catches every error and exits with 0, so a hook can't break a session |
| `ledger.ts`, `tree.ts` | the session's evidence; finding edits that no edit tool made |
| `shell-tokenize.ts`, `verify-classifier.ts` | splitting command lines; deciding whether an exit code belongs to a check |
| `config.ts` | settings and options, and the rule that a project can only tighten |
| `task.ts`, `run.ts` | contracts, results, statuses, dependencies, autopilot limits |
| `browser.ts`, `integrations.ts` | what a browser step shows; the registry, and what Claude Code's files say is there |
| `verdicts.ts` | who counts as the author; whether verdicts add up to an approval |
| `worktree.ts` | what a worker really changed; copying its files into the main tree |
| `git.ts`, `patch-id.ts`, `bar-check.ts` | diffs that include new files; the identity of a reviewed diff; lowered checks |
| `paths.ts`, `fsx.ts` | comparing paths as places; atomic writes and locks |
| `redact.ts` | known secret formats, shared by the ledger, journal, log, review packages and guard |

## Skills

Claude can start two skills itself: `debug` and `audit` (`AUTO_START` in `scripts/lib/catalog.ts`). The other 20 have
`disable-model-invocation`: they stay out of Claude's skill list, so they cost no context and can't start by accident. Why
so few: [the evidence](../../specs/2026-12-23-leaner-codeneym.md).

The 13 skills that are ways of working always have the same parts: when to use it, preconditions, behaviour per track, procedure,
output, evidence and stop conditions, failure and recovery. The most important rules come first, because Claude Code
keeps only the first 5,000 tokens of a skill when it compacts a conversation.

A skill hands over by naming the next one. Claude can't start most of them, so it reads the file and follows it. Claude Code
fills in `${CLAUDE_PLUGIN_ROOT}` and similar names only in a skill that was started, not in a file that is read. So every skill
that names others carries a paragraph with the real values; `check:skills` looks for it. For the same reason `/loop` can't run
such a command: `autopilot` prints a line of text for it.

## Agents

An agent gets a fresh context and only the tools its role needs. Claude Code enforces that through the `tools` list.

| Agent | Tools | Most turns |
|---|---|---|
| reviewer, security auditor, plan critic | read | 30, 40, 15 |
| researcher | read, web, Context7 | 25 |
| browser-tester | read, Playwright without page code, uploads, stored logins and request details | 40 |
| verifier, interrogator | read, shell | 20, 30 |
| implementer | read, edit, shell | 60 |

The verifier runs on a small model (Haiku), all others on the session's model. No agent can start other agents, and none
can talk to you: they report back to the main conversation. That's why coordination stays there.

**Integrations.** `plugins/codeneym/integrations/<name>.md` describes one outside tool: the header holds its class, server
names, who uses it and the fallback; the text says when, when not, how, its limits and what to do when it fails. To add
one, add the file, its name in `scripts/lib/catalog.ts`, and its tools in the agents that need them, in both spellings
(`mcp__plugin_<plugin>_<server>__…` and `mcp__<server>__…`). The choice between them is in `orchestration/integrations.md`.

## Hooks

| Hook | Event | Writes |
|---|---|---|
| session-digest | SessionStart | the ledger; the session id in `.codeneym/run/`, if that folder exists |
| change-tracker | PostToolUse of the edit tools | the ledger |
| evidence-recorder | PostToolUse and PostToolUseFailure of Bash and PowerShell | the ledger |
| stop-gate | Stop | the ledger |
| outside-recorder | PostToolUse and PostToolUseFailure of Playwright's and Context7's tools | the ledger |
| bash-guard, write-guard, browser-guard | PreToolUse | nothing |

They are started as `node <file>` without a shell, never use the network, and end quietly on errors. The evidence hook is
the only one that shows something in the middle of work: the `ROUTE:` line that `cli capabilities` printed.

**The digest** is the only text codeneym adds to every session. Rules that must hold even when no skill is loaded are
there: asking before changing things outside the project or deleting what git has no copy of, running tests before
talking about them, and that Claude may suggest `orchestrate` once for a large request. Names from the repository are quoted, cleaned and shortened.

## Evidence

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

- **Generation.** Every edit inside the project raises a counter, except in files that `evidence.ignore` names. A check
  is recorded with the generation it ran at. A pass counts only for the current one.
- **State.** `evidence()` in `src/lib/ledger.ts` decides: `no-changes`, `unverified`, `failed`, `waived` or `verified`.
  A failure stays open until the same check passes. By default one passing check is enough; with
  `verify.required: "all"` each configured one is needed.
- **Shell edits.** After a shell command the ledger is marked. The next check, stop, session start, `status` or
  `ledger show` compares the hashes of changed files with the last look. If something differs, the generation goes up by one. Files
  that changed while only checks ran were written by those checks and become the new baseline.
- **Which commands count.** The classifier splits the line into commands. The exit code must belong to a known check, so
  a pipe, `||`, or `;` after it disqualifies the line. In `a && b` both count.
- **Waivers** are recorded by the CLI, need a reason and are shown to you once.

## Orchestration

One thin skill, `orchestrate`, decides how much coordination a request needs. The knowledge is in files it reads when a
step needs them; the rules that must not depend on judgement are in the CLI.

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
| what goes into a contract | valid contracts without gaps, known dependencies, no cycles |
| whether parallel work is worth it | a recorded throughput check, one worktree per writer, no overlapping files, at most 4 at once |
| what to do with files changed outside a task | that they are noticed, and decided before integration and VERIFIED |
| who reviews | VERIFIED only with evidence, and from level 3 with an independent review |
| how to recover | at most three attempts per task |

The CLI can only check what goes through it: an agent started without `task dispatch` isn't covered. What else depends on
Claude is listed in the
[user guide](USER_GUIDE.md#what-is-enforced-and-what-claude-is-only-told).

**The index** of playbooks, skills, agents and modules is built from their file headers each time `cli capabilities` runs,
so it can't differ from what is installed.

**A task contract** (`task-T1.md`) has a header with status, owner, dependencies, files the task may change, isolation,
permissions and actions that need approval, and sections for objective, background, acceptance criteria and
verification. **A result** (`task-T1-result.md`) has a claimed status, the files changed and evidence. A worker can claim
IMPLEMENTED_NOT_VERIFIED, BLOCKED or FAILED, never VERIFIED. Contracts are edited by hand until the dispatch, so
the graph is read from them; from then on the values in `run.json` count.

**Collecting** doesn't rely on the report. The dispatch stores a snapshot of the files, and the collect compares: the main
tree with that snapshot, a worktree with the commit it started from. Files outside the task block integration and
VERIFIED until `task scope` decides. An earlier attempt's result is moved aside at the dispatch.

**Integrating** copies a worktree task's own files, committed or not, and only where the main tree still has them as they
were when the worktree started. Otherwise nothing is written.

**Dispatch** checks and records under one lock, so two tasks started at the same moment see each other. Overlap is judged
carefully: a folder covers its contents, and when two patterns might meet, they overlap. Only candidates of the same
arena may share files.

**VERIFIED** needs a `verified` or `waived` ledger that isn't older than the dispatch, with a pass of every check that
the contract names and codeneym knows. From level 3 (at the dispatch or now) the latest review by someone other than the
task's owner must also be an approval, without a later objection of another kind. It's tied to the reviewed code by `git patch-id` of the
task's own files: a rebase keeps it, any change to those files ends it. If the main conversation changed the files after
collecting the result, it counts as an author and its approval doesn't count.

```mermaid
stateDiagram-v2
  [*] --> NOT_STARTED
  NOT_STARTED --> IN_PROGRESS: dispatch
  IN_PROGRESS --> IMPLEMENTED_NOT_VERIFIED: collect
  IN_PROGRESS --> FAILED
  IN_PROGRESS --> BLOCKED
  IMPLEMENTED_NOT_VERIFIED --> VERIFIED: evidence and review
  IMPLEMENTED_NOT_VERIFIED --> FAILED: a check fails
  VERIFIED --> FAILED: a check fails later
  FAILED --> IN_PROGRESS: dispatch again, up to 3 attempts
  BLOCKED --> IN_PROGRESS: dispatch again
```

Left out: dispatching an unconfirmed task again, and DEFERRED, which any task that isn't running or finished can become.
Deferring doesn't reset the attempts. The full table is `TRANSITIONS` in `src/lib/task.ts`.

**Autopilot** stores a contract with goal, check, paths, limits and permissions. The CLI validates it, refuses one that
allows pushing, and counts rounds and failures. It doesn't watch paths or permissions.

## Review

`review` lets the CLI write a package: commits, diff, and pointers to the criteria, with secrets removed. Without
`--head` the package includes uncommitted and new files. The reviewer gets that and the criteria, never the author's
explanation.

In the full track four lenses run side by side through a Claude Code workflow. A workflow can't choose a named agent, so
those four aren't limited to reading tools. For strict read-only review the lenses run one after another with the
restricted agents.

## The guard

`bash-rules.ts` splits a command line, follows `cd`, looks into nested shells up to three levels deep, and applies its
rules to each part. If the line can't be split, a few text patterns catch the worst cases. `write-rules.ts` looks at the
new content and the path. *Deny* beats *ask*, and there is no *allow*. Two rules ask git: whether there are uncommitted
changes, and whether git has a copy of what is about to be deleted.

## State and data

| What | Where | Written by | In git? |
|---|---|---|---|
| Session ledger: edits, checks, waivers, file hashes | plugin data folder, `sessions/<id>.json` | hooks, CLI | no; deleted after 30 days |
| Work items, contracts, results, journal, reviews | `.codeneym/run/<id>/` | CLI, Claude, workers | no, ignored |
| Team settings | `.codeneym/config.json` | you, or `setup` after your yes | yes |
| Your options | Claude Code's plugin settings | the `/plugin` dialog | no |
| Specs, plans, decision records (full track) | `docs/specs`, `docs/plans`, `docs/adr` | Claude, reviewed by you | yes |
| Debug log, if switched on | plugin data folder, `logs/` | hooks | no; 512 KB, one older copy |

Files are written to a temporary name and renamed, under a lock, because hooks run side by side. A lock older than 30
seconds is taken over. A ledger that can't be read is started again. A ledger keeps its last 200 records, a run its last
50 checkpoints and 100 verdicts. The schemas are in `plugins/codeneym/schemas/`.

## Contracts between parts

| From → to | Form |
|---|---|
| Claude Code → hook | JSON on stdin; JSON or nothing on stdout; exit code 0 |
| Claude Code → hook, your options | environment variables `CLAUDE_PLUGIN_OPTION_<NAME>`. The CLI doesn't get them; hooks leave the evidence level in the ledger for it |
| Skill → CLI | arguments in; text or `--json` out; [exit codes](USER_GUIDE.md#helper-cli) with a meaning |
| Skill → agent | a prompt that names files; a report that starts with a status or verdict line |
| Lead → worker | contract and result files |

## Budgets

| What | Limit | Now | Checked by |
|---|---|---|---|
| descriptions of the skills Claude can start | 500 characters together | 391 | `check:context` |
| session digest, longest case | 2,400 characters, about 600 tokens | 2,060 | `check:context` |
| capability index | about 2,000 tokens | 1,996 | `check:capabilities` |
| a skill's text | 5,000 tokens | – | `check:skills` |
| an agent's text | 1,200 tokens | – | `check:agents` |
| a playbook, a module | 1,600 and 2,000 tokens | – | `check:playbooks` |
| one bundle | 150 KB; the CLI 180 KB | CLI: 173 KB | `build` |
| one hook | 150 ms at the 95th percentile on Windows | 44 to 104 ms | measured for each release |

The capability index is nearly used up: something new needs something else to go.

## When something is missing

| Missing | Then |
|---|---|
| Node, or hooks switched off by you or an administrator | skills still work; evidence is called "self-reported"; tasks can't become VERIFIED |
| a git repository | no work items, review packages or runs; shell edits aren't noticed |
| the Workflow tool | lenses run one after another |
| an agent | the main conversation does the step and labels it "not independent" |
| `gh` | reviews use the local branch; you get a link for opening the pull request |
| Context7 | official pages, then the installed package, labelled |
| Playwright | the project's browser tests; otherwise UI checks are listed as not checked |

## Decisions

The reasons in full, with alternatives, are in
[the decision log up to Stage 3.1](../../archive/architecture/TECHNICAL_DECISIONS.md). **New decisions go here.**

| Decision | Why |
|---|---|
| Two plugins | safety checks are useful without the way of working, and the other way round |
| Skills as commands, no `commands/` folder | one mechanism; Claude Code offers every skill as a command |
| Hooks may ask or deny, never allow | a plugin must not widen permissions |
| Hooks fail open | a broken hook must not stop your work; the guard can be set to block instead |
| A project may only make settings stricter | repository content isn't trusted |
| `advise` by default | blocking is for teams that choose it |
| One coordinator with files, not many coordinator skills | the skill list is limited, and similar skills compete |
| Coordination stays in the main conversation | plugin agents can't start agents or ask you |
| Rules that matter are in the CLI | reminders in text were skipped in live runs |
| Bundles are committed and readable | an installation builds nothing, and anyone can check them |
| No MCP server of its own, no telemetry, no runtime dependencies | nothing codeneym does locally needs them; servers the user has are used, with a fallback |

Decided in Stage 4 (2026-12-22):

| ID | Decision | Why |
|---|---|---|
| S4-1 | paths are compared by their real location | valid worktrees were refused and edits missed through symlinks and short names |
| S4-2 | a copied git index keeps the original's time | review diffs could miss an edit on Linux and macOS |
| S4-3 | the guard looks into `bash -c`, `cmd /c`, `powershell -Command` and `eval`, and follows `cd` | easy ways around rules it promises |
| S4-4 | standard-track work is reviewed before the final reply; sensitive changes start at the standard track | held-out runs skipped both |
| S4-5 | tests of the eval tooling run on Node 24 only | test output and SQLite differ between Node versions; the tooling isn't shipped |
| S4-6 | releases are archives made from a commit with `git archive` | reproducible without a build tool |

Decided after Stage 4 (2026-12-23; [design](../../specs/2026-12-23-orchestration-enforcement.md)):

| ID | Decision | Why |
|---|---|---|
| OE-1 | the CLI compares files itself instead of trusting a worker's report | unreported edits, and results of earlier attempts, passed as finished work |
| OE-2 | from level 3 only a review counts, by someone who isn't the author under any name | other spellings, other kinds of verdict and a lower level went around it |
| OE-3 | `verdict check` needs a review of the whole change | one task's approval let the rest through |
| OE-4 | contracts with gaps, and plans that can't be read, are refused | dependencies were lost silently, and workers had to guess |
| OE-5 | `task integrate` copies files; no merge, no patches | workers may not commit, so merging their branches brought nothing; patches as text can damage files |
| OE-6 | the CLI bundle may be 180 KB, hooks stay at 150 KB | the CLI is started by skills, not at every tool call |

Integrations (2026-12-23; [design](../../specs/2026-12-23-integrations.md)):

| ID | Decision | Why |
|---|---|---|
| IN-1 | Context7 and Playwright are used if the user has them; a registry file per integration | mandatory servers would bring network access and downloads to everyone |
| IN-2 | one browser agent, no new skills | journeys, sizes and accessibility need the same tools and rights; the skill list is full |
| IN-3 | browser steps are recorded, but never make code "verified" | Playwright counts an error page as opened; only a test can be run again by anyone |
| IN-4 | the agent gets the server's tools minus a list, not a list of allowed ones | the list of agents, with their tools, is part of every session; two spellings of twenty tools would cost hundreds of tokens each time |
| IN-5 | the guard asks before a page outside this computer; only the user can name exceptions | Playwright's own origin lists aren't a security boundary |
| IN-6 | the index shows an agent's rights instead of its tools | shorter and clearer; it stays within 2,000 tokens |
| IN-7 | a hook tells the user about planted text | Claude never followed it in live runs, but often didn't mention it, and a line in the digest didn't change that |

Leaner (2026-12-23; [evidence and steps](../../specs/2026-12-23-leaner-codeneym.md)):

| ID | Decision | Why |
|---|---|---|
| LC-1 | only `debug` and `audit` start by themselves | `debug` has a measured effect; `audit` guards subjects where a mistake is expensive. The others showed none and cost 30% to 56% more |
| LC-2 | the digest no longer explains routing and tracks; it lets Claude suggest `orchestrate` in one line | the user decides when the process is worth it |
| LC-3 | the switch stays, although it misses its cost target: 27% above plain Claude instead of 15% | the same results as before for 13% less; plain Claude failed 3 of the 20 scenarios |
| LC-4 | the eight agents and the principles stay ([the trim](../../specs/2026-12-23-trim.md) was put aside) | merging agents would save about 1% and could weaken the security review; principles cost nothing until they are read |

## History

Research, designs and reports of the earlier stages are kept in [the archive](../../archive/README.md). Where they differ
from this document, this document is right. Names such as `HOOKS_AUTOMATION_AND_MCP_DESIGN §4.3` in code comments refer to
them.
