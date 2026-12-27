# Troubleshooting and release

> **Archived record, kept as written** (0.4.0-rc.3; only link targets were adjusted). Current: [documentation](../../15-troubleshooting.md).

- [Troubleshooting](#troubleshooting)
- [Compatibility](#compatibility)
- [Update, reinstall, remove](#update-reinstall-remove)
- [Versions](#versions)
- [Preparing a release](#preparing-a-release)
- [Ways to distribute](#ways-to-distribute)

## Troubleshooting

Start with `/codeneym:doctor`. For more detail switch on the **Debug log** option; `doctor` shows where the file is.

### Installation and settings

| Symptom | Likely cause | Fix |
|---|---|---|
| no `codeneym:` entries after `/` | not installed, switched off, or an old session | `claude plugin list`; start a new session |
| `doctor`: "no ledger for this session" | plugin added after the session began; hooks switched off (`disableAllHooks`, `allowManagedHooksOnly`); no Node; Desktop WSL session | new session; `node --version` must say 22 or higher; ask your administrator |
| "project config has N problem(s)" | invalid `.codeneym/config.json` | `/codeneym:doctor` lists them; the valid parts still apply |
| edits to documentation suddenly need a check | the project sets `evidence.ignore`, which replaces the defaults | add `**/*.md` and `docs/**` to the list |
| `status` shows another evidence level than you set | the project's floor is stricter, or no hook has run since you changed it | see `enforcement.floor`; `status` is right again after the next edit or check |
| old behaviour after an update | Claude Code still runs the old version | start a new session; `claude plugin list` shows the version |

### Skills, agents and commands

| Symptom | Likely cause | Fix |
|---|---|---|
| a skill doesn't start | only `debug` and `audit` start by themselves, and only if the request matches | type the command, for example `/codeneym:review` |
| `/loop /codeneym:orchestrate continue` doesn't continue the run | `/loop` can't start skills that wait for your command | use the `/loop` line that `/codeneym:autopilot` prints |
| too much process for a small change | the track or level was set too high | say "just do it quickly" |
| `/codeneym:arena` or `autopilot` refuses | switched off for the project | see `orchestration` in `.codeneym/config.json` |
| `/codeneym:review-lenses` isn't there | workflows are switched off in Claude Code | `/config`; or let `review` run the lenses one after another |
| an agent isn't found | plugin not loaded in this session | new session; `/agents` lists them |

### Hooks and evidence

| Symptom | Likely cause | Fix |
|---|---|---|
| "not verified" although tests passed | the command was piped, chained with `;` or `\|\|`, ran in the background, or isn't a known check | run it alone; add it to `verify.commands` |
| "failed and hasn't passed since" although another check passed | a failure stays open until the same check passes | run that check again |
| "not run yet on this code" | the project requires all its checks | run the ones that are named |
| the note comes back after formatting | the formatter changed files | run the checks again |
| Claude keeps being told to verify | level `enforce`, and nothing passed since the last edit | let it run the checks or record a waiver; it stops after 2 times per change |
| verified, but only the linter ran | by default one passing check is enough | set `verify.required` to `"all"` |
| hooks are slow | virus scanner checks Node each time | normally 45 to 105 ms; exclude Node if your rules allow |
| the guard asks about something harmless | a rule matched | agree, and report it |

### Orchestration and recovery

| Message | Meaning | Do |
|---|---|---|
| `CN_ROUTE_MISSING` | the list of playbooks was asked for without level, playbook or reason, or the playbook needs a higher level | give all three |
| `CN_TASK_UNVERIFIED` | no passing check since the last change, a check named in the contract hasn't run, or no session record | run the check directly, then set the status again |
| `CN_TASK_REVIEW_REQUIRED` | no valid review by someone else, or files changed after it | get a review of the current files |
| `CN_TASK_INVALID` with "placeholders" | the contract still has template text | fill it in, or delete an optional section |
| `CN_TASK_SCOPE` | files outside the task changed | `task scope`: accept them, or undo them and drop them |
| `CN_INTEGRATE_CONFLICT` | your working tree has its own changes to a file the worker changed | merge that file by hand, or hand the task out again |
| `CN_PLAN_MALFORMED` | the plan's `Files:` or `Depends on:` can't be read | write paths, and `Task 1, Task 2` or `none` |
| `CN_AUTONOMY_UNPROVEN` | autopilot said it's done, but a task is open or its check hasn't passed | it goes on until that is true or a limit is reached |
| `CN_RUN_UNFINISHED` | the run still has open tasks | finish or defer them, or close it with `--reason` |
| `CN_RUN_HANDOFF` | the current playbook doesn't lead to that one | give `--reason` if it's meant |
| `CN_TASK_DEPENDENCIES` | a task it needs isn't VERIFIED | finish that one first |
| `CN_TASK_OVERLAP` | two tasks would change the same files, or one lists none | run them one after the other |
| `CN_TASK_SERIAL` | parallel work isn't allowed yet, or the project's limit is reached | needs a throughput checkpoint and worktrees |
| `CN_TASK_ATTEMPTS` | three attempts used | decide yourself: split the task or change the plan |
| `CN_RESULT_MISSING` | the worker wrote no result, or wrote it in its worktree | `task collect --from <worktree>` |
| "is not a worktree of this repository" | wrong path | `git worktree list` shows the right ones |
| `CN_VERDICT_STALE` | the code changed after the approval | review the change again |
| `CN_BAR_LOWERED` | a test was skipped or deleted, or a warning silenced | undo it, or say why it's right |
| `CN_LEDGER_SESSION_UNKNOWN` | the CLI doesn't know the session | pass `--session <id>` |
| `CN_LEDGER_LOCKED` | another process holds the file | try again; a lock older than 30 seconds is taken over |
| parallel workers don't see your latest commits | worktrees start from the default branch | set `worktree.baseRef` to `"head"` in Claude Code, or work serially |

Interrupted? A new session shows the open work; `/codeneym:pickup` checks it and goes on. To give up a run, delete its
folder in `.codeneym/run/`, or mark it with `workspace update --work <id> --status abandoned`.

### Reviews and integrations

| Symptom | Likely cause | Fix |
|---|---|---|
| `review-package` ends with 1 | nothing changed in the range | check `--base`; leave out `--head` to include uncommitted work |
| `review-package` ends with 3 | the reference doesn't exist | `git fetch`, or use a commit id |
| "diff truncated" | the change is larger than 400,000 characters | review it in parts with `--paths` |
| no pull request features | `gh` missing or not logged in | `gh auth login`, or paste the comments |
| UI marked as not checked | no browser tool in the session | look yourself, or switch on Playwright (`/plugin`) and start a new session |
| `doctor` says "configured", but Claude has no such tool | the server doesn't answer, or needs a login | `/mcp` shows its state |
| `integrations` says "there 2 times" | the same server comes from a plugin and from your own configuration | remove one, so that its tools aren't loaded twice |
| "used only before the latest edit; look again" | the page was tried before the code changed | try it again |
| the guard asks at every page of your test site | only pages on your computer are free | name the host in the guard's options |
| an MCP server doesn't respond | codeneym ships none; it's one of yours | `/mcp` in Claude Code |

## Compatibility

As of the Stage 4 report of 2026-12-22, with what was tested for 0.4.0-rc.3 on 2026-12-23:

| | Status |
|---|---|
| Claude Code 2.1.346 | tested |
| Claude Code 2.1.357 | installing, upgrading, removing and starting skills tested; no live sessions |
| newer versions | expected to work, **not tested** |
| older versions | not supported; from a local folder they only show a warning |
| Windows 11 | tested, including live sessions |
| Linux | code tests and installation in CI; no live sessions |
| macOS | code tests in CI; no installation test, no live sessions |
| Node 22, 24, 26 | tested; on macOS 22 and 24 |
| headless (`claude -p`) | tested |
| interactive terminal, IDE extensions, desktop app | expected to work, not tested systematically |
| installation from GitHub | tested on Windows |
| Desktop WSL sessions | plugins don't load |

Details and evidence: [Stage 4 report](../../../reports/STAGE_4_REPORT.md#11-compatibility-and-environment-validation).

## Update, reinstall, remove

**Update**

```text
/plugin marketplace update codeneym
/plugin update codeneym@codeneym
/plugin update codeneym-guard@codeneym
```

Then start a new session. Your options and session records stay.

**Reinstall:** run the install command again. Nothing is doubled.

**Remove**

```text
/plugin uninstall codeneym@codeneym
/plugin uninstall codeneym-guard@codeneym
```

This also removes the plugins' session records. Your projects aren't touched. If you no longer want them, delete
`.codeneym/` and, from full-track work, `docs/specs`, `docs/plans` and `docs/adr` yourself.

## Versions

Each plugin has its own version in `plugins/<plugin>/.claude-plugin/plugin.json` ([SemVer](https://semver.org)). Before
1.0, a new middle number may change behaviour. Candidates end in `-rc.N`. Tags look like `codeneym--v0.4.0`. A published
version is never changed: a fix gets a new number.

**Now:** codeneym 0.4.0-rc.3 and codeneym-guard 0.2.0-rc.2 are pre-releases on GitHub, the first published versions. The
[Stage 4 report](../../../reports/STAGE_4_REPORT.md#22-final-release-readiness-assessment) describes 0.4.0-rc.1 and what was
missing for a final release. The changes since then were compared live on 20 development scenarios
([result](../../specs/2026-12-23-leaner-codeneym.md#result-of-step-2)). Before the final 0.4.0, the nine gates and a new held-out set
still have to be run.

## Preparing a release

1. `pnpm install --frozen-lockfile`, `pnpm check`, and CI green on all systems.
2. Set the versions in both `plugin.json` files and write both changelogs. `engines.claude-code` names the lowest
   version really tested; `scripts/check-contract.ts` and both CI files name it too.
3. Commit. The archive is made from the commit, not from your folder.
4. `pnpm package --test` builds `release/codeneym-<version>.tar.gz`, `SHA256SUMS` and the file list, and installs,
   upgrades and removes exactly that file. Set `PREVIOUS` in `scripts/package.ts` to the last released versions; the
   upgrade is only tested if their tags exist here.
5. Run the live evals on that commit. All nine gates must be met, then a held-out set nobody has seen. The gates for routing and
   skill selection first need [updated cases](DEVELOPMENT_AND_TESTING.md#cases-that-need-an-update).
6. **Stop here and get the owner's yes.**
7. Merge, tag `<plugin>--v<version>`, push the tags, and attach the archive to a GitHub release if wanted.

Any later change to `plugins/`, `.claude-plugin/`, `LICENSE` or `CHANGELOG.md` changes the archive, so go back to step 3.

To check a download: `Get-FileHash codeneym-<version>.tar.gz` or `sha256sum -c SHA256SUMS`.

## Ways to distribute

| Way | For | Needs |
|---|---|---|
| this GitHub repository as marketplace (**recommended**) | everyone with access; updates come through `/plugin marketplace update` | public repository, or access for each user |
| private repository | a team | GitHub access for each member |
| release archive | computers without GitHub access | sending each update by hand |
| `extraKnownMarketplaces` in a project's `.claude/settings.json` | offering it to everyone who opens a project | the same access |
| Anthropic's official marketplace | reaching strangers | an application and a review by Anthropic |
