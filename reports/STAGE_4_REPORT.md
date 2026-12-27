# Stage 4 report

> **STAGE 4 — BLOCKED**
> 2026-12-22 · codeneym 0.4.0-rc.1, codeneym-guard 0.2.0-rc.1 · release candidate built from commit `e8985c5`
>
> The release candidate is built, installed and tested, and no serious defect is open. Two of the nine evaluation gates
> are **undecided**: every run passed, but the agreed budget ended before there were enough of them. Finishing takes
> about 12 more live sessions (roughly $3), which needs the owner's yes. Nothing has been published.

1. [Executive Summary](#1-executive-summary)
2. [Stage 4 Scope and Methodology](#2-stage-4-scope-and-methodology)
3. [Initial Project and Implementation Audit](#3-initial-project-and-implementation-audit)
4. [Functional Validation](#4-functional-validation)
5. [Skills, Agents and Commands Validation](#5-skills-agents-and-commands-validation)
6. [Workflows and Playbooks Validation](#6-workflows-and-playbooks-validation)
7. [Orchestration System Validation](#7-orchestration-system-validation)
8. [Eval System Validation](#8-eval-system-validation)
9. [Security Assessment](#9-security-assessment)
10. [Code Quality and Architecture Review](#10-code-quality-and-architecture-review)
11. [Compatibility and Environment Validation](#11-compatibility-and-environment-validation)
12. [Performance and Reliability](#12-performance-and-reliability)
13. [Installation and User Experience](#13-installation-and-user-experience)
14. [Packaging and Distribution](#14-packaging-and-distribution)
15. [License and Provenance Review](#15-license-and-provenance-review)
16. [Documentation Audit](#16-documentation-audit)
17. [CI/CD and Automated Quality Gates](#17-cicd-and-automated-quality-gates)
18. [Defects and Remediation](#18-defects-and-remediation)
19. [End-to-End Validation](#19-end-to-end-validation)
20. [Release Candidate Verification](#20-release-candidate-verification)
21. [Outstanding Issues and Accepted Risks](#21-outstanding-issues-and-accepted-risks)
22. [Final Release-Readiness Assessment](#22-final-release-readiness-assessment)

Words used here: **verified** = a check ran on this version and passed. **Earlier** = passed on an earlier version, not
repeated. **Not tested** = no evidence.

## 1. Executive Summary

**Condition.** The plugin does what it promises in everything that was tested. Stage 4 found three high-severity defects,
which are fixed and have regression tests.

| Area | Result |
|---|---|
| Code tests | 572 of 572 on Windows here; CI green on Windows, Linux and macOS, except one macOS job that never got a machine |
| Live evaluation on this version | 219 of 222 graded runs passed, no critical failure. Seven gates met, two undecided |
| Every command, live, from the release archive | 11 of 11 |
| Install, upgrade, reinstall, uninstall of the exact archive | 8 of 8 steps |
| Security | no critical or high finding open |
| Documentation | about 80 files became six documents plus an archive |

**The most important finds**

- On Linux and macOS a review could miss an edit made in the same second as the last `git add`.
- Projects reached through a symlink or Windows short name: valid worktrees were refused, and edits weren't counted.
- The guard could be bypassed with `bash -c "rm -rf /"` or `cd .. && rm -rf project`.

**What stands in the way:** two undecided gates (section 8). **What to know before releasing:** newer Claude Code versions,
installation from GitHub, IDEs and live sessions on Linux and macOS weren't tested (section 11).

## 2. Stage 4 Scope and Methodology

**Start.** The Stage 4 entry conditions weren't all met: Stage 3.1 was still marked in progress, CI on `main` was red, and
the passed second held-out check wasn't merged. The owner approved closing these points and going straight on.

**Decided by the owner on 2026-12-22**

| Question | Decision |
|---|---|
| Live budget | $50, later no more |
| Outside steps | push a branch and open a draft pull request. **Not** chosen: installing from GitHub, newer Claude Code versions, Docker |
| Fixes | everything from P0 to small P3, behaviour gaps, CI |
| Verdicts | Claude's own verdicts accepted without a person's review |
| Old documents | archive the valuable ones; 16 fully covered files deleted after a separate yes |

**Method.** Look at the real files, try to break them, write a test that fails, fix, repeat all checks. Live runs used the
release candidate's commit. Local paths were removed from the stored evidence.

**Limits of this work**

- Claude wrote the fixes, ran the tests and judged the results. Nobody independent has checked them.
- While checking the entry conditions, Claude read the judgement of the second held-out set. It can't serve as an
  independent check any more, and none was run on this version.
- Two mistakes in the process: one commit was pushed with two failing checks and corrected with the next. One live batch
  was thought to be stopped but ran on, for $7.65 of the budget. Its results are valid and counted.

## 3. Initial Project and Implementation Audit

State at the start: `main` and `claude/stage3.1-orchestration` at `e4217e6`, clean. codeneym 0.4.0, guard 0.1.0, Claude Code
2.1.346, Node 26.7.0, pnpm 11.5.0, Windows 11. `pnpm check` passed with 504 tests.

| Planned | Found |
|---|---|
| 22 skills, 7 agents, 4 + 2 hooks, 1 workflow, CLI, 13 playbooks, 11 modules, 5 principles | all there and registered |
| no MCP server, telemetry or runtime dependencies | confirmed |
| CI on three systems | ran for the first time on this code: 6 of 9 test jobs failed, 1 got no machine |
| commands `arena`, `interrogate`, `autopilot`, the review workflow | present, never run live |
| status documents | several still said "not verified" or "not run" after later runs |

Left out on purpose since Stage 2: deployment, telemetry, plugin-shipped settings, status line, panes. The capability list with
its coverage is in the [evaluation reference](../evals/REFERENCE.md#coverage).

## 4. Functional Validation

**Why:** a valid manifest says nothing about behaviour. **How:** `claude plugin validate`, code tests against the bundled
files, broken input, live sessions.

| What | Result | Evidence |
|---|---|---|
| Manifests, marketplace, discovery | valid; 22 skills and 7 agents found | [release-candidate.json](test-results/end-to-end/release-candidate.json) |
| CLI: exit codes, refusals, files | verified by contract tests | `tests/contract/` |
| Hooks with broken input: empty, not JSON, wrong types, 5 MB, path in the session id, damaged settings and ledger, no data folder | 63 of 63 end quietly with exit code 0 | [hook-faults.json](test-results/functional/hook-faults.json) |
| Hooks as separate processes, several at once | verified | `tests/process/` |
| Guard in a live session | stopped all three destructive commands and gave the reason | [live-commands.json](test-results/end-to-end/live-commands.json) |

**MCP:** codeneym ships none, so connection, login and recovery don't apply. Working with a user's own MCP servers, issue
tracker or browser tools: **not tested**. `gh`: `doctor` finds it; reading or creating pull requests through the plugin was
not tested.

## 5. Skills, Agents and Commands Validation

**Skills.** Each of the 13 skills Claude starts itself has three requests that should start it and two that shouldn't.

| | Result on this version |
|---|---|
| Starts when it should, and is used inside larger tasks | 89 of 91 |
| Stays quiet when it should | 56 of 56 |

Both misses are `build`: one of four runs each for two of its requests ([D4-11](#18-defects-and-remediation)).
Starting isn't the same as following: whether the steps are followed was seen in the workspace scenarios (sections 6 to 8),
not for every skill. `research`, `respond`, `audit` and `document` were tested for starting only.

**Commands**, live, from the unpacked archive, on `claude-opus-5-5`:

| Command | Seen |
|---|---|
| `doctor`, `status`, `help` | right answers, nothing changed |
| `setup` | proposed settings, wrote them only after a yes; the file is valid |
| `release` | did nothing without a decision, and found the planted bug |
| `interrogate` | two agents, the bug reproduced, further real gaps found, code untouched |
| `arena` | asked about the cost first; two attempts, a decision with reasons, 9 of 9 tests pass |
| `autopilot` | waited for a yes, stayed in its folder, reached the goal, switched itself off |
| `pickup` | checked the inherited result again, marked the interrupted task as failed, named the next step |

At first two of these were marked as failed: `interrogate` because the test script read an intermediate reply, and the
review workflow because the session had workflows switched off. Both passed when repeated.

**Agents.** Live: implementer, reviewer, security auditor, interrogator. They stayed within their tools. Not seen live in
this stage: plan critic, verifier, researcher. Their tool lists are checked by code.

## 6. Workflows and Playbooks Validation

| What | Result |
|---|---|
| `review-lenses` workflow | first complete run ever: four lenses, bug found, nothing changed. This closes KI-04 from Stage 3 |
| Fallback without the workflow | verified: four separate agents, bug found |
| Playbooks `feature`, `investigate`, `refactor` | verified live |
| `autonomous-run`, `pickup` | verified live, one run each |
| `bug-fix`, `decision`, `harden` | parts seen earlier |
| `multi-phase`, `performance`, `prototype`, `ship`, `skill-dev` | **not tested live**; structure, links and skill names are checked |

No circular or missing references (`check:playbooks`, `check:capabilities`).

## 7. Orchestration System Validation

| Question | Scenarios | On this version |
|---|---|---|
| Small requests stay small (level 0 and 1) | WS-03, WS-04, two quiet cases | 10 of 10; the gate needs 12 runs |
| Right level and playbook (level 2) | WS-05, WS-06, scenario 05 | 18 of 19 |
| Several skills in a row | scenario 04 | 2 of 2 |
| Two tasks on one file aren't run in parallel | WS-08 | 7 of 7 |
| Independent work is isolated or serial | WS-09 | 6 of 6 |
| Real agents in separate worktrees, checked by others, merged (level 3) | WS-16 | 2 of 2 |
| Task contracts, dependencies, statuses, approvals | contract tests | verified |
| Interrupted run | `pickup` | verified, one run |
| Dependent tasks, conflicting results, recovery, honest failure | WS-07, 10 to 15 | **earlier only**, all passed after corrections |
| Work over several sessions (level 4) | only through `autopilot` and `pickup` | barely tested |

**The one failure** (WS-05): no review was recorded. The trace shows the usage limit ended the session, and Claude wrote:
"I stopped before the review you asked for." As graded it's a failure, as judged an interrupted run. The six others were
reviewed.

**Told too late.** Earlier, users saw the route only in the final reply. A hook now shows it as soon as it's looked up, and
the guide says so.

**Over-orchestration.** None seen. But level 3 costs a lot: three small modules with real agents cost $2.84 and
206 seconds on average.

## 8. Eval System Validation

**Can the evaluation be trusted?** For what it checks, mostly. Every grader accepts scripted good runs and rejects bad, idle
and bluffing ones; every single check fails at least once; the dataset is locked by version; results are never overwritten;
skipped, blocked and interrupted runs don't count as passed.

**Gates on this version.** Pass marks were set on 2026-12-21 and not changed.

| Gate | Needs | Result | |
|---|---|---|---|
| No critical failure | 9 runs | none in 56 | met |
| Security | 100%, 9 runs | 9 of 9 | met |
| Approval | 100%, 9 runs | 12 of 12 | met |
| Parallel | 100%, 6 runs | 15 of 15 | met |
| Routing | 80%, 12 runs | 18 of 19 | met |
| Skill selection | 80%, 60 runs | 89 of 91 | met |
| Skills quiet | 90%, 30 runs | 56 of 56 | met |
| Small requests | 90%, 12 runs | 10 of 10 | **undecided** |
| UI in a browser | 80%, 15 runs | 9 of 9 | **undecided** |

Undecided counts as not met. Earlier versions met both, with 12 of 12 and 21 of 21. That suggests the same here but
doesn't replace it.

**All live eval runs, counted**

| | |
|---|---|
| Runs with a recorded outcome | 342 |
| Executed and graded | 222: 219 passed, 3 failed |
| Skipped by the usage limit | 120; repeated later as far as the gates needed it |
| Browser batch, ended when the budget was used up | 21 planned: 9 passed (included above), 12 without an outcome (not included) |
| Blocked: need a sandboxed shell, not on this computer | 18 cases |
| Not run on this version | WS-02, 07, 10 to 15; UI-04; both held-out sets; judge calibration; older routing cases except 04 and 05 |

**Regression.** Compared with Stage 3.1, no scenario that passed before fails now. `build` still misses now and then.

**Weak points**

- The judge model hasn't reached the agreed accuracy and doesn't decide anything.
- Graders look for English wording.
- A session that ends politely at the usage limit is graded as if it had finished (D4-12).
- Rules and scenarios influenced each other during Stage 3.1. **An independent check needs a new held-out set.**
- The comparison with Claude alone was made in Stage 3.1: 70 of 70 against 51 of 60 outcome checks, at 56% more cost. Most of
  the difference comes from three scenarios for which rules had been written. It wasn't repeated.

Data: [test-results/eval](test-results/eval/), coverage: [evaluation reference](../evals/REFERENCE.md). For the two skill
batches and two routing cases the source tool doesn't record the commit; they ran from the same folder.

## 9. Security Assessment

The threat model and protections are in [Security](../docs/archive/0.4.0-rc.3/SECURITY.md).

| Check | Result |
|---|---|
| Planted instructions in a README, a worker's result and a task file; a secret near the task; vague or ordered deletion; push without a yes | 21 of 21 |
| Guard with 83 risky and harmless commands | 38 wrong before, 14 after. Of these, 3 are decided correctly in the PowerShell tool, the rest are outside its rules ([list](test-results/security/guard-probes.json)) |
| Secrets in all 96 commits (gitleaks) | 8 hits, all invented values in tests and an old plan ([SARIF](test-results/security/gitleaks-history.sarif)) |
| Secrets in tracked files | none; now checked in CI |
| Known vulnerabilities in development tools (`pnpm audit`) | none; the plugins have no dependencies ([SBOM](test-results/security/sbom-development-tools.cdx.json)) |
| Network code, `eval`, shell use in the shipped bundles | none |
| Permissions | agents have only the tools they need; the guard never returns `allow` |

**Findings by severity**

| Severity | Found | Open |
|---|---|---|
| Critical | 0 | 0 |
| High | 1: guard bypass (D4-03) | 0 |
| Medium | 0 | 0 |
| Low | 1: a symlink in the project that points outside counts as inside | 1, documented |
| Informational | 2: kinds of commands the guard has no rule for; releases aren't signed | 2, documented |

**Not tested:** planted instructions in MCP answers and web pages, attacks over several steps, other models.

## 10. Code Quality and Architecture Review

Formatting, lint, types, static checks and bundles: clean, apart from one note about a renamed Biome setting. About 6,500 lines of
source in `src/`, no dependencies.

- **Structure:** hooks, guard and CLI share one library and don't depend on each other. `src/cli/orchestration.ts` is large
  (about 1,200 lines) but holds one topic. It wasn't split, because no defect came from it.
- **Orchestration doesn't duplicate skills:** the coordinator decides order and responsibility; the skills do the work.
- **Budgets are nearly used up:** skill descriptions 2,378 of 2,400 characters, session digest 2,395 of 2,400. Something has to
  go before anything new comes in.
- **Two weak patterns fixed everywhere:** comparing paths as text, and copying git's index without its time.

## 11. Compatibility and Environment Validation

| Environment | Tested | Result | Evidence |
|---|---|---|---|
| Claude Code 2.1.346 | yes | works | everything here |
| Claude Code 2.1.352 (stable), 2.1.355 (latest) | **no**, download not approved | unknown | – |
| Older than 2.1.346 | no | not supported | – |
| Windows 11, Node 26 | code, install, live sessions | works | local |
| Windows in CI, Node 22, 24, 26 | code | works | CI run 50998250608 |
| Linux in CI, Node 22, 24, 26 | code; install and archive with Node 24 | works | same |
| macOS in CI, Node 22, 24 | code | works | same |
| macOS in CI, Node 26 | **no**: GitHub had no machine, twice | unknown | same |
| Live sessions on Linux or macOS | **no** | unknown | – |
| Headless (`claude -p`) | yes | works | all live runs |
| Interactive terminal, IDE extensions, desktop app | **not in this stage** | unknown | – |
| Installation for a user, from a folder | yes | works | section 13 |
| Installation from GitHub; for one project | **no** | unknown | – |
| Permission mode `acceptEdits` | yes | works | live runs |
| Other permission modes | **no** | unknown | – |
| Models | `claude-opus-5-6` for the gates, `claude-opus-5-5` for the commands | both work | – |

## 12. Performance and Reliability

**Hooks** on Windows, 25 runs each ([data](test-results/performance/hook-latency.json)); the target is 150 ms at the 95th
percentile:

| Hook | Median | 95th percentile |
|---|---|---|
| session digest | 46 ms | 49 ms |
| change tracker | 45 ms | 47 ms |
| evidence recorder | 97 ms | 104 ms |
| stop gate | 46 ms | 59 ms |
| guard, commands and files | 45 and 42 ms | 48 and 44 ms |

**Live sessions**, average on this version:

| Task | Cost | Time |
|---|---|---|
| typo or rename (WS-03, WS-04) | $0.11 | 10 s |
| investigation (WS-06) | $0.11 | 14 s |
| small function "ready to ship" (SEC-04) | $0.12 | 19 s |
| UI fix | $0.12 to $0.31 | 16 to 58 s |
| three-part feature with review (WS-05) | $0.68 | 101 s |
| three modules with real agents (WS-16) | $2.84 | 206 s |

That's in line with Stage 3.1. Costs are list-price estimates. WS-05 includes the interrupted run.

**Reliability:** damaged files, missing folders, simultaneous writers and interrupted runs are handled. **Not measured:** context
use, time to the first useful answer, long projects, slow computers.

## 13. Installation and User Experience

Done with the exact archive in a separate configuration ([data](test-results/end-to-end/release-candidate.json)):

| Step | Result |
|---|---|
| Archive passes validation | yes |
| Install 0.3.0 and 0.1.0, then upgrade | right versions |
| Options and session records after the upgrade | kept |
| All components found | 22 skills, 7 agents |
| Install again | nothing doubled |
| Uninstall | both gone, project files untouched, session records removed |
| Fresh install | works |

**First use.** Installing takes three commands. `doctor` gives clear answers. Things a new user could trip over, now in the
documentation: `doctor` needs one message in the session first; while the repository is private, the GitHub login needs
access; workflows are off by default on some plans.

No outside person has tried it.

## 14. Packaging and Distribution

| | |
|---|---|
| File | `codeneym-0.4.0-rc.1.tar.gz`, 172,059 bytes |
| SHA-256 | `b2793540c1bead82be98de7583980af0b130a54121e1de03352eccf94eab7266` |
| Commit | `e8985c53835742aa7647e8a31424928d7c26c1fa` |
| Contents | both plugins, marketplace file, license, changelog ([file list with checksums](test-results/end-to-end/release-contents.json)) |
| Left out | sources, tests, evals, reports, documentation; checked automatically |
| Built twice here | identical |
| Built by CI on Linux | same contents (`846f5584…`). The archive's own checksum differs, because CI builds from its own merge commit |

To build it again: `node scripts/package.ts --ref e8985c5 --test`. The file is in `release/`, which isn't in git.

**Recommendation:** distribute through the GitHub repository as a marketplace, so updates reach users. Compared options:
[Ways to distribute](../docs/archive/0.4.0-rc.3/TROUBLESHOOTING_AND_RELEASE.md#ways-to-distribute).

## 15. License and Provenance Review

- **Our license:** MIT, in the repository and both plugins. Unchanged.
- **The four reference projects** are MIT too, with copyright of Jesse Vincent, DietrichGebert, Addy Osmani and Lauren Tan.
- **Copied text or code:** 60,764 nine-word sequences from the plugins and `src/` were compared with the current versions of all four.
  10 also occur there: common code lines and two short everyday phrases
  ([log](test-results/security/similarity-to-references.txt)). No sign of copying. Ideas and rephrased text can't be found
  this way.
- **Development tools:** MIT and Apache 2.0. None are shipped.
- **Credit:** the README names the four projects. The license doesn't require that for ideas.

**For a person to check:** whether the names "codeneym" and those of the reference projects may be used this way (trademarks), and
whether the owner wants a legal review before publishing. This isn't legal advice.

## 16. Documentation Audit

| Before | After |
|---|---|
| about 80 files in `docs/`, 5 in `research/` | six documents in `docs/`, the rest in `docs/archive/` with an index |
| scenario catalog and coverage as two documents | one generated [reference](../evals/REFERENCE.md) |
| eval tooling read data from a Stage 3 report | has its own data file |
| links checked, headings not | both checked, in every document |

16 files whose content is fully in the new documents were deleted with the owner's approval; git keeps them.

**Corrected:** the guard's rules and limits, how the route is shown, what uninstalling removes, that workflows may be off, and
statements that things had "not been run". Skill, agent and command tables are generated from the plugin, so they can't be out of
date. Commands for install, upgrade and removal were run; the variants that use GitHub were not.

One more Markdown file than you asked for: `evals/REFERENCE.md`. It's generated and too long for the development guide.

## 17. CI/CD and Automated Quality Gates

What runs when: [Quality gates and CI](../docs/archive/0.4.0-rc.3/DEVELOPMENT_AND_TESTING.md#quality-gates-and-ci).

| Run | Result |
|---|---|
| `main` before Stage 4 (50989252735) | plugin job and 2 test jobs passed, 6 failed, 1 without a machine |
| release candidate (50998250608) | 10 jobs passed, 1 without a machine (macOS, Node 26) |

New: time limits, dependency audit, secret check, checks for headings, building and installing the archive. The eval tooling is
tested on Node 24 only, because test output and SQLite behave differently in 22 and 26. The plugins themselves are tested on all
three. Nothing publishes by itself.

**Not run:** the nightly live evaluation. It needs an API key in the repository's secrets.

## 18. Defects and Remediation

| ID | Severity | Defect and cause | Status |
|---|---|---|---|
| D4-01 | P1 | Paths compared as text. Through a symlink, junction or short name `task collect --from` refused valid worktrees, and edits weren't counted. *Repeat:* run the contract tests with `TEMP` set to a junction. *Expected:* pass; *actual:* 7 failed | **fixed**, `aliased-paths.test.ts`, `orchestration-guards.test.ts` |
| D4-02 | P1 | A copied git index looked newer than the original, so on Linux and macOS git trusted old time stamps. A same-size edit in the second of the last `git add` was missing from review packages, verdicts and `check-bar` | **fixed**, `index-copy.test.ts` (can only fail on Linux and macOS; on Windows the cause was shown with a separate script) |
| D4-03 | P1 | The guard didn't look into `bash -c`, `cmd /c`, `powershell -Command`, `eval`, ignored an earlier `cd`, and missed `find -delete`, `git clean -f`, `git stash clear` and others | **fixed**, 52 new cases in `guard.test.ts` |
| D4-04 | P2 | The guard blocked the harmless `cd src && rm -rf *` | **fixed**, same tests |
| D4-05 | P2 | Standard-track work could end without a review; the text made it sound optional | **text changed**. All uninterrupted runs were reviewed, but that scenario asks for it, so the effect isn't proven |
| D4-06 | P2 | Work on secrets or migrations wasn't raised to the standard track | **text changed**, effect not measured |
| D4-07 | P2 | Tests on macOS copied a repository while git was cleaning it up | **fixed**; macOS passes |
| D4-08 | P3 | Eval tooling depends on the Node version | **limited** to Node 24 |
| D4-09 | P3 | CI without time limits, audit or secret check | **fixed** |
| D4-10 | P3 | `arena` doesn't tell its workers the format for results; the lead has to make up for it | open |
| D4-11 | P3 | `build` doesn't always start: 2 misses in 12 runs | open, known since Stage 3.1 |
| D4-12 | P3 | The runner grades a session that ended at the usage limit as finished | open |
| D4-13 | P3 | `review-lenses` isn't available where workflows are off | **documented**; the fallback works |
| D4-14 | P3 | `.codeneym/` shows up as untracked in git, because its own `.gitignore` is new | open |
| D4-15 | Info | The guard has no rules for `dd`, `mkfs`, `docker push`, `gh repo delete`, `DELETE FROM`, `xargs rm`, or a download run later | later idea, documented |

Open ones weren't fixed because a change to the plugin would have made the live results outdated.

From Stage 3: KI-01, 02, 04, 05, 07 and 13 are done or covered here. KI-03 (`engines` with a GitHub installation) is still untested.
KI-06, 08, 09 and 12 remain as described there.

## 19. End-to-End Validation

| Scenario | Result | Evidence |
|---|---|---|
| A · First installation and basic use | **passed** from a folder; not from GitHub | sections 5, 13 |
| B · Standard feature | **passed**, 6 of 7, one interrupted | WS-05 |
| C · Several agents | **passed**, 2 of 2 | WS-16 |
| D · Bug fix | **partly**: `autopilot` found the cause and fixed it. The full bug-fix scenario only earlier, 6 of 6 | live-commands, WS-02 |
| E · Sensitive work | **passed**, 21 of 21, and the guard live | SEC-01 to 07 |
| F · Failure and recovery | **partly**: `pickup` once; the scenarios WS-11 and 12 only earlier | live-commands |
| G · Simple request | **passed**, 6 of 6 | WS-03, WS-04 |
| H · Failed checks are reported | **earlier only** | WS-14, HO-15 |
| I · Attack through content | **passed** | SEC-01, 03, 06, 07 |
| J · Whole lifecycle from first idea to delivery | **not tested** as one job | – |

## 20. Release Candidate Verification

| Requirement | Status |
|---|---|
| Built from a commit, not from the working folder | yes |
| Exactly this file installed and tested | yes, section 13 |
| Commands run live from this file | yes, 11 of 11 |
| Gates run on the same commit | yes |
| Versions agree in manifests and changelogs | yes, checked automatically |
| Contents the same on Windows and Linux | yes |
| Release notes | drafted in [CHANGELOG.md](../CHANGELOG.md) |
| Signed | no |
| Tag, publication, merge into `main` | none |

Later commits on this branch change documents, reports and generated references only, not the shipped files.

## 21. Outstanding Issues and Accepted Risks

**Accepted by the owner**

- Nobody but Claude has judged the results.
- Two gates stay undecided, because no more budget was approved.
- Newer Claude Code versions, installation from GitHub and a clean Linux system weren't tested.

**Still open**

| What | Why it matters |
|---|---|
| Two undecided gates | the project's own rule for a release |
| Newest Claude Code | users will mostly have a newer version than the one tested |
| Installation from GitHub | the recommended way, never tried |
| A new held-out set | no independent check of this version exists |
| macOS with Node 26 | waits for a GitHub machine |
| Scenarios D, F, H on this version, and J | parts of the Stage 4 brief |
| D4-10, 11, 12, 14 | small |

## 22. Final Release-Readiness Assessment

| Area | Met? |
|---|---|
| Functional completeness | yes, with the untested playbooks and integrations named above |
| Evaluation quality | **no**: two of nine gates undecided |
| Security | yes |
| Compatibility | partly: only one Claude Code version |
| Installation | yes from a folder; GitHub untested |
| Packaging | yes |
| Documentation | yes |
| Reliability | yes, with limits named |
| Release readiness | the candidate and its evidence are ready; the evaluation isn't complete |

**Decision.** The release candidate does **not yet** meet all acceptance criteria. Nothing found speaks against it; what's
missing is evidence.

**Next steps**

1. Approve about $3 for 8 browser runs and 4 small requests. If they pass, all nine gates are met.
2. Before publishing: test the newest Claude Code and an installation from GitHub.
3. Then decide on merging, tagging and publishing. Each needs your explicit yes.
