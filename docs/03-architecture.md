# Architecture

## The layers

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

## Source to shipped code

`scripts/build-config.ts` lists each bundle.

| Source entry | Bundle |
|---|---|
| `src/hooks/entry/session-digest.ts` | `plugins/codeneym/dist/hooks/session-digest.mjs` |
| `src/hooks/entry/change-tracker.ts` | `plugins/codeneym/dist/hooks/change-tracker.mjs` |
| `src/hooks/entry/evidence-recorder.ts` | `plugins/codeneym/dist/hooks/evidence-recorder.mjs` |
| `src/hooks/entry/outside-recorder.ts` | `plugins/codeneym/dist/hooks/outside-recorder.mjs` |
| `src/hooks/entry/agent-recorder.ts` | `plugins/codeneym/dist/hooks/agent-recorder.mjs` |
| `src/hooks/entry/commit-gate.ts` | `plugins/codeneym/dist/hooks/commit-gate.mjs` |
| `src/hooks/entry/statusline.ts` | `plugins/codeneym/dist/hooks/statusline.mjs` |
| `src/hooks/entry/waiver-gate.ts` | `plugins/codeneym/dist/hooks/waiver-gate.mjs` |
| `src/hooks/entry/stop-gate.ts` | `plugins/codeneym/dist/hooks/stop-gate.mjs` |
| `src/cli/main.ts` | `plugins/codeneym/dist/cli.mjs`, `dist/cli/orchestration.mjs` (runs and verdicts) and `dist/cli/tasks.mjs` (`task`, `brief`), each loaded only for its commands, and `dist/cli/shared.mjs` and `dist/cli/chunk.mjs` (what they share) |
| `src/guard/entry/bash-guard.ts` | `plugins/codeneym-guard/dist/hooks/bash-guard.mjs` |
| `src/guard/entry/write-guard.ts` | `plugins/codeneym-guard/dist/hooks/write-guard.mjs` |
| `src/guard/entry/explain.ts` | `plugins/codeneym-guard/dist/explain.mjs` |
| `src/guard/entry/browser-guard.ts` | `plugins/codeneym-guard/dist/hooks/browser-guard.mjs` |

Entry files are thin wrappers around `runHook` in `src/lib/hook-io.ts`; the logic is in handlers beside them.
Each file is limited to 150 KB, isn't minified, and is committed.

## `src/lib`, the shared core

| Module | Job |
|---|---|
| `hook-io` | read hook JSON from stdin, never throw, find the project root |
| `config` | project config and user options, stricter-only merge |
| `ledger` | session record of edits, checks and waivers |
| `tree` | file hashes, to notice edits made through the shell |
| `verify-classifier`, `shell-tokenize` | decide whether a command's exit code is evidence |
| `explain`, `detect`, `evidence-text` | say why a command counts, find a project's checks, one wording for what is open |
| `run`, `task`, `verdicts`, `patch-id`, `worktree`, `plan` | orchestration state and rules |
| `fingerprint`, `current`, `task-evidence`, `check-run` | which files a check or a VERIFIED task saw, and whether they are still the same |
| `workspace`, `journal` | work items and the event log |
| `capabilities`, `integrations` | routing index built from frontmatter; outside tools |
| `browser`, `planted` | browser step records; detect text aimed at AI agents |
| `redact`, `log` | secret redaction; optional local log |
| `paths`, `glob`, `fsx`, `git`, `frontmatter`, `errors`, `bar-check` | utilities |

## Life of one change

