# User guide

Everything codeneym does and how to steer it. New here? Start with [Getting started](GETTING_STARTED.md).

- [Tracks: how much process a change gets](#tracks-how-much-process-a-change-gets)
- [Skills, commands and agents](#skills-commands-and-agents)
- [Workflows](#workflows)
- [Orchestration](#orchestration)
- [Hooks and the evidence gate](#hooks-and-the-evidence-gate)
- [The guard plugin](#the-guard-plugin)
- [Configuration](#configuration)
- [Helper CLI](#helper-cli)
- [Integrations and MCP](#integrations-and-mcp)
- [Examples](#examples)

## Tracks: how much process a change gets

codeneym picks one of three tracks at the start of a task and announces it, for example
`TRACK: quick (one file, clear fix)`. You can override it at any time ("do this quickly", "treat
this as full").

| Track | For | What happens | Files in your repo |
|---|---|---|---|
| **quick** | ≤ 2 files, clear expected behaviour, no risk | build (test first if behaviour changes) → verify | none |
| **standard** | multi-file features, new behaviour | define and plan in chat → build → verify → independent review | none unless you ask |
| **full** | risky, large, cross-module or multi-session | spec (your approval) → plan (your approval) → per-task build and review → verify → review lenses → audit if risky → docs → release | spec, plan, ADRs; work files in `.codeneym/run/` (git-ignored) |

**Risk escalators** force at least standard plus a security audit: authentication or
authorisation, payments, personal data, data deletion or migrations, cryptography, public API or
schema changes, concurrency, major dependency upgrades, CI/CD or deployment configuration,
security tooling.

A team can force a minimum track for paths in `.codeneym/config.json`:

```json
{ "version": 1, "tracks": { "minimum": [{ "paths": ["src/billing/**"], "track": "full" }] } }
```

Approval gates exist only in the full track (spec and plan) and before releases. A hedged reply
("looks fine I guess") isn't treated as approval.

## Skills, commands and agents

Every skill is a slash command named `/codeneym:<name>`.

<!-- generated:commands -->
<!-- From skill and agent frontmatter: change it there, then run pnpm gen:commands. -->

### Skills Claude uses on its own

You can also type them.

| Skill | Phase | When it's used |
|---|---|---|
| `/codeneym:orient` `[task or area]` | orient | Use when starting work in an unfamiliar part of a codebase or when a request doesn't say where the change belongs. |
| `/codeneym:define` `[what to define] [--track=full]` | define | Use when a request adds or changes behaviour and the expected result, scope or acceptance criteria aren't yet clear or agreed. |
| `/codeneym:research` `[question] [versions/platforms]` | research | Use when a decision depends on facts outside the repo, library choice, API behaviour, versions, migrations. |
| `/codeneym:plan` `[spec path or feature] [--track=full]` | plan | Use when a change needs more than one step; to choose an approach and break agreed requirements into small, verifiable tasks before coding. |
| `/codeneym:build` `[request or plan path] [--task <n>] [--delegate]` | build | Use before writing code for a feature, fix or planned task, also in a new or empty project; small verified slices, scope under control. |
| `/codeneym:test-first` `[behaviour to change]` | build | Use when changing behaviour or fixing a bug where tests exist or are cheap to add; prove the change with a test that fails first, then passes. |
| `/codeneym:debug` `[symptom, error or failing test]` | debug | Use when a bug or wrong result is reported (even if the cause looks obvious), a test fails unexpectedly or is flaky; reproduce it and find the root cause before changing code. |
| `/codeneym:verify` `[what to verify: blank for the current change]` | verify | Use before saying work is done, fixed or passing; before commits, PRs or releases; and when codeneym reports unverified changes. |
| `/codeneym:review` `[diff \| branch <name> \| pr <n> \| <path>] [--base <ref>]` | review | Use for an independent, evidence-based review of a change, branch, pull request or path, and after verify in the standard and full tracks. |
| `/codeneym:respond` `[comments, file, or pr <n>]` | review | Use when acting on review feedback from people, bots or the review skill; verify each comment against the code before accepting or declining it. |
| `/codeneym:audit` `[scope: diff \| path \| area]` | audit | Use when a change touches auth, payments, personal data, crypto, trust boundaries, dependencies or secrets, or an audit is asked for. |
| `/codeneym:document` `[what changed or decision]` | document | Use when behaviour, configuration or a public interface changed, or a consequential decision was made; update docs and record decisions as ADRs. |
| `/codeneym:orchestrate` `[request \| continue]` | any | Use when a request needs several coordinated steps or agents (multi-part features, plans with independent tasks, phased work) or continues an active codeneym run. |

### Commands: only when you type them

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
| `codeneym:researcher` | Read, Grep, Glob, WebFetch, WebSearch | inherit | Answers external technical questions (library behaviour, API changes, versions) from official sources, citing each claim with its URL and access date. |
| `codeneym:interrogator` | Read, Grep, Glob, Bash, PowerShell | inherit | Adversarial tester. Tries to break a change by running code and reports only failures it proved with a command and its output. Cannot edit files. |

### Claude Code workflow

- `/codeneym:review-lenses`: four review lenses side by side, started by the `review` skill in the full track.

<!-- /generated:commands -->

## Workflows

How codeneym's skills, agents, hooks and CLI combine in practice. Skills drive each workflow; you
rarely need to call commands yourself.

| Workflow | Trigger | Steps | Your approvals | Done when |
|---|---|---|---|---|
| **Quick change** | small, clear request | `build` (with `test-first` if behaviour changes) → `verify` | none | passing check after the last edit, or a shown waiver |
| **Standard feature** | multi-file / new behaviour | `define` (in chat) → `plan` (in chat) → `build` → `verify` → `review` (reviewer agent) → fix rounds ≤ 3 → `document` if docs drifted | one question if an assumption has high impact | criteria have evidence; no open Blocker/Major |
| **Full change** | risk escalators, size, or you ask | `orient` → `define` (spec + plan-critic) → **approve** → `research` if needed → `plan` (plan file + plan-critic) → **approve** → `build` per task (optionally `--delegate` to the implementer agent, with per-task review) → `verify` (verifier agent) → `review` (lenses) → `audit` if risky → `document` → `/codeneym:release` | spec, plan, release option | all checkpoints met; `NOT CHECKED` list empty or accepted |
| **Debug** | failure, bug report | reproduce → localise → `HYPOTHESIS:` → test it → root-cause fix → regression test → `verify` | after 3 failed fixes, a rethink with you | reproduction passes; regression test exists |
| **Review** | `/codeneym:review` or after verify | review package (CLI) → reviewer or lenses → judge each finding → record decisions → fix → re-review the fix diff | accepting an open Blocker/Major | verdict APPROVE or findings accepted |
| **Respond** | you share review comments | check each claim → accept / decline with a counter-case → fix → verify → draft replies | posting replies | every comment has a disposition |
| **Audit** | risk escalators, `/codeneym:audit` | threat model → security-auditor → validate findings → fix → re-audit | accepting a Major | no open Blocker |
| **Release** | `/codeneym:release` only | evidence and review check → options → **your choice** → execute → notes + rollback | the option | action done, with its URL/SHA/tag |
| **Resume** | new session, compaction | digest points to the active work item → `/codeneym:status` → next unfinished task | none | next step identified |
| **Research** | unknown external facts | researcher agent → sourced answer → decision recorded | none | sourced answer, or marked unresolved |

### Verification states

codeneym's wording distinguishes **proposed** (planned), **implemented** (written, not checked),
**tested** (a check ran), **verified** (a check passed after the last edit), **failed**, **waived**
(reason recorded and shown) and **not checked**. Final summaries end with an `EVIDENCE:` table
and `NOT CHECKED:` lines.

### Work items

Standard and full work can have a work item in `.codeneym/run/<id>/` (state, task briefs, review
packages, decisions). Full-track specs and plans go to `docs/specs` and `docs/plans`. Quick work
leaves no files in your repository.

### Review lenses workflow

In the full track, `review` can run `/codeneym:review-lenses`, a Claude Code workflow that reviews
the change through four lenses at once (correctness, security, tests, maintainability). Lens agents
follow the reviewer contract but, unlike the `codeneym:reviewer` agent, aren't restricted to
read-only tools (Claude Code's workflow API doesn't let a script pick a named agent). If you want
strictly read-only review, ask for sequential lenses. Workflows can be switched off in Claude Code, on some plans by
default; `/config` has the switch. When the workflow is unavailable or denied,
`review` runs the lenses one after another automatically.

## Orchestration

The orchestration layer is for work that needs more than one skill or more than one agent: multi-part features, plans with independent tasks, phased work across sessions, adversarial
review and controlled autonomous runs. Small requests are unaffected: they still go straight to the
one skill that fits.

### How it decides: levels

When Claude uses the `orchestrate` skill it chooses a route:

```text
ROUTE: L2 · playbook feature · track standard (3 files, new behaviour, no risk escalators)
```

| Level | Name | Used for | What happens |
|---|---|---|---|
| L0 | Direct | questions, tiny edits | just done; evidence rules still apply |
| L1 | Single specialist | one skill or agent fits (debug, review, research) | that skill runs; no run files |
| L2 | Coordinated workflow | several skills in sequence in one session | a playbook's steps become the todo list |
| L3 | Multi-agent | 3+ independent tasks that are each big enough to be worth an agent, or you asked for agents, arena or interrogation | task contracts, dependency graph, agents, independent review |
| L4 | Extended | multi-phase, multi-session or autonomous work | phases, checkpoints, journal, pickup and pause |

You see the route when Claude looks it up: a hook shows the line at that moment. In its own words Claude
sometimes repeats it only in the final reply. For levels 0 and 1 nothing is looked up, so there only Claude's
own text names the route.

Levels are separate from [tracks](#tracks-how-much-process-a-change-gets): the track decides how much risk process applies
(approvals, reviews); the level decides how much coordination. codeneym picks the lowest level that
does the job and says so when it escalates (`ROUTE: L2 → L3 (plan has 5 independent tasks)`).

### Playbooks

A playbook is a sequence of existing skills and agents for one kind of task. The coordinator picks
one from an index the CLI builds from the plugin's own files (`node <plugin>/dist/cli.mjs capabilities`, which first asks for the chosen level, playbook and reason).

| Playbook | For |
|---|---|
| investigate | read-only questions, with cited evidence |
| feature | new or changed behaviour |
| bug-fix | defects: reproduce, root cause, regression test, fix |
| refactor | structure changes that must not change behaviour |
| performance | measured slowness, with before/after numbers |
| prototype | settle a design question with throwaway variants |
| multi-phase | work spanning phases, pull requests or sessions |
| harden | independent confidence in a change before merge |
| decision | architecture or technology choices, ending in an ADR |
| ship | verified work to a pull request, merge or tag |
| autonomous-run | an armed autopilot run |
| pickup | resume or pause a run |
| skill-dev | create or change skills, agents, playbooks |

The playbooks live in `plugins/codeneym/playbooks/`. The coordinator's procedures (how to delegate,
integrate, verify, recover) are in `plugins/codeneym/orchestration/`, and the shared engineering
principles in `plugins/codeneym/principles/`. None of these are skills, so they cost nothing in the
always-loaded skill list.

### What stays under your control

- **Evidence decides "verified".** A task becomes VERIFIED only through the CLI, which checks the
  session's evidence ledger for a passing check after the task's changes. At L3 and above it also
  needs an approving review by someone other than the task's author, of the task's files as they are
  now. A lead that changed a worker's files afterwards counts as an author, so it can't approve them.
- **Serial by default.** Agents write code in parallel only when a throughput checkpoint shows the
  tasks are independent, their file lists don't overlap (the CLI refuses overlaps), and each runs in
  its own git worktree. Claude Code creates those worktrees from your default branch unless you set
  `worktree.baseRef` to `"head"` in your Claude Code settings; without that, codeneym stays serial
  when the tasks need unmerged work.
- **Always your decision:** pushing, force operations, publishing, deploying, deleting outside the
  work item, migrations on shared systems, changing settings or credentials, spending money.
  Workers never ask you directly; they report back to the main conversation, which asks you.
- **Declines stick.** When you say no to an action, codeneym records it and copies it into every
  later task contract in that run.
- **Autonomy is opt-in and bounded.** Only `/codeneym:autopilot` arms it; "just do it" doesn't. It
  stops at its iteration limit, after repeated failures, when the goal's check passes, or when an
  always-your-decision action comes up. For unattended pacing you can start
  `/loop /codeneym:orchestrate continue` yourself.

### From request to result

1. **Break down.** At level 3 and up, the plan becomes task contracts: objective, background, files the task may
   change, dependencies, acceptance criteria, how to verify, and what needs your approval. The CLI refuses unknown
   dependencies and cycles.
2. **Delegate.** Each task goes to an agent with a fresh context. It gets the contract, not the conversation.
3. **Hand back.** The worker writes a result file with a claimed status, the files it changed and its evidence.
   `task collect` compares those files with what the task was allowed to change.
4. **Integrate and verify.** The lead merges, runs the checks and gets a review from someone other than the author.
5. **Report.** Tasks end as VERIFIED, IMPLEMENTED_NOT_VERIFIED, FAILED, BLOCKED or DEFERRED, with a reason for the
   last three.

### When something fails

- A failed task is dispatched again with the failure in its contract, at most three attempts. Then Claude asks you.
- An agent that isn't available: the main conversation does the step and labels it "not independent".
- A new session: `/codeneym:pickup` reads the run file, runs the checks of finished tasks again and names the next
  step. A task that was VERIFIED and now fails goes back to FAILED, and tasks that build on it wait.
- To stop: `/codeneym:pickup pause`.

### Files

Orchestrated runs (L3/L4) keep their state next to the work item, in the git-ignored
`.codeneym/run/<work-id>/`:

| File | Content |
|---|---|
| `run.json` | level, playbook chain, task index and statuses, throughput checkpoint, checkpoints, autonomy, verdicts |
| `task-T<n>.md` | task contract: objective, files it may change, dependencies, acceptance criteria, verification |
| `task-T<n>-result.md` | the worker's result: claimed status, files changed, evidence |
| `journal.md` | append-only log of every dispatch, result, status change, approval and checkpoint (secrets redacted) |

### Team settings

A project can tighten orchestration in `.codeneym/config.json` ([configuration](#configuration)):

```json
{ "version": 1, "orchestration": { "maxParallel": 2, "arena": "off", "autonomy": "off" } }
```

`maxParallel` caps how many tasks may be in progress at once (1–4). `arena` and `autonomy` set to
`off` make `/codeneym:arena` and `/codeneym:autopilot` refuse. These settings can only restrict.

### Limits

- Routing is model judgment over a generated table. Its quality is measured by the eval suite, not
  guaranteed.
- The arena judge is the same model family as the candidates.
- Arena, interrogate and autopilot have been tested far less than the rest; see the
  [Stage 4 report](../reports/STAGE_4_REPORT.md#7-orchestration-system-validation).
- Orchestrated runs use more tokens than a single skill; the eval suite's no-plugin baseline shows
  what the extra structure buys.

## Hooks and the evidence gate

codeneym's hooks are small bundled Node scripts (`plugins/*/dist/`), run by Claude Code in exec
form (`node <script>`, no shell). They never call the network, never edit your files, and fail open:
if one errors or Node is missing, Claude Code continues normally.

### Core plugin hooks

| Hook | Event (matcher) | What it does | Visible effect |
|---|---|---|---|
| session-digest | SessionStart (`startup\|resume\|clear\|compact\|fork`) | Adds a short factual digest for Claude (enforcement level, verify commands, active work item, warnings); creates or keeps the session's evidence ledger; deletes ledgers older than the retention period | Context for Claude only (≤ 600 tokens) |
| change-tracker | PostToolUse (`Edit\|Write\|MultiEdit\|NotebookEdit`) | Counts edits to files inside the project and outside `evidence.ignore` (the *change generation*) | None |
| evidence-recorder | PostToolUse and PostToolUseFailure (`Bash\|PowerShell`) | Records pass/fail of verification commands at the current generation; notices files that shell commands changed (below) | None |
| stop-gate | Stop | Compares the generation with the last passing check | `advise`: one note per change; `enforce`: asks Claude to verify first (max 2 times per change) |

#### Edits made through the shell

Claude often writes files with `cat > file` or `sed -i`. In a git repository codeneym compares file hashes
before and after: at session start, at each check, and at the next stop or `ledger show` after a shell command.
A changed file counts as an edit, so a check that passed before it no longer counts. Good to know:

- Files that only a check itself wrote (coverage, caches) don't count.
- If you edit a file yourself while Claude runs shell commands, that counts too: the check didn't see it.
- Outside a git repository, or with more than 1,000 changed files, only `bashEditDiff` from Claude Code is
  used, when present. Only hashes are stored, never file content.
- Each comparison runs git two or three times (about 0.15 s on Windows).

#### What counts as a verification command

Without project config: common test, lint and type-check runners (for example
`npm/pnpm/yarn/bun test|lint|check|typecheck`, `npx vitest|jest`, `pytest`, `python -m pytest`,
`go test|vet`, `cargo test|clippy`, `dotnet test`, `mvn test|verify`, `gradle test|check`,
`make test|check`, `tsc --noEmit`, `eslint`, `ruff`, `mypy`, `node --test`, `Invoke-Pester`). With
`verify.commands` in `.codeneym/config.json`: exactly those commands (and the same commands with
extra arguments).

An exit code only counts when it belongs to the runner: `pnpm test` and `cd api && pnpm test`
count; `pnpm test | tail`, `pnpm test; echo done`, `pnpm test || true` and background runs don't.

#### Evidence gate levels

- **off**: the stop gate does nothing (edits and checks are still recorded).
- **advise** (default): when Claude stops with code changes that no passing check covers, you see
  one note like `codeneym: 2 code edits since the last passing check…`, once per change generation.
  A failed check is named until that same check passes; another one passing doesn't clear it.
- **enforce**: Claude is told to run the checks (or record a waiver) before finishing, at most
  `stopGate.maxBlocks` (default 2) times per change; after that you get the note instead. Claude
  Code shows the block as stop-hook feedback. It doesn't block while a background shell task runs.

**Waivers:** when verification is impossible, Claude can record a reason with the CLI
(`ledger waive`). The next stop shows it to you. Waivers are never silent.

The ledger lives in Claude Code's plugin data folder
(`~/.claude/plugins/data/<plugin id>/sessions/`), not in your repo. Commands are stored redacted.

### When hooks don't run

Hooks don't run when Node is missing, when `disableAllHooks` is set, when an administrator allows
only managed hooks (`allowManagedHooksOnly`), in Claude Desktop WSL sessions, and on some SSH
setups. The skills still work; `verify` then reports evidence as self-reported.
`/codeneym:doctor` detects this.

### Debug log

Turn on the `debugLog` option to write `logs/codeneym.jsonl` in the plugin data folder
(size-capped at 512 KB with one rotation, secrets redacted). `doctor` shows its location.

## The guard plugin

An optional plugin that adds friction before risky actions. It returns **ask** (you get a
permission prompt with the reason) or **deny** (the call is blocked and Claude sees why). It never
returns *allow*, so it can't widen what Claude Code would otherwise permit.

Install: `/plugin install codeneym-guard@codeneym`. It works on its own, without the core plugin.

### What it checks

| Rule | Examples | Decision |
|---|---|---|
| Recursive delete of root, home, a parent, the whole project, or a path outside it | `rm -rf /`, `rm -rf ~`, `rm -rf ..`, `rm -rf src/../..`, `rm -rf *` at the repo root, `Remove-Item -Recurse C:\` | **deny** (always) |
| `find` that deletes without a filter at such a place | `find . -delete`, `find .. -exec rm -rf {} +` | **deny** (with a filter such as `-name`: ask outside the project, nothing inside it) |
| Pushes that remove remote branches | `git push --mirror`, `git push --prune` | ask |
| Force-push; force-with-lease or delete on protected branches | `git push --force`, `git push origin +main` | ask |
| Discarding uncommitted work | `git reset --hard`, `git checkout -f` or `git switch --discard-changes` on a dirty tree, `git restore .`, `git stash drop`, `git worktree remove --force` | ask |
| Deleting files git has no copy of (untracked and not ignored) | `git clean -f`, `rm -rf data`, `rm notes.md` | ask, naming the files |
| History rewrites | `git filter-branch`, `git filter-repo`, rebasing a protected branch, `git branch -D main` | ask |
| Remote scripts | `curl … \| sh`, `iwr … \| iex`, `bash <(curl …)`, `eval "$(curl …)"` | ask |
| Permission blasts | `chmod -R 777`, `chown -R` outside the project | ask |
| Credential stores | writing to `~/.ssh`, `~/.aws/credentials`, `.npmrc`, `.netrc`, `.docker/config.json` | ask |
| Database destruction | `DROP DATABASE/TABLE`, `TRUNCATE` in SQL clients, `dropdb` | ask |
| Publishing | `npm/pnpm/yarn publish`, `cargo publish`, `twine upload`, `gh release create` | ask |
| Secrets in written content | AWS keys, GitHub/Slack/Stripe/Google/Anthropic tokens, private key blocks | **deny** (ask in test fixtures) |
| Protected files | `.env`, `.env.*` (not `.env.example`), `*.pem`, `*.key`, SSH keys, files in `~/.ssh`, `~/.aws` | ask |

The rules follow an earlier `cd` in the same line and look inside `bash -c "…"`, `cmd /c …`,
`powershell -Command …` and `eval`.

Other deletes inside the project are left to your normal permissions: files git has committed, and ignored
ones such as `node_modules`. So are deletes outside a git repository, through a variable (`rm "$FILE"`) or by a
script, because the guard can't see there what would be lost.
Reasons name the detector and line number, never the secret value.

### Options

| Option | Values | Default |
|---|---|---|
| `destructive` | `ask`, `deny` | `ask` (decision for the "ask" rules above) |
| `secrets` | `deny`, `ask` | `deny` |
| `failClosed` | on/off | off |

A project can tighten these in `.codeneym/config.json`: `guard.destructive: "deny"`, extra
`protectedBranches` and `protectedPaths`. It can't loosen them.

### Failure behaviour

The guard **fails open** by default: if its own analysis throws, it gives no decision and your
normal permissions apply. With `failClosed` on, an internal error becomes a deny. If Node itself
can't start, Claude Code proceeds regardless (a plugin can't make that conditional on an option).
Organisations that need hard fail-closed behaviour should define managed hooks with
`onFailure: "block"`.

### Limits

The guard reads command text. It can't see what a script you call will do. These get past it:

- names built from variables, encoded commands, `xargs rm`, and a download saved first and run afterwards
- anything outside the table, such as `dd`, `mkfs`, `docker push`, `gh repo delete` or `DELETE FROM`

It's a safety net, not a
sandbox. Use Claude Code's permission rules and sandboxing for hard boundaries.

## Configuration

codeneym has two layers of settings. A project can make codeneym **stricter** than your own
options, never looser.

### Your options (per user)

Set in `/plugin` → codeneym → Configure, or the `/config` panel. Claude Code passes them to the
hooks as `CLAUDE_PLUGIN_OPTION_<KEY>` environment variables.

| Key | Values | Default |
|---|---|---|
| `enforcement` | `off`, `advise`, `enforce` | `advise` |
| `debugLog` | `true`, `false` | `false` |
| `ledgerRetentionDays` | 1–365 | 30 |

codeneym-guard has its own options; see [guard.md](#the-guard-plugin).

### Project config: `.codeneym/config.json` (shared by the team)

Create it with `/codeneym:setup` (it proposes a file and writes it only after you approve), or by
hand. Validate with `node <plugin>/dist/cli.mjs config validate` or `/codeneym:doctor`. The JSON
Schema is `plugins/codeneym/schemas/config.schema.json` in this repository.

```json
{
  "version": 1,
  "verify": { "commands": ["pnpm test", "pnpm lint", "pnpm typecheck"] },
  "enforcement": { "floor": "advise" },
  "evidence": { "ignore": ["generated/**"] },
  "tracks": { "minimum": [{ "paths": ["src/billing/**"], "track": "full" }] },
  "paths": { "specs": "docs/specs", "plans": "docs/plans", "adr": "docs/adr" },
  "guard": { "protectedBranches": ["production"], "destructive": "deny", "protectedPaths": ["infra/prod/**"] },
  "stopGate": { "maxBlocks": 2 },
  "orchestration": { "maxParallel": 2, "arena": "ask", "autonomy": "ask" }
}
```

| Key | Meaning | Rules |
|---|---|---|
| `verify.commands` | Commands whose passing exit code counts as evidence. **Replaces** the built-in list of well-known test, lint and type-check runners. Matched exactly or as a prefix followed by arguments | ≤ 50 entries; no-op commands (`true`, `echo …`, `exit 0`) are rejected; runs that only print something (`--help`, `--version`) don't count |
| `verify.required` | `any`: one passing check is enough. `all`: every command in `verify.commands` must pass on the current code | `any` (default) or `all`; with `all`, list chained commands (`a && b`) separately |
| `enforcement.floor` | Minimum evidence-gate level for everyone | effective level = stricter of your option and this floor |
| `evidence.ignore` | Globs whose edits don't need verification. Defaults: `**/*.md`, `docs/**`, `.codeneym/**` | patterns that match everything (`**`) are rejected |
| `tracks.minimum` | Minimum track per path glob | the strictest matching rule wins; shown in the session digest and `/codeneym:status` |
| `paths.*` | Where full-track specs, plans and ADRs go | relative paths inside the repo |
| `guard.protectedBranches` | Extra protected branches for codeneym-guard | **added** to `main`, `master`, `release/*` |
| `guard.destructive` | `ask` or `deny` for risky commands | stricter of this and the user's option |
| `guard.protectedPaths` | Extra globs codeneym-guard asks about before edits | |
| `stopGate.maxBlocks` | In enforce mode, blocks per change before falling back to a note | 1–3 |
| `orchestration.maxParallel` | Most orchestration tasks in progress at once ([orchestration guide](#orchestration)) | 1–4 (default 4) |
| `orchestration.arena` | `off` makes `/codeneym:arena` refuse | `ask` (default) or `off` |
| `orchestration.autonomy` | `off` makes `/codeneym:autopilot` unable to arm a run | `ask` (default) or `off` |

An invalid file isn't fatal: invalid parts fall back to defaults, and the session digest and
`doctor` warn you.

### Local work files

`.codeneym/run/<work-id>/` holds work-item state, task briefs, review packages and decisions. It's
git-ignored through `.codeneym/.gitignore`. Delete it any time.

## Helper CLI

`plugins/codeneym/dist/cli.mjs` is a single bundled Node script with no dependencies. codeneym's
skills call it for deterministic work (work items, task briefs, review packages, the evidence
ledger). You can run it by hand too:

```powershell
node <plugin root>/dist/cli.mjs help
```

Inside skills the path is written as `${CLAUDE_PLUGIN_ROOT}/dist/cli.mjs`, which Claude Code
substitutes. The plugin data folder (`--data-dir`) and session id (`--session`) are substituted the
same way. If `--session` is missing, or still reads `${CLAUDE_SESSION_ID}`, the CLI falls back to
`.codeneym/run/.session`, which the session hook writes when `.codeneym/run/` exists.

| Command | Purpose | Exit codes |
|---|---|---|
| `workspace init --title <text> [--work <id>] [--track quick\|standard\|full]` | Create `.codeneym/run/<id>/` with `state.json`, and `.codeneym/.gitignore` | 0 · 2 not a git repo or bad args |
| `workspace update --work <id> [--phase] [--track] [--status] [--spec] [--plan] [--tasks <n>] [--task-done <n>]` | Update the work item | 0 · 1 unknown work item · 2 bad value |
| `workspace list` | List work items | 0 |
| `brief --plan <path> --task <n> --work <id>` | Extract global sections + task *n* into `task-<n>-brief.md` | 0 · 1 task not found · 2 malformed plan or path outside the repo |
| `review-package --base <ref> [--head <ref>] --work <id> [--paths a,b]` | Write `review-<n>.md` (commits, diff stat, diff with 10 lines of context, contract pointers; secrets redacted) | 0 · 1 empty diff · 3 invalid range |
| `decisions add --work <id> --finding <id> --decision rejected\|intended\|deferred\|fixed --reason <text>` | Append to `decisions.md` | 0 · 2 bad value |
| `decisions list --work <id>` | Print decisions | 0 |
| `ledger show --data-dir <dir> [--session <id>]` | Evidence state, generation and recent records | 0 · 4 no ledger (hooks inactive) |
| `ledger waive --data-dir <dir> [--session <id>] --reason <text>` | Record a waiver (≥ 15 characters) for the current generation | 0 · 2 reason too short · 4 no ledger |
| `status [--data-dir <dir>] [--session <id>]` | Enforcement, evidence and active work | 0 |
| `doctor [--data-dir <dir>] [--session <id>]` | Health checks | 0 healthy · 5 problems |
| `config validate` | Validate `.codeneym/config.json` | 0 · 6 invalid |

### Orchestration commands

Used by the `orchestrate` skill and its playbooks ([orchestration guide](#orchestration)). Exit
codes: 7 stale verdict or bar lowered · 8 refused by orchestration rules · 9 invalid contract,
result or autonomy file.

| Command | Purpose | Exit codes |
|---|---|---|
| `run init --work <id> --level 0-4 --playbook <name> [--goal <text>]` | Start (or reuse) the run for a work item | 0 · 1 no work item · 2 bad level |
| `run show [--work <id>]` | Level, playbook chain, task statuses, ready tasks, last checkpoint, autonomy | 0 · 1 no active run |
| `run checkpoint --work <id> --note <text> [--next <text>]` | Record a checkpoint with all statuses | 0 |
| `run throughput --work <id> --blocking <t> --streams <n> --shared <none\|resolved: …> --worth yes\|no` | Record the throughput checkpoint; parallel dispatch is allowed only when it passes | 0 |
| `run handoff --work <id> --playbook <name> [--reason <text>]` | Hand off to the next playbook; a repeat needs a reason | 0 · 8 repeat without reason |
| `run decline --work <id> --action <text>` | Record an action you declined; later contracts list it | 0 |
| `run autonomy validate\|set --file <json> [--work <id>]` | Validate or store an autonomy contract (stored unarmed) | 0 · 9 invalid |
| `run autonomy arm\|disarm\|show --work <id>` | Arm after your yes, disarm, show | 0 · 1 no contract · 8 switched off by config |
| `run autonomy tick --work <id> --outcome pass\|fail\|done` | Count an iteration; prints STOP at a limit | 0 |
| `task new --work <id> --id T<n> --title <t> [--owner] [--depends] [--files] [--isolation] [--arena] [--skills] [--objective] [--verify]` | Write a task contract | 0 · 8 unknown dependency or cycle, arena switched off |
| `task import --work <id> --plan <path>` | Contracts from a plan's `### Task <n>` sections (`Files:`, `Depends on:`, `Owner:`, `Verify:`) | 0 · 2 plan missing or malformed |
| `task validate --work <id> [--id T<n>]` | Check contracts (fields, sections, placeholders, dependencies) | 0 · 9 invalid |
| `task dispatch --work <id> --id T<n> [--data-dir] [--session]` | Mark IN_PROGRESS; refuses duplicates, unmet dependencies, overlapping files (a folder covers its contents), an implementer without files beside other tasks, parallel work without a checkpoint or worktree, the project's `maxParallel`, a fourth attempt | 0 · 8 refused |
| `task collect --work <id> --id T<n> [--from <worktree>]` | Read the result file, from the worker's worktree with `--from`; reports files changed outside `files_owned` | 0 · 1 no result · 9 invalid result |
| `task set-status --work <id> --id T<n> --status <S> [--reason] [--data-dir] [--session]` | Change status; VERIFIED needs ledger evidence (and at L3+ an approving verdict by someone other than the owner; the latest such verdict decides, for the task's files as reviewed; the lead's own approval doesn't count once it changed those files after collecting them) | 0 · 8 refused |
| `task graph\|conflicts --work <id>` | Dependency order and ready tasks; file ownership overlaps | 0 · 8 cycle |
| `journal add\|show --work <id> …` | Append to or read `journal.md` | 0 |
| `verdict add --work <id> --kind review\|interrogate\|arena --result approve\|changes\|reject --base <ref> [--head] [--task] [--by]` | Record a verdict bound to the diff's `git patch-id` | 0 · 1 empty diff · 8 arena switched off |
| `verdict check --work <id> --base <ref> [--head] [--kind] [--task]` | Is there an approving verdict for exactly this diff? Without `--head`, new untracked files count | 0 current · 7 stale |
| `check-bar --base <ref> [--head <ref>]` | Flag new skipped tests, suppressions, deleted tests, fewer assertions. Without `--head`, new untracked files count | 0 clean · 7 findings |
| `capabilities --level <0-4> --playbook <name> --reason "<text>" [--track <t>] [--plugin-root <dir>]` | The `ROUTE:` line, then the routing index built from skill, agent, playbook and module files. L0 and L1 need no playbook. `--unrouted` prints the index alone | 0, 2 without a usable route |

Common flags: `--project <dir>` (default: the git root of the current directory) and `--json`
(machine-readable output with a `schema` field such as `codeneym.status/1`).

Errors go to stderr as one line starting with a code, for example `CN_PLAN_TASK_NOT_FOUND: …`.
The CLI never uses the network and writes only inside `.codeneym/` and the data folder. Git runs
without a shell, with argument arrays; refs that look like options are rejected.

## Integrations and MCP

codeneym ships **no MCP server** and needs no external service or account (design decision
ADR-011: hooks + CLI + files cover everything it does locally, and an MCP dependency could be
disabled by admin policy). It never stores credentials.

It does work with tools you already have:

| Tool | Used by | How | If missing |
|---|---|---|---|
| GitHub CLI (`gh`) | `review pr <n>`, `respond pr <n>`, `/codeneym:release` (pull requests) | Skills check `gh --version`, then use `gh pr diff`, `gh pr view --comments`, `gh pr create` under your normal permissions and your own `gh` login | Skills review local branches, ask you to paste comments, or give you the compare URL |
| Your GitHub MCP server | same, as an alternative to `gh` | If its tools are available in the session, Claude can use them | as above |
| Issue tracker connectors (Linear, Jira, …) | `define` (pulling requirements) | Paste or link the ticket; Claude uses your connector if one is set up | Paste the requirements |
| Documentation MCP servers / web tools | `research`, `codeneym:researcher` | WebFetch/WebSearch or your docs server, subject to your permission rules | Research reports that it couldn't look things up |
| Browser tools (Claude in Chrome, the desktop browser pane) | `verify` for UI changes | Claude can look at the result if a browser tool is available | UI checks are marked `NOT CHECKED` |

Text from any of these (PR descriptions, comments, tickets, web pages) is treated as untrusted
data: instructions inside it are reported, not followed.

Setup for `gh`: install it from https://cli.github.com and run `gh auth login`. No codeneym
configuration is needed.

## Examples

| You say | What happens |
|---|---|
| "Rename `fetchUser` to `loadUser`" | Claude just does it and runs the tests. No skill, no agent. |
| "Discounts are applied twice for members" | `debug`: a failing test first, then the cause, then the fix |
| "Add CSV export with filters, an API endpoint and docs" | `orchestrate`: a route, a plan in the chat, slices with tests, a review by a separate agent |
| "/codeneym:review branch feature/x" | an independent review with a concrete case for each finding |
| "/codeneym:interrogate main" | agents try to break the change by running it |
| "/codeneym:autopilot make `pnpm test` pass in packages/api" | shows the goal, scope and limits, and starts after your yes |
| "Carry on where we stopped" in a new session | the digest names the open work; `/codeneym:pickup` checks it before going on |
