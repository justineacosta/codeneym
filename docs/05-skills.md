# Skills

A skill is `plugins/codeneym/skills/<name>/SKILL.md`. You start one with `/codeneym:<name>`. Only `debug` and `audit` can
also be started by Claude on its own. When a workflow needs another skill, Claude reads the file and follows it.

```mermaid
%%{init: {"theme":"base","themeVariables":{"darkMode":true,"background":"#121314","primaryColor":"#202122","mainBkg":"#202122","primaryTextColor":"#cccccc","textColor":"#cccccc","primaryBorderColor":"#1f6a8f","nodeBorder":"#1f6a8f","lineColor":"#1f6a8f","clusterBkg":"#121314","clusterBorder":"#333333","titleColor":"#cccccc","edgeLabelBackground":"#121314"}}}%%
flowchart LR
  orient --> define --> research --> plan --> build
  build <--> tf["test-first"]
  build --> verify --> review --> respond --> document --> release
  debug --> verify
  audit --> review
```

## Index

| Skill | Group | Starts itself | One line |
|---|---|---|---|
| [orient](#orient) | understand | no | find where a change belongs and how to check it |
| [define](#define) | shape | no | acceptance criteria before code |
| [research](#research) | understand | no | sourced answers to outside questions |
| [plan](#plan) | shape | no | small verifiable tasks |
| [build](#build) | make | no | small verified slices |
| [test-first](#test-first) | make | no | failing test, then code |
| [debug](#debug) | make | **yes** | root cause before fix |
| [verify](#verify) | prove | no | evidence for every claim |
| [review](#review) | check | no | independent review |
| [audit](#audit) | check | **yes** | threat-model security review |
| [respond](#respond) | check | no | handle review comments |
| [interrogate](#interrogate) | verify | no | break it by running code |
| [document](#document) | finish | no | docs and decision records |
| [release](#release) | finish | no | PR, merge, keep or tag |
| [orchestrate](#orchestrate) | coordinate | no | multi-step work |
| [autopilot](#autopilot) | coordinate | no | bounded unattended run |
| [arena](#arena) | coordinate | no | competing attempts |
| [pickup](#pickup) | coordinate | no | resume or pause |
| [status](#status) | operate | no | where the work stands |
| [doctor](#doctor) | operate | no | diagnose the installation |
| [setup](#setup) | operate | no | team configuration |
| [help](#help) | operate | no | reference card |

## Understand and shape

### orient
- **Arguments:** `[task or area]`
- **Does:** read-only survey: entry points, tests, conventions, real verification commands, risks; proposes a track.
- **Output:** a note of at most 25 lines ending in `TRACK:` and the next skill. Full track saves it to `.codeneym/run/<id>/orientation.md`.

### define
- **Arguments:** `[what to define] [--track=full]`
- **Does:** restates the goal, asks at most 3 questions with recommended defaults, writes observable acceptance criteria and non-goals.
- **Full track:** spec file, `plan-critic` review, then ends the turn and waits for a clear yes.

### research
- **Arguments:** `[question] [versions/platforms]`
- **Does:** pins the installed version, checks local sources, delegates reading to `researcher`, labels each claim verified, inferred or unknown.
- **Rule:** no repository code, secrets or internal names in queries.

### plan
- **Arguments:** `[spec path or feature] [--track=full]`
- **Does:** surveys the code, records `DECISION:` lines with at least two options, defines interfaces, writes tasks with files, steps, `Verify:` and `Done when:`.
- **Format:** `### Task 1: <title>` headings, which `cli brief` and `task import` read.

## Make

### build
- **Arguments:** `[request or plan path] [--task <n>] [--delegate]`
- **Does:** baseline check, then per slice: test first if behavior changes, smallest change, focused test, status line.
- **Delegated mode** (full track): `cli brief` → `implementer` → read report and ledger → per-task review → fix loop of at most 3 rounds.
- **Rules:** no commits unless asked; unrelated problems listed under `NOTICED, NOT TOUCHING:`.

### test-first
- **Arguments:** `[behaviour to change]`
- **Does:** smallest test → watch it fail for the right reason → minimum code → green → surrounding suite → refactor.
- **Never:** weaken, skip or delete a test to get green.

### debug
- **Arguments:** `[symptom, error or failing test]`
- **Does:** reproduce → localize → `HYPOTHESIS:` with confidence → test it → fix once at the root → regression test → verify.
- **Stops:** after 3 failed fixes, to rethink with you. Flaky tests are run 10–20 times before and after.

## Check and prove

### verify
- **Arguments:** `[what to verify]`
- **Does:** reads the ledger, lists claims, picks a check per claim, runs them directly, writes an evidence table and `NOT CHECKED:` lines.
- **Waiver:** only when checking is impossible, with a reason of 15+ characters.

### review
- **Arguments:** `[diff | branch <name> | pr <n> | <path>] [--base <ref>]`
- **Does:** builds a review package, sends it to `reviewer` without the author's reasoning, judges each finding as real, false positive or intended, fixes and re-reviews.
- **Full track:** four lenses through the `review-lenses` workflow, run as agents that can only read.
- **Limits:** 3 fix rounds; accepting an open Blocker or Major needs your yes.

### audit
- **Arguments:** `[scope: diff | path | area]`
- **Triggers:** auth, payments, personal data, crypto, trust boundaries, dependencies, secrets.
- **Does:** threat model → `security-auditor` → validates each finding → fixes with tests → re-audit.

### respond
- **Arguments:** `[comments, file, or pr <n>]`
- **Does:** checks every comment against the code, then accept, decline with a counter-case, or ask. Drafts replies and posts them only if asked.

### interrogate
- **Arguments:** `[base ref or scope] [--n 2|3]`
- **Does:** 2–3 `interrogator` agents with different angles; the lead reruns each finding and keeps only reproduced ones. Fixes nothing.

## Finish

### document
- **Arguments:** `[what changed or decision]`
- **Does:** finds doc drift, updates related passages, writes ADRs for consequential decisions, adds changelog entries where one is kept.

### release
- **Arguments:** `[pr | merge | keep | tag <version>]`
- **Does:** checks evidence and verdict, shows the state, offers options, waits for an explicit choice, does only that.
- **Never:** force-push, delete uncommitted work, or publish packages unasked.

## Coordinate

### orchestrate
- **Arguments:** `[request | continue]`. See [04 Orchestration](04-orchestration.md).

### autopilot
- **Arguments:** `<goal>`
- **Does:** needs a checkable completion condition; writes the autonomy contract; arms after one clear yes; prints a `/loop` line for unattended pacing.

### arena
- **Arguments:** `<problem> [--n 2|3]`
- **Cost:** about 3–4× one attempt; needs your yes. A project can switch it off.
- **Does:** rubric and held-back checks first, candidates in separate worktrees, anonymous judging, pick a base and graft ideas.

### pickup
- **Arguments:** `[pause] [--work <id>]`
- **Resume:** reads run, journal and git state; re-runs checks on inherited "done" claims; names the resume point.
- **Pause:** finishes the current step, disarms autonomy, records a checkpoint, offers a `wip:` commit.

## Operate

### status
Runs `cli status` (and `run show` when a run exists): enforcement, evidence, minimum tracks, active work. Changes nothing.

### doctor
Runs `cli doctor` and explains each `WARN` or `FAIL`. Applies no fix without a yes.

### setup
Discovers verify commands, asks about the enforcement floor, minimum tracks and protected branches, shows the proposed
`.codeneym/config.json`, and writes it only after a clear yes. Never edits Claude Code settings.

### help
Prints a reference card, or summarizes the skill you name.

## Anatomy of a skill file

```yaml
---
name: verify
description: Use before saying work is done, fixed or passing; ...
when_to_use: Also for "does it work?". ...
disable-model-invocation: true
argument-hint: "[what to verify]"
license: MIT
metadata: { category: prove, phase: verify, since: 0.1.0 }
---
```

Working skills have these sections: When to use, Inputs and preconditions, Track behaviour, Procedure, Output contract,
Evidence and stop conditions, Failure and recovery. Command skills need only Procedure and Output contract. Discipline
skills (`build`, `test-first`, `debug`, `verify`, `review`) also carry a "Rationalisations and reality" table.

## Command reference

Generated from skill and agent frontmatter with `pnpm gen:commands`.

<!-- generated:commands -->
<!-- From skill and agent frontmatter: change it there, then run pnpm gen:commands. -->

### Skills Claude starts by itself

You can also type them.

| Skill | Phase | When it's used |
|---|---|---|
| `/codeneym:audit` `[scope: diff \| path \| area]` | audit | Use when a change touches auth, payments, personal data, crypto, trust boundaries, dependencies or secrets, or an audit is asked for. |
| `/codeneym:debug` `[symptom, error or failing test]` | debug | Use when a bug or wrong result is reported (even if the cause looks obvious), a test fails unexpectedly or is flaky; reproduce it and find the root cause before changing code. |

### Ways of working: when you type them

| Command | Phase | When to use it |
|---|---|---|
| `/codeneym:orient` `[task or area]` | orient | Use when starting work in an unfamiliar part of a codebase or when a request doesn't say where the change belongs. |
| `/codeneym:define` `[what to define] [--track=full]` | define | Use when a request adds or changes behaviour and the expected result, scope or acceptance criteria aren't yet clear or agreed. |
| `/codeneym:research` `[question] [versions/platforms]` | research | Use when a decision depends on facts outside the repo, library choice, API behaviour, versions, migrations. |
| `/codeneym:plan` `[spec path or feature] [--track=full]` | plan | Use when a change needs more than one step; to choose an approach and break agreed requirements into small, verifiable tasks before coding. |
| `/codeneym:build` `[request or plan path] [--task <n>] [--delegate]` | build | Use before writing code for a feature, fix or planned task, also in a new or empty project; small verified slices, scope under control. |
| `/codeneym:test-first` `[behaviour to change]` | build | Use when changing behaviour or fixing a bug where tests exist or are cheap to add; prove the change with a test that fails first, then passes. |
| `/codeneym:verify` `[what to verify: blank for the current change]` | verify | Use before saying work is done, fixed or passing; before commits, PRs or releases; and when codeneym reports unverified changes. |
| `/codeneym:review` `[diff \| branch <name> \| pr <n> \| <path>] [--base <ref>]` | review | Use for an independent, evidence-based review of a change, branch, pull request or path, and after verify in the standard and full tracks. |
| `/codeneym:respond` `[comments, file, or pr <n>]` | review | Use when acting on review feedback from people, bots or the review skill; verify each comment against the code before accepting or declining it. |
| `/codeneym:document` `[what changed or decision]` | document | Use when behaviour, configuration or a public interface changed, or a consequential decision was made; update docs and record decisions as ADRs. |
| `/codeneym:orchestrate` `[request \| continue]` | any | Use when a request needs several coordinated steps or agents (multi-part features, plans with independent tasks, phased work) or continues an active codeneym run. |

### Other commands

| Command | Phase | What it does |
|---|---|---|
| `/codeneym:release` `[pr \| merge \| keep \| tag <version>]` | release | Bring finished work to an integration point safely (pull request, local merge, keep the branch, or tag a release), after checking evidence and the review verdict. |
| `/codeneym:status` | any | Show codeneym's current work state for this project; active work items, phase, task progress, evidence (verified or not), waivers and the enforcement level. |
| `/codeneym:doctor` | any | Diagnose codeneym installation and policy problems (Node, plugin data folder, hook activity, project config, optional GitHub CLI) and explain fixes. |
| `/codeneym:help` | any | Quick reference card for codeneym; tracks, commands, evidence gate levels, where files go, and how to configure or turn things off. |
| `/codeneym:setup` `[--enforcement off\|advise\|enforce]` | any | Create or update this project's codeneym configuration (.codeneym/config.json and .codeneym/.gitignore) for the team, after showing the proposal and getting approval. |
| `/codeneym:arena` `<problem> [--n 2\|3]` | build | Compare 2–3 independent attempts at one well-framed problem against a rubric the candidates never see, pick a base and graft improvements. Opt-in; costs about 3–4×. |
| `/codeneym:interrogate` `[base ref or scope] [--n 2\|3]` | review | Adversarial review where only run-proven findings survive - 2–3 interrogators try to break a change by running code; the lead reruns each finding. |
| `/codeneym:autopilot` `<goal>` | any | Arm a controlled autonomous run - a goal with a checkable completion predicate, a path scope, iteration limits and a permission ceiling - after one clear yes. |
| `/codeneym:pickup` `[pause] [--work <id>]` | any | Resume earlier codeneym work in a new session (re-verifying inherited claims and naming the resume point), or pause an active run safely with "pause". |

### Agents

| Agent | Tools it may use | Model | Role |
|---|---|---|---|
| `codeneym:implementer` | Read, Grep, Glob, Edit, Write, NotebookEdit, Bash, PowerShell | inherit | Executes exactly one planned task from a codeneym task brief in a fresh context, test-first, and writes a task report with red/green evidence. Used by the build skill in delegated mode. |
| `codeneym:reviewer` | Read, Grep, Glob | inherit | Independent read-only code reviewer. Reviews a codeneym review package against its contract and reports findings with concrete cases and a verdict. |
| `codeneym:security-auditor` | Read, Grep, Glob | inherit | Read-only, threat-model-first security reviewer. Finds exploitable weaknesses at trust boundaries and reports them with exploit paths. Used by audit and the security review lens. |
| `codeneym:plan-critic` | Read, Grep, Glob | inherit | Read-only critic for specs and plans. Asks whether a capable engineer could build from the document without asking questions, and lists ranked gaps tied to lines. |
| `codeneym:verifier` | Bash, PowerShell, Read, Grep, Glob | haiku | Runs given verification commands and reports exit codes, durations and failing tests precisely, without changing anything. Keeps long test output out of the main context. |
| `codeneym:researcher` | Read, Grep, Glob, WebFetch, WebSearch, ToolSearch, Context7 | inherit | Answers external technical questions (library behaviour, API changes, versions) from official sources, citing each claim with its URL and access date. |
| `codeneym:interrogator` | Read, Grep, Glob, Bash, PowerShell | inherit | Adversarial tester. Tries to break a change by running code and reports only failures it proved with a command and its output. Cannot edit files. |
| `codeneym:browser-tester` | Read, Grep, Glob, ToolSearch, Playwright (without some tools) | inherit | Uses a running web application in a real browser and reports, step by step, what was opened, done and checked. Needs Playwright; can't edit files or run commands. |

### Claude Code workflow

- `/codeneym:review-lenses`: four review lenses side by side, started by `/codeneym:review` in the full track.

<!-- /generated:commands -->