```mermaid
%%{init: {"theme":"base","themeVariables":{"darkMode":true,"background":"#121314","primaryColor":"#202122","mainBkg":"#202122","primaryTextColor":"#cccccc","textColor":"#cccccc","primaryBorderColor":"#1f6a8f","nodeBorder":"#1f6a8f","lineColor":"#1f6a8f","clusterBkg":"#121314","clusterBorder":"#333333","titleColor":"#cccccc","edgeLabelBackground":"#121314"}}}%%
flowchart TD
  a["1. Session starts<br/>session-digest injects facts,<br/>the ledger is created"]
  b["2. Claude edits<br/>change-tracker: generation 1"]
  c["3. Claude runs tests<br/>evidence-recorder: result at generation 1"]
  d["4. Claude edits again<br/>generation 2, the old pass no longer counts"]
  e["5. Claude stops<br/>stop-gate: no pass at generation 2"]
  f["6. Claude verifies<br/>pass at generation 2"]
  g(["verified"])
  a --> b --> c --> d --> e
  e -- "advise or block" --> f --> g
```

## Coding conventions

- Hooks never throw and print only documented JSON. The guard never returns `allow`.
- Programs are started with argument lists, never through a shell.
- Look at the tree (slow, runs git) before taking the ledger lock, never inside it.
- Compare paths with `relativeInside` and `samePlace`, never as text.
- Errors are one line starting with a `CN_` code.
- TypeScript is erasable (no enums or parameter properties); relative imports end in `.ts`.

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
[the decision log up to Stage 3.1](archive/architecture/TECHNICAL_DECISIONS.md). **New decisions go here.**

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

Decided after Stage 4 (2026-12-23; [design](specs/2026-12-23-orchestration-enforcement.md)):

| ID | Decision | Why |
|---|---|---|
| OE-1 | the CLI compares files itself instead of trusting a worker's report | unreported edits, and results of earlier attempts, passed as finished work |
| OE-2 | from level 3 only a review counts, by someone who isn't the author under any name | other spellings, other kinds of verdict and a lower level went around it |
| OE-3 | `verdict check` needs a review of the whole change | one task's approval let the rest through |
| OE-4 | contracts with gaps, and plans that can't be read, are refused | dependencies were lost silently, and workers had to guess |
| OE-5 | `task integrate` copies files; no merge, no patches | workers may not commit, so merging their branches brought nothing; patches as text can damage files |
| OE-6 | the CLI bundle may be 180 KB, hooks stay at 150 KB (replaced by CL-1) | the CLI is started by skills, not at every tool call |

Integrations (2026-12-23; [design](specs/2026-12-23-integrations.md)):

| ID | Decision | Why |
|---|---|---|
| IN-1 | Context7 and Playwright are used if the user has them; a registry file per integration | mandatory servers would bring network access and downloads to everyone |
| IN-2 | one browser agent, no new skills | journeys, sizes and accessibility need the same tools and rights; the skill list is full |
| IN-3 | browser steps are recorded, but never make code "verified" | Playwright counts an error page as opened; only a test can be run again by anyone |
| IN-4 | the agent gets the server's tools minus a list, not a list of allowed ones | the list of agents, with their tools, is part of every session; two spellings of twenty tools would cost hundreds of tokens each time |
| IN-5 | the guard asks before a page outside this computer; only the user can name exceptions | Playwright's own origin lists aren't a security boundary |
| IN-6 | the index shows an agent's rights instead of its tools | shorter and clearer; it stays within 2,000 tokens |
| IN-7 | a hook tells the user about planted text | Claude never followed it in live runs, but often didn't mention it, and a line in the digest didn't change that |

Leaner (2026-12-23; [evidence and steps](specs/2026-12-23-leaner-codeneym.md)):

| ID | Decision | Why |
|---|---|---|
| LC-1 | only `debug` and `audit` start by themselves | `debug` has a measured effect; `audit` guards subjects where a mistake is expensive. The others showed none and cost 30% to 56% more |
| LC-2 | the digest no longer explains routing and tracks; it lets Claude suggest `orchestrate` in one line | the user decides when the process is worth it |
| LC-3 | the switch stays, although it misses its cost target: 27% above plain Claude instead of 15% | the same results as before for 13% less; plain Claude failed 3 of the 20 scenarios |
| LC-4 | the eight agents and the principles stay ([the trim](specs/2026-12-23-trim.md) was put aside) | merging agents would save about 1% and could weaken the security review; principles cost nothing until they are read |

