# User guide

> **Archived record, kept as written** (0.4.0-rc.3; only link targets were adjusted). Current: [documentation](../../README.md).

Everything codeneym does and how to steer it. New here? Start with [Getting started](GETTING_STARTED.md).

- [How it works](#how-it-works)
- [Tracks: how much process a change gets](#tracks-how-much-process-a-change-gets)
- [Skills, commands and agents](#skills-commands-and-agents)
- [Workflows](#workflows)
- [Orchestration](#orchestration)
- [Hooks and the evidence gate](#hooks-and-the-evidence-gate)
- [What is enforced, and what Claude is only told](#what-is-enforced-and-what-claude-is-only-told)
- [The guard plugin](#the-guard-plugin)
- [Configuration](#configuration)
- [Helper CLI](#helper-cli)
- [Integrations and MCP](#integrations-and-mcp)
- [Examples](#examples)

## How it works

codeneym adds four things to Claude Code:

| Part | Job |
|---|---|
| **Skills** | tell Claude how to define, plan, build, test, debug, check and review work, and how much of that a change needs |
| **Agents** | do one job with a fresh context and few tools, for example a review by someone who didn't write the code |
| **Hooks** | record which files changed and which checks really ran, and speak up when Claude stops with unchecked code |
| **Helper CLI** | keeps work items and task files, builds review packages, and refuses steps that break the rules |

A typical request goes like this:

1. A new session starts. A hook gives Claude a few facts: the evidence level, your check commands, open work.
2. You ask for something, and Claude does it. Two skills start by themselves: `debug` for bugs, `audit` for risky subjects. For
   more process you type a command, which picks a [track](#tracks-how-much-process-a-change-gets) and, with
   `/codeneym:orchestrate`, a [route](#how-it-decides-levels). For a large request Claude may suggest that once.
3. Hooks count every edit and note the result of every check.
4. Claude stops. If no check has passed since the last edit, you see a note, or Claude is sent back to run the checks.

## Tracks: how much process a change gets

A track says how much care a change needs. It applies once one of codeneym's skills runs. Claude picks one at the start and says so, for example
`TRACK: quick (one file, clear fix)`. You can change it at any time: "do this quickly", "treat this as full".

| Track | For | What happens | Files in your repository |
|---|---|---|---|
| **quick** | up to about 2 files and 50 lines, clear result, no risk | build (test first if behaviour changes) → verify | none |
| **standard** | several files, new behaviour, unclear requirements | define and plan in the chat → build → verify → review by a separate agent | none, unless you ask |
| **full** | risky and large, more than about 5 files, across modules or sessions | spec (your approval) → plan (your approval) → build and review per task → verify → review from four angles → docs → release | spec, plan, decision records; work files in `.codeneym/run/`, which git ignores |

**Some subjects need at least the standard track and a security audit:** sign-in and permissions, payments, personal
data, deleting or migrating data, cryptography, public APIs and schemas, concurrency, major dependency upgrades, CI and
deployment, security tooling. If one of these is also large, it's full.

A team can name a minimum track for paths in `.codeneym/config.json`:

```json
{ "version": 1, "tracks": { "minimum": [{ "paths": ["src/billing/**"], "track": "full" }] } }
```

Claude is told about it at the start of each session, and `/codeneym:status` lists it. No hook enforces it.

The full track asks for your approval of the spec and of the plan. `/codeneym:release` asks before it does anything.
A hesitant answer ("looks fine I guess") doesn't count as approval.

## Skills, commands and agents

Every skill is also a command named `/codeneym:<name>`.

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

## Workflows

How the parts combine once a workflow has started. **Debug** and **Audit** start by themselves. The others start when you type
a command: `/codeneym:orchestrate` for a whole workflow, or a single skill such as `/codeneym:review`. The names below are skills;
inside a workflow Claude goes from one to the next.

| Workflow | Starts when | Steps | You decide | Done when |
|---|---|---|---|---|
| **Quick change** | small, clear request | `build` (with `test-first` if behaviour changes) → `verify` | – | a check passed after the last edit, or a waiver was shown |
| **Standard feature** | several files, new behaviour | `define` → `plan` → `build` → `verify` → `review` → fixes, at most 3 rounds → `document` if the docs no longer fit | one question, if an assumption matters a lot | every criterion has evidence, no serious finding is open |
| **Full change** | risk, size, or you ask | `orient` → `define` (spec, checked by the plan critic) → `research` if needed → `plan` (checked by the plan critic) → `build` per task, by agents with `--delegate` → `verify` → `review` → `audit` if risky → `document` → `/codeneym:release` | the spec, the plan, how to release | everything above, and you have accepted what wasn't checked |
| **Debug** | a failure or bug report | reproduce → narrow down → `HYPOTHESIS:` → test it → fix the cause → regression test → `verify` | how to go on after 3 failed fixes | the reproduction passes and a regression test exists |
| **Review** | `/codeneym:review`, or after `verify` | the CLI writes a review package → reviewer → each finding is judged → fixes → only the fixes are reviewed again | accepting an open Blocker or Major | the verdict is APPROVE, or you accepted the findings |
| **Respond** | you share review comments | check each claim against the code → accept, or decline with a counter-example → fix → `verify` → draft replies | whether replies are posted | every comment has an answer |
| **Audit** | risky subjects, `/codeneym:audit` | threat model → security auditor → check the findings → fix → audit the fixes | accepting a Major | no Blocker is open |
| **Release** | only `/codeneym:release` | check evidence and review → show the options → do the one you chose | pull request, merge, keep or tag | the action is done, with its link, commit or tag |
| **Research** | a decision needs outside facts | researcher agent → answer with sources | – | answered with sources, or marked as unresolved |

Findings are graded **Blocker**, **Major**, **Minor** or **Nit**. Every one except a Nit needs a concrete case: an
input, the place in the code and the wrong result.

### Verification states

| Word | Means |
|---|---|
| proposed | planned, not written |
| implemented | written, not checked |
| tested | a check ran |
| **verified** | a check passed after the last edit, and none is failing |
| failed | a check failed and hasn't passed since |
| waived | checking wasn't possible; the reason is recorded and shown to you |
| not checked | nothing ran for this claim |

Summaries end with an `EVIDENCE:` table and `NOT CHECKED:` lines.

### Work items

Standard and full work can have a work item in `.codeneym/run/<id>/`: its state, task briefs, review packages and
decisions on findings. Specs and plans of the full track go to `docs/specs` and `docs/plans`. Quick work leaves nothing.

### Review lenses workflow

In the full track, `review` can run `/codeneym:review-lenses`, a Claude Code workflow. Four agents look at the change
side by side: correctness, security, tests, maintainability. They are told to read only, but unlike
`codeneym:reviewer` nothing stops them from using other tools, because a workflow can't choose a named agent. For a
strictly read-only review, ask for the lenses one after another.

Workflows can be switched off in Claude Code and are off by default on some plans; `/config` has the switch. Then
`review` runs the lenses one after another by itself.

## Orchestration

For work that needs several skills or several agents: features with parts, plans with independent tasks, work over
several sessions, adversarial review, autonomous runs. It starts when you type `/codeneym:orchestrate`; Claude may suggest it once
for a large request.

### How it decides: levels

The `orchestrate` skill chooses a route and says so:

```text
ROUTE: L2 · playbook feature · track standard (3 files, new behaviour, no risk escalators)
```

| Level | Name | For | What happens |
|---|---|---|---|
| L0 | Direct | questions, tiny edits, one small function with its test | just done |
| L1 | Single specialist | one skill or agent fits: debug, review, research | that skill runs; no run files |
| L2 | Coordinated workflow | several skills in a row, in one session | the steps of a playbook become the to-do list |
| L3 | Multi-agent | 3 or more independent tasks that are each worth an agent, or you asked for agents | task contracts, dependencies, agents, independent review |
| L4 | Extended | several phases, pull requests or sessions, or an armed autopilot run | phases, checkpoints, a journal, pause and resume |

The [track](#tracks-how-much-process-a-change-gets) says how much care a change needs, the level how much coordination.
Claude takes the lowest level that does the job, and says why when it changes: `ROUTE: L2 → L3 (plan has 5 independent
tasks)`.

**When you see the route.** From level 2, Claude looks up the playbook with the CLI, and a hook shows you the line at
that moment. In its own words Claude sometimes repeats it only at the end. For levels 0 and 1 nothing is looked up, so
there only Claude's text names it.

### Playbooks

A playbook is an order of skills and agents for one kind of work. The CLI builds the list from the plugin's own files,
so Claude doesn't choose from memory.

| Playbook | From level | For |
|---|---|---|
| investigate | L1 | questions about the code, answered with evidence and without changes |
| bug-fix | L1 | defects: reproduce, find the cause, regression test, fix |
| ship | L1 | bringing checked work to a pull request, merge or tag |
| pickup | L1 | resuming or pausing a run |
| feature | L2 | new or changed behaviour |
| refactor | L2 | changing structure without changing behaviour |
| performance | L2 | something measurably slow, with numbers before and after |
| prototype | L2 | settling a design question with throwaway variants |
| harden | L2 | independent confidence in a change before it's merged |
| decision | L2 | a choice of architecture or technology, ending in a decision record |
| skill-dev | L2 | creating or changing skills, agents and playbooks |
| multi-phase | L4 | work over several phases, pull requests or sessions |
| autonomous-run | L4 | an armed autopilot run |

### From request to result

At level 3 and up:

1. **Break down.** The plan becomes task contracts: goal, background, files the task may change, dependencies,
   acceptance criteria, how to verify, and what needs your approval. The CLI refuses unknown dependencies and cycles.
2. **Hand out.** `task dispatch` marks a task as started, if its dependencies are done and nothing else touches its
   files. An agent with a fresh context gets the contract, not the conversation.
3. **Take back.** The worker writes a result file with a claimed status, the files it changed and its evidence.
   `task collect` compares the files that really changed with those the task may change. For any others Claude has to decide
   with `task scope`: accept them, or have them undone.
4. **Integrate and verify.** `task integrate` copies the files of a worker with its own worktree into your working tree. Claude
   runs the checks and gets a review from someone other than the author.
5. **Report.** Every task ends with an exact status, never "mostly done":

| Status | Means |
|---|---|
| NOT_STARTED, IN_PROGRESS | not begun; handed to a worker |
| IMPLEMENTED_NOT_VERIFIED | the worker says it's done; nobody has confirmed it |
| VERIFIED | confirmed by the evidence, and from level 3 by an independent review |
| FAILED, BLOCKED, DEFERRED | with a reason |

### What stays under your control

- **Evidence decides "verified".** The CLI sets VERIFIED only when the session's record shows a passing check for the
  current code, including the checks the task's contract names, or a waiver that you get to see. From level 3 it also
  needs a review by someone other than the author, of the task's files as they are now. If Claude changed a worker's
  files afterwards, Claude counts as an author. Lowering the level later doesn't take the review away.
- **One writer at a time, unless it's proven safe.** Tasks run side by side only if they are independent, their file
  lists don't overlap, each has its own git worktree, and no more than four are running. Claude Code creates worktrees
  from your default branch. Set `worktree.baseRef` to `"head"` in your Claude Code settings if tasks should see your
  latest commits; otherwise such work stays serial. Finished files are copied into your working tree without a
  commit; if you changed one of them meanwhile, nothing is copied and Claude has to resolve it. Agents that can't edit
  may run beside any task.
- **You are asked** before pushing, forcing, publishing, deploying, deleting outside the task or what git has no copy
  of, changing shared databases, settings or credentials, and spending money. Workers can't ask you; they stop and
  report.
- **A no stays a no.** What you decline is recorded and copied into every later contract of that run.
- **Autopilot needs your yes** and stops at its limits. See [below](#autopilot).

### When something fails

- A failed task goes to a fresh agent with a short summary of the failure, at most three attempts. Then you're asked.
- If an agent isn't available, Claude does the step itself and marks it "not independent".
- If a VERIFIED task fails later, it goes back to FAILED, and tasks that build on it wait.
- In a new session, `/codeneym:pickup` reads the run, runs the checks of finished tasks again and names the next step.
- To stop, use `/codeneym:pickup pause`.

### Autopilot

`/codeneym:autopilot <goal>` lets Claude work on without asking after each step. It needs a goal that a command can
check, such as `pnpm test`. Claude writes down goal, check, paths, limits and what it may never do, shows you that, and
starts after one clear yes. "Just do it" doesn't start it.

It stops when the check passes, after the agreed number of rounds (at most 100), after repeated failures (at most 5 in a
row), at a deadline, or when something needs your yes. The CLI counts rounds and failures. The paths and permissions in
the contract are rules for Claude, not a lock. To let it run without you, start the `/loop` line that `/codeneym:autopilot`
prints. `/loop /codeneym:orchestrate continue` doesn't work, because `/loop` can't start skills that wait for your command.

### Arena and interrogate

- `/codeneym:arena <problem>`: two or three agents solve the same problem apart from each other. A reviewer compares
  them by criteria the agents never see. Costs three to four times as much, so you're asked first.
- `/codeneym:interrogate [base]`: two or three agents try to break a change by running it. Only failures that Claude can
  reproduce count. Nothing is fixed.

### Files

Runs keep their files next to the work item, in `.codeneym/run/<work-id>/`:

| File | Content |
|---|---|
| `state.json` | the work item: title, track, phase, status |
| `run.json` | level, playbooks, tasks and statuses, checkpoints, verdicts, autopilot |
| `task-T<n>.md`, `task-T<n>-result.md` | contract and result of a task |
| `journal.md` | every hand-out, result, status change, approval and checkpoint, with secrets removed |
| `review-<n>.md`, `decisions.md` | review packages, and what was decided about findings |

### Limits

- Choosing the route is Claude's judgement. It's measured by evals, not guaranteed.
- The arena's judge is the same kind of model as the candidates.
- Arena, interrogate and autopilot have been tested far less than the rest, and five playbooks not at all in live
  sessions: `multi-phase`, `performance`, `prototype`, `ship`, `skill-dev`. See the
  [Stage 4 report](../../../reports/STAGE_4_REPORT.md#7-orchestration-system-validation).
- Agents cost more. In tests, a feature with three parts cost about $0.70, three modules built by agents about $2.80.

## Hooks and the evidence gate

The hooks are small Node scripts in `plugins/*/dist/`, started directly and without a shell. They never use the network
and never edit your files. If one fails or Node is missing, Claude Code simply goes on.

### Core plugin hooks

| Hook | Runs | What it does | What you see |
|---|---|---|---|
| session-digest | when a session starts, resumes, or is cleared or compacted | gives Claude a short list of facts and rules (at most 2,400 characters), opens the session record, deletes old ones | nothing |
| change-tracker | after Claude's edit tools | counts edits inside the project, except in `evidence.ignore` | nothing |
| evidence-recorder | after shell commands | records whether a check passed; notes that files may have changed | the `ROUTE:` line, when Claude looks one up |
| outside-recorder | after Playwright's and Context7's tools | records what was opened, done and checked in a page, never what was typed; looks for text aimed at AI agents | a message if a page or documentation contains such text, once per text |
| stop-gate | when Claude stops | compares the last edit with the last passing check | a note, or Claude goes back to work |

### Evidence gate levels

Set it as an [option](#your-options-per-user); a project can raise it.

- **off**: nothing happens at a stop. Edits and checks are still recorded.
- **advise** (default): you see one note per change, such as
  `codeneym: 2 code edits since the last passing check. Not verified: run pnpm test, or ask Claude to verify`.
- **enforce**: Claude is told to run the checks or record a waiver before it finishes, at most twice per change. After
  that you get the note. It doesn't interrupt while a shell command runs in the background.

A failed check stays open until **that same check** passes. Another one passing doesn't hide it.

**Waivers.** If checking isn't possible, Claude can record a reason of at least 15 characters. You see it at the next
stop.

### What counts as a verification command

Without settings, well-known test, lint and type-check commands count:

| Kind | Commands |
|---|---|
| Package scripts, with npm, pnpm, yarn or bun | `test`, `check`, `lint` (also with a suffix, such as `test:unit`), `typecheck`, `type-check`, `verify`, `ci` |
| JavaScript | `vitest`, `jest`, `mocha`, `ava`, `playwright test`, `node --test`, `eslint`, `biome check`, `biome lint`, `biome ci`, `tsc --noEmit`, `tsc --build`, `deno test`, `deno check`, `deno lint`; also through `npx` |
| Python | `pytest`, `python -m pytest`, `python -m unittest`, `tox`, `nox`, `ruff check`, `mypy`, `pyright` |
| Others | `go test`, `go vet`, `cargo test`, `cargo clippy`, `cargo nextest`, `dotnet test`, `mvn test`, `mvn verify`, `gradle test`, `gradle check`, `make test`, `make check`, `just test`, `just check`, `phpunit`, `rspec`, `mix test`, `Invoke-Pester` |

If you list your own in `verify.commands`, **only those** count, with or without extra arguments.

> **One passing check is enough by default.** If Claude runs only the linter after an edit, the change counts as
> verified. To require more, list your commands and set `verify.required` to `"all"`.

The exit code has to belong to the check:

| Counts | Doesn't count |
|---|---|
| `pnpm test` | `pnpm test \| tail -20` |
| `cd api && pnpm test` | `pnpm test; echo done` |
| `pnpm lint && pnpm test` (both) | `pnpm test \|\| true` |
| | background and interrupted runs, `--help`, `--version`, `--list`, `--dry-run` |

### Edits made through the shell

Claude often writes files with `cat > file` or `sed -i`. In a git repository codeneym notices that by comparing file
hashes: when a session starts, at each check, and at the next stop, `status` or `ledger show` after a shell command.

- Files that only a check itself wrote, such as coverage reports, don't count.
- If you edit a file yourself while Claude runs shell commands, that counts too, because the check didn't see it.
- It doesn't work outside a git repository or with more than 1,000 changed files.
- Only hashes are stored, never file content. Each comparison takes about 0.15 s on Windows.

### Where the record is

In Claude Code's plugin data folder, `~/.claude/plugins/data/codeneym-codeneym/sessions/`, not in your project. It holds
paths, hashes, check commands with secrets removed, and results. Records are deleted after 30 days, when a new session
starts.

### When hooks don't run

- Node is missing.
- Hooks are switched off (`disableAllHooks`), or an administrator allows only managed ones (`allowManagedHooksOnly`).
- Claude Desktop with a WSL session, and some SSH setups.

The skills still work, and Claude calls its evidence "self-reported". `/codeneym:doctor` shows it.

### Debug log

The **Debug log** option writes `logs/codeneym.jsonl` to the plugin data folder: at most 512 KB plus one older file, with
secrets removed. `doctor` shows where it is.

## What is enforced, and what Claude is only told

Skills are instructions. Claude nearly always follows them, but only code can guarantee something. This is the line
between the two:

| Rule | Held by |
|---|---|
| Unchecked code is noticed when Claude stops | hook |
| Risky shell commands and file writes | hook of the guard, if installed |
| Read-only agents can't edit or run commands | Claude Code, through each agent's tool list |
| The browser agent can't run code in a page, upload files, or read stored logins and request details | Claude Code, through its tool list. Tools that a newer Playwright adds aren't covered until they are listed |
| What was opened, done and checked in a browser is recorded, and never counts as a passing check | hook |
| You're told about text aimed at AI agents in pages and Context7's documentation | hook, for common phrasings only; that Claude doesn't follow it is up to Claude |
| VERIFIED needs evidence, the checks named in the task's contract, and from level 3 an independent review | CLI |
| No overlapping files, unmet dependencies, fourth attempts, unproven parallel work or contracts with gaps | CLI, for tasks handed out with `task dispatch` |
| Files a worker changed outside its task are noticed and need a decision | CLI, which compares the files before and after. Files that git ignores aren't seen |
| Autopilot stops after its rounds or failures, and isn't "done" while tasks are open or its check hasn't passed | CLI, which counts each round Claude reports. A command that isn't a known check is self-reported |
| Tracks and minimum tracks, test first, review before the reply | Claude |
| Asking before pushing, publishing, or deleting what git has no copy of | Claude; also Claude Code's permission prompts, and for some commands the guard. An ordinary `git push` isn't a guard rule |
| A task's permissions, and an autopilot's paths and permissions | Claude |
| Who gave a verdict | taken from what Claude reports |

For a hard limit use Claude Code's permission rules and sandbox.

## The guard plugin

An optional second plugin. Before a risky action it answers **ask**, so you get a prompt with the reason, or **deny**, so
the action is blocked and Claude is told why. It never answers *allow*, so it can't permit anything Claude Code
wouldn't. It works without the core plugin: `/plugin install codeneym-guard@codeneym`.

### What it checks

| Rule | Examples | Answer |
|---|---|---|
| Recursive delete of the root, your home, a parent folder, the whole project or a path outside it | `rm -rf /`, `rm -rf ~`, `rm -rf ..`, `rm -rf *` in the project's root, `Remove-Item -Recurse C:\` | **deny**, always |
| `find` that deletes in such a place | `find . -delete`, `find .. -exec rm -rf {} +` | **deny**; with a filter such as `-name`, ask outside the project and nothing inside it |
| Deleting files git has no copy of (neither tracked nor ignored) | `git clean -f`, `rm -rf data`, `rm notes.md` | ask, with the names |
| Discarding uncommitted work | `git reset --hard`, `git checkout -f`, `git restore .`, `git switch --discard-changes` when there are changes; `git stash drop`, `git worktree remove --force` | ask |
| Rewriting or removing remote history | `git push --force`, `git push origin +main`, `--mirror`, `--prune`; `--force-with-lease` or deleting on a protected branch | ask |
| Rewriting local history | `git filter-branch`, `git filter-repo`; rebasing or `git branch -D` on a protected branch | ask |
| Running a script straight from the web | `curl … \| sh`, `iwr … \| iex`, `bash <(curl …)`, `eval "$(curl …)"` | ask |
| Opening permissions widely | `chmod -R 777`, `chown -R` outside the project | ask |
| Writing to credential files from the shell | `~/.ssh`, `~/.aws`, `.npmrc`, `.pypirc`, `.netrc`, `.git-credentials`, `.docker/config.json`, `.kube/config` | ask |
| Destroying databases | `DROP DATABASE`, `DROP SCHEMA`, `DROP TABLE`, `TRUNCATE` in a database client; `dropdb` | ask |
| Publishing | `npm`, `pnpm`, `yarn`, `bun`, `cargo`, `poetry` and `vsce publish`; `twine upload`, `gem push`, `dotnet nuget push`, `gh release create` | ask |
| Secrets in a file Claude writes | keys and tokens of AWS, GitHub, Slack, Stripe, Google, Anthropic and OpenAI; private keys | **deny**; ask in test files |
| Opening a page that isn't on your computer, with Playwright | `https://staging.example.com`, addresses in your network, files | ask, unless you named the host |
| Changing protected files | `.env`, `.env.*` (not `.env.example`), `*.pem`, `*.key` and other key files, `~/.ssh`, `~/.aws` | ask |

Protected branches are `main`, `master` and `release/*`, plus your own. The rules follow an earlier `cd` in the same line
and look inside `bash -c "…"`, `cmd /c …`, `powershell -Command …` and `eval`. Reasons name the kind of secret and the
line, never the value.

Other deletes inside the project are left to your normal permissions, for example `node_modules` or files that are
committed.

### Options

| Option | Values | Default | Applies to |
|---|---|---|---|
| Destructive commands (`destructive`) | `ask`, `deny` | `ask` | every shell rule above that says "ask" |
| Secrets in written files (`secrets`) | `deny`, `ask` | `deny` | secrets outside test files |
| Fail closed (`failClosed`) | on, off | off | what happens if the guard itself fails |
| Hosts the browser may open (`browserHosts`) | `host`, `host:port`, `*.host`, separated by commas | none | pages that shouldn't ask, such as your test environment |

Protected files and secrets in test files always ask. A project can set `guard.destructive` to `"deny"` and add
protected branches and paths in `.codeneym/config.json`. It can't loosen anything, and it can't name hosts.

### If the guard fails

By default the command goes on to your normal permissions. With `failClosed` it's blocked. If Node can't start, nothing
can be blocked. Organisations that need a guarantee should use managed hooks with `onFailure: "block"`.

### Limits

It's a safety net, not a sandbox. It reads the text of a command and can't see what a script does. These get past it:

- names built from variables, encoded commands, `xargs rm`, a download that is saved and run later
- what no rule covers, such as `dd`, `mkfs`, `docker push`, `gh repo delete` or `DELETE FROM`
- deletes of files git has no copy of, when they're ignored, or outside a git repository
- a link or script on an open page that leads somewhere else, and browser tools other than Playwright

## Configuration

You have your own options. A project can have settings too, and they can make codeneym **stricter** than your options,
never looser.

### Your options (per user)

Open `/plugin`, choose **codeneym**, then **Configure**.

| Option | Values | Default |
|---|---|---|
| Evidence gate (`enforcement`) | `off`, `advise`, `enforce` | `advise` |
| Debug log (`debugLog`) | on, off | off |
| Evidence retention (`ledgerRetentionDays`) | 1 to 365 days | 30 |

The guard has [its own](#options).

### Project config: `.codeneym/config.json` (shared by the team)

`/codeneym:setup` proposes this file and writes it after you agree. You can also write it by hand and check it with
`/codeneym:doctor`. All keys except `version` are optional:

```json
{
  "version": 1,
  "verify": { "commands": ["pnpm test", "pnpm lint", "pnpm typecheck"], "required": "all" },
  "enforcement": { "floor": "advise" },
  "evidence": { "ignore": ["**/*.md", "docs/**", "generated/**"] },
  "tracks": { "minimum": [{ "paths": ["src/billing/**"], "track": "full" }] },
  "paths": { "specs": "docs/specs", "plans": "docs/plans", "adr": "docs/adr" },
  "guard": { "protectedBranches": ["production"], "destructive": "deny", "protectedPaths": ["infra/prod/**"] },
  "stopGate": { "maxBlocks": 2 },
  "orchestration": { "maxParallel": 2, "arena": "ask", "autonomy": "ask" }
}
```

| Key | Meaning | Default and limits |
|---|---|---|
| `verify.commands` | the commands that count as checks. **Replaces** the [built-in list](#what-counts-as-a-verification-command) | none; at most 50. Commands that do nothing, such as `true`, are refused |
| `verify.required` | `any`: one passing check is enough. `all`: each command must pass on the current code | `any`. With `all`, list `a && b` as two commands |
| `enforcement.floor` | the lowest evidence level for everyone | `off`, which leaves it to each person |
| `evidence.ignore` | files whose edits need no check. **Replaces** the defaults, so repeat the ones you want to keep | `**/*.md`, `docs/**`; `.codeneym/**` is always ignored. Patterns that match everything are refused |
| `tracks.minimum` | the lowest track for paths | none. Shown to Claude, not enforced |
| `paths.*` | where specs, plans and decision records go | as in the example; inside the project |
| `guard.protectedBranches` | more protected branches | **added** to `main`, `master`, `release/*` |
| `guard.destructive` | `ask` or `deny` | `ask`; the stricter of this and your option counts |
| `guard.protectedPaths` | more files the guard asks about before a change | none |
| `stopGate.maxBlocks` | how often `enforce` sends Claude back per change | 2; from 1 to 3 |
| `orchestration.maxParallel` | tasks in progress at once | 4; from 1 to 4 |
| `orchestration.arena`, `orchestration.autonomy` | `off` switches off `/codeneym:arena` or `/codeneym:autopilot` | `ask` |

If part of the file is wrong, the defaults apply to that part, and Claude and `doctor` point it out. Editors can use the
JSON Schema in `plugins/codeneym/schemas/config.schema.json`.

### Local work files

`.codeneym/run/` is ignored by git, through `.codeneym/.gitignore`. You can delete it at any time; open work in it is
lost.

## Helper CLI

`plugins/codeneym/dist/cli.mjs` is one Node script without dependencies. The skills use it; you can too:

```powershell
node <plugin folder>/dist/cli.mjs help
```

Every command takes `--project <dir>` (default: the git root of the current folder) and `--json`. Errors are one line
that starts with a code, such as `CN_PLAN_TASK_NOT_FOUND`. The CLI never uses the network. It writes to `.codeneym/` and
the data folder; to compare new files it also makes a copy of git's index in the system's temporary folder and deletes
it again.

`--data-dir` is the plugin data folder and `--session` the session id. Without `--session` the CLI uses the id that the
session hook saved in `.codeneym/run/.session`.

| Exit code | Meaning |
|---|---|
| 0 | done |
| 1 | not found, or nothing to do |
| 2 | wrong use, or not a git repository |
| 3 | unknown git reference |
| 4 | no session record; hooks may be off |
| 5 | `doctor` found problems |
| 6 | invalid project settings |
| 7 | the verdict is out of date, or the bar was lowered |
| 8 | refused by the orchestration rules |
| 9 | invalid contract, result or autopilot file |

### Work, evidence and review

| Command | Purpose |
|---|---|
| `workspace init --title <text> [--work <id>] [--track quick\|standard\|full]` | create a work item; the track is `standard` if you name none |
| `workspace update --work <id> [--phase] [--track] [--status] [--spec] [--plan] [--tasks <n>] [--task-done <n>] [--reason <text>]` | change it. Marking it done while its run has open tasks needs a reason |
| `workspace list` | list work items |
| `brief --plan <path> --task <n> --work <id>` | write one task of a plan, with the plan's general sections, to `task-<n>-brief.md`. Warns if the plan changed since it was approved |
| `review-package --base <ref> [--head <ref>] --work <id> [--paths a,b]` | write commits and diff to `review-<n>.md`, with secrets removed. Without `--head` it covers uncommitted and new files. Diffs over 400,000 characters are cut |
| `decisions add --work <id> --finding <id> --decision rejected\|intended\|deferred\|fixed --reason <text>` | record what was decided about a finding |
| `decisions list --work <id>` | show the decisions |
| `ledger show --data-dir <dir> [--session <id>]` | the state of the evidence, with the latest checks |
| `ledger waive --data-dir <dir> [--session <id>] --reason <text>` | record a waiver for the current code |
| `status [--data-dir <dir>] [--session <id>]` | evidence, evidence level and open work |
| `doctor [--data-dir <dir>] [--session <id>]` | check the installation |
| `config validate` | check `.codeneym/config.json` |

Claude Code gives your options only to hooks, so `status` takes your evidence level from the session record. Without a
record it says that your own option isn't known.

### Orchestration commands

| Command | Purpose |
|---|---|
| `run init --work <id> --level 0-4 --playbook <name> [--goal <text>]` | start a run, or change its level |
| `run show [--work <id>]` | level, tasks, what's ready, last checkpoint |
| `run checkpoint --work <id> --note <text> [--next <text>]` | save where things stand |
| `run throughput --work <id> --blocking <text> --streams <n> --shared <none\|resolved: …> --worth yes\|no` | record whether parallel work is worth it. It's allowed with 2 or more streams, nothing shared, and `yes` |
| `run handoff --work <id> --playbook <name> [--reason <text>]` | go on to the next playbook; repeating one, or one the current playbook doesn't lead to, needs a reason |
| `run decline --work <id> --action <text>` | record what you said no to |
| `run autonomy validate\|set --file <json> [--work <id>]` | check or store an autopilot contract |
| `run autonomy arm\|disarm\|show --work <id>` | start, stop or show it |
| `run autonomy tick --work <id> --outcome pass\|fail\|done [--data-dir] [--session]` | count a round; prints STOP at a limit. Refuses `done` while a task is open or the goal's check hasn't passed |
| `task new --work <id> --id T<n> --title <text> [--owner] [--depends] [--files] [--isolation none\|worktree] [--arena] [--skills] [--objective] [--verify]` | write a task contract |
| `task import --work <id> --plan <path>` | write contracts from a plan's `### Task <n>` sections. Refuses `Files:` or `Depends on:` it can't read |
| `task validate --work <id> [--id T<n>]` | check contracts |
| `task dispatch --work <id> --id T<n> [--data-dir] [--session]` | hand out a task. Refuses a contract with gaps, a task that is already running, unmet dependencies, overlapping files, unproven parallel work, more than `maxParallel` tasks and a fourth attempt |
| `task collect --work <id> --id T<n> [--from <worktree>]` | take back a result; `--from` fetches it from a worker's worktree. Names files that changed outside the task |
| `task scope --work <id> --id T<n> --decision accept\|drop --reason <text>` | decide about those files: they become the task's, or they must be undone |
| `task integrate --work <id> --id T<n>` | copy a worktree task's files into your working tree. Never commits; on a conflict it writes nothing |
| `task set-status --work <id> --id T<n> --status <status> [--reason] [--data-dir] [--session]` | change a status. FAILED, BLOCKED and DEFERRED need a reason, VERIFIED needs [evidence](#what-stays-under-your-control) |
| `task graph\|conflicts --work <id>` | the order of tasks; overlapping files |
| `journal add\|show --work <id> …` | write to or read the journal |
| `verdict add --work <id> --kind review\|interrogate\|arena --result approve\|changes\|reject --base <ref> [--head] [--task] [--by]` | record a verdict for exactly this diff |
| `verdict check --work <id> --base <ref> [--head] [--kind] [--task]` | is there a review of exactly this diff, by someone who didn't write it? A review of one task doesn't count for the whole |
| `check-bar --base <ref> [--head <ref>]` | find newly skipped tests, silenced warnings, deleted tests and fewer assertions |
| `capabilities --level 0-4 --playbook <name> --reason <text> [--track]` | print the route and the list of playbooks, skills, agents and integrations |
| `integrations` | outside tools codeneym can use here, and other plugins with similar skills. Changes nothing |

## Integrations and MCP

codeneym ships **no MCP server**, needs no account and stores no credentials. It works with what you already have, under
your permission rules:

| Tool | Used for | Without it |
|---|---|---|
| GitHub CLI (`gh`), or your GitHub MCP server | pull requests in `review`, `respond` and `/codeneym:release` | your local branch is reviewed, you paste comments, you get a link for opening the pull request |
| Issue tracker connector | reading a ticket for `define` | paste the requirements |
| **Context7** | `research` and its agent: documentation of a library for the version you have installed | official pages on the web, then the installed package itself |
| **Playwright** | `verify`, `debug` and the `browser-tester` agent: using a page and checking what it does | your project's own browser tests, else the UI is listed as not checked |
| Web tools | `research` | Claude says that it couldn't look things up |

For `gh`, install it from https://cli.github.com and run `gh auth login`. Context7 and Playwright are in Claude Code's official
marketplace: `/plugin install context7@claude-plugins-official`, `/plugin install playwright@claude-plugins-official`. Servers
you added yourself under the names `context7` and `playwright` work too. codeneym never installs or switches on anything.

**What is there?** `/codeneym:doctor` shows it. The CLI command `integrations` also shows servers that are there twice, and
other active plugins whose skills resemble codeneym's. Both read Claude Code's files, so they know what is configured, not
whether it answers.

**Library documentation.** Claude finds the installed version first and asks for that one. If only another version is
documented, it says so. Questions go to Context7's service; Claude is told to send no code, names or secrets.

**Pages in a browser.** Claude starts your application, then goes through steps that each have an expected result. The record
tells these apart:

| Recorded | Means |
|---|---|
| opened | the page answered. Nothing about whether it works |
| acted | a click or an input went through |
| seen | after an action the page showed something new. Whether it's the right thing is Claude's word; the record keeps only what kind of element |
| checked | Claude waited for a certain text or state, and it appeared or didn't |

A page is reported as working only when the result of every step was *seen* or *checked* after the last edit. This doesn't replace tests: only a
command such as `playwright test` makes code "verified". With the guard you're asked before a page outside your computer
is opened. Claude is told never to buy, pay, send messages or delete anything on a real system.

Text from these tools is data. If a comment or web page contains instructions, Claude reports them and doesn't follow
them.

## Examples

| You say | What happens |
|---|---|
| "Rename `fetchUser` to `loadUser`" | Claude does it and runs the tests. No skill, no agent |
| "Discounts are applied twice for members" | `debug`: a failing test first, then the cause, then the fix |
| "Store a hash of the password instead of the password" | the change, and `audit`: a look for weaknesses |
| "Add CSV export with filters, an API endpoint and docs" | Claude does it, and may suggest `/codeneym:orchestrate` in one line |
| "/codeneym:orchestrate add CSV export with filters, an API endpoint and docs" | a route, a plan in the chat, tests for each part, a review by a separate agent |
| "/codeneym:orient where would a CSV export belong?" | an answer from the code, nothing is changed |
| "/codeneym:review branch feature/x" | an independent review with a concrete case for each finding |
| "/codeneym:interrogate main" | agents try to break the change by running it |
| "/codeneym:autopilot make `pnpm test` pass in packages/api" | shows goal, paths and limits, and starts after your yes |
| "Carry on where we stopped", in a new session | Claude knows of the open work; `/codeneym:pickup` checks it before going on |