Evidence (2026-12-27):

| ID | Decision | Why |
|---|---|---|
| EV-1 | linters, formatters and type checkers alone don't make code verified, unless the project or the task names only them | a lint pass hid tests that had failed before the last edit |
| EV-2 | a check proves the code it started with; the start comes from `duration_ms` | an edit by a parallel agent during a test run counted as tested. A hook before every command would cost a process each time |
| EV-3 | a passing test command doesn't count if a flag skips the tests or the output says none ran | `mvn -DskipTests verify` counted as tested |
| EV-4 | workspace names are part of a check's name | a pass in one workspace would settle a failure in another |
| EV-5 | `stopGate.waivers: "ask"` makes Claude Code ask you before a waiver; the default stays `record` | with `enforce`, Claude could waive its own checks. Asking is for teams that choose it |

Guard (2026-12-28):

| ID | Decision | Why |
|---|---|---|
| GU-1 | rules for programs that change something outside the working tree are one table (`service-rules.ts`) | a new command is one line |
| GU-2 | only deletes, publishing and what can't be taken back ask; `terraform apply`, `kubectl apply` and `docker compose down` don't | a guard that asks too often gets switched off |
| GU-3 | the user can switch rules off by name; a project can't, and a project's `deny` overrules it | people who deploy all day would otherwise remove the whole guard |
| GU-4 | `git restore` and `git checkout` of files ask only if something would be lost | the guard can see that with one `git diff` |
| GU-5 | a password in a database address counts only for a host on the internet | the write rule blocks by default, and local databases have throwaway passwords |

Command line (2026-12-28):

| ID | Decision | Why |
|---|---|---|
| CL-1 | the CLI is three files, and the 150 KB limit applies to each file again | it had reached 179.3 of 180 KB. Minifying would have saved more, but then nobody could read what is installed |

Evidence and orchestration, continued (2026-12-28):

| ID | Decision | Why |
|---|---|---|
| EV-6 | a check before a commit or pull request: a note with `advise`, a question with `enforce` | the note at the end came after the commit |
| EV-7 | areas (`verify.areas`): a result holds until its own folder is edited again | in a repository with many packages, running everything after each edit isn't practical |
| EV-8 | `check` and unknown scripts are never guessed: `config detect` only suggests, the user decides | a wrong list would make unverified code look verified |
| EV-9 | the status line is a setting the user adds; a start file in the data folder keeps its path stable | plugins can't set it, and the plugin's own folder changes with each version |
| OE-7 | an approval by one of codeneym's agents counts only if a hook saw that agent finish; what can't be known is called unconfirmed, not refused | `--by codeneym:reviewer` was taken on trust. Refusing the unknown would block people, and lenses of the workflow |
| OE-8 | an armed autopilot run stops when files outside its scope changed, by whatever tool; it can't push, or commit if its contract says so | the scope was only an instruction |
| OE-9 | review lenses run as the reading agents, with a fallback that is named | they were only told not to change files |
| CL-2 | `src/cli/orchestration.ts` is a folder of files | 1,560 lines in one file |

A finished run, continued (2026-12-28):

| ID | Decision | Why |
|---|---|---|
| EV-10 | the files each check ran on are kept as hashes in the session ledger | nothing is written into the user's repository, and the ledger already has a lock and a schema. A git stash or tree per check would write into the repository |
| EV-11 | a check whose result can't be read is kept as not known, for `run check` only | ignoring it let a failing piped run leave an earlier pass standing; blocking on it elsewhere would nag about ordinary commands |
| OE-10 | the newest VERIFIED record of a file decides whether a task is current | it also covers files that several tasks share, and is one comparison |
| OE-11 | closing and the end of a phase ask the same conditions as `run check`; older runs close as before | "done" was only an instruction, and older runs don't have on record what the conditions ask |

## History

Research, designs, reports and the earlier documentation are kept in [the archive](archive/README.md).
