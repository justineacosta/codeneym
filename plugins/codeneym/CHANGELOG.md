# Changelog: codeneym

## 0.4.0-rc.4 (pre-release, 2026-12-29)

**Runs of `/codeneym:orchestrate` hold "done" to the code as it is now.** Runs started before this version keep working;
there the new rules only warn.

- A VERIFIED task whose files change is shown as stale, and tasks that depend on it wait. Verifying it again uses no attempt.
- New `run check`: one answer for each condition of a finished run (tasks, stale files, scope, worktrees, checks, review,
  audit, track, approval). What isn't known is `unknown`, never `pass`.
- Closing a run with an open condition is refused. With `--reason` it closes "with open points", which stay on record.
  A closed run says later whether its files are still the ones it was closed with.
- On the full track, a task starts only after your yes is on record (`run approve`; Claude Code asks you).
- A run with a risk such as auth or payments needs an audit by `codeneym:security-auditor`.
- A task whose result came from a worktree can't be VERIFIED before its changes are in your tree.
- BLOCKED tasks, and failures about permission, approval or security, wait for your decision.
- With several phases, each committed and passing phase gets a review of its own.
- A check whose result can't be read, such as `pnpm test | tail` or one in the background, shows as `unknown` in
  `run check` until the check runs again by itself.
- An option that only changes the output, such as `pytest -q` or `go test -v`, no longer narrows a run: a whole run
  settles such a failure.
- A check in a worktree no longer makes the main tree's passing result stale, and a heredoc with `it's` in it no longer
  hides the check after it.
- `pnpm test &` no longer counts as a pass, and on PowerShell a path ending in `\` no longer hides the next command.

"Verified" is harder to get, and more checks are recognised:

- **A linter or type checker alone no longer makes code verified.** The note says that no test has run. If your project has
  no tests, list its checks in `verify.commands` in `.codeneym/config.json`; then they are enough.
- An edit made while the tests ran, for example by a parallel agent, no longer counts as tested.
- Runs that skip the tests don't count, such as `mvn -DskipTests verify` or `cargo test --no-run`, nor do runs whose output says
  that no test ran.
- Recognised now: tests in a workspace (`pnpm -r test`, `pnpm --filter api test`, `npm -w api test`), `npm t`, turbo, nx,
  `uv run`, `poetry run` and similar, `timeout 60 …`, and the test commands of Django, Rails, Laravel, Swift, Flutter,
  Dart, Bazel, CMake, Zig, sbt, Xcode, Cypress and others.
- More kinds of keys are removed from session records, logs and review packages, such as GitLab, npm and OpenAI project keys.
- The helper CLI is three files instead of one, still readable. The command to start it is the same.
- **You hear about unverified code before it is committed**, or before a pull request is opened. With `enforce`, Claude Code asks you.
- New `ledger summary`: what ran on this code, as text for a pull request. `/codeneym:release` uses it.
- New `verify.areas`: folders with checks of their own, for repositories with several packages. A result holds until that folder is
  edited again.
- `/codeneym:setup` suggests the checks it finds in your project (`config detect`). New `explain --command "…"` says why a command
  counts or doesn't.
- The evidence state can be shown in the status line all the time; `/codeneym:setup` gives you the setting.
- An approval "by codeneym:reviewer" counts only if that agent really finished. Reviews that can't be confirmed are called that.
- Autopilot stops when files outside its scope change, and can't push. It commits only if its contract allows it.
- The lenses of a full review run as agents that can only read.
- `/codeneym:help` starts with the five commands to know.
- New setting `stopGate.waivers: "ask"`: Claude Code asks you before Claude waives a check. A new hook does this.

## 0.4.0-rc.3 (pre-release, 2026-12-23)

**Most skills now wait for you.** Only `debug` and `audit` start by themselves. For the other ways of working type a command,
such as `/codeneym:review`, `/codeneym:plan` or `/codeneym:orchestrate`; `/codeneym:help` lists them. For a large request Claude may
suggest `/codeneym:orchestrate` in one line. In our comparisons these procedures made no difference in
most tasks. The rules on asking before deleting or changing things outside the project stay in every session.

- Unattended autopilot: use the `/loop` line that `/codeneym:autopilot` prints. `/loop /codeneym:orchestrate continue` no longer works.

Works with Context7 and Playwright, if you have them. Both are optional, and nothing is installed for you:

- Library questions start from the installed version and use Context7's documentation for it; without Context7, official pages.
- New agent `codeneym:browser-tester` goes through a page step by step. A new hook records what was opened, done and
  checked. `ledger show` and `status` show it; it never counts as a passing check.
- You get a message when a page or Context7's documentation contains text aimed at AI agents, once per text. It finds common
  phrasings only.
- New CLI command `integrations`, and lines in `/codeneym:doctor`: what is configured, switched off or there twice, and which
  other plugins have similar skills.

Orchestration checks more itself, so VERIFIED is refused more often than before:

- `task collect` compares the files that really changed with the task, not only what the worker reports. Files outside
  the task need a decision with the new `task scope` before the task can be integrated or VERIFIED.
- New `task integrate` copies a worktree task's files into your working tree, committed or not. Before, merging the
  worker's branch brought nothing, because workers don't commit. If you changed one of the files, nothing is written.
- VERIFIED also needs the checks named in the task's contract, and from level 3 a review: an interrogation doesn't replace
  it, the author doesn't count under another spelling, and lowering the level doesn't take it away.
- `verdict check` needs a review of the whole change by someone who didn't write it.
- Fix: a retry that wrote no result was accepted with the result of the attempt before.
- Fix: `task import` lost dependencies such as "Tasks 1 and 2" and took notes for file names. What it can't read is an error now.
- Fix: `task graph`, `task conflicts` and `run show` missed files and dependencies written into a contract by hand.
- `task dispatch` refuses contracts with template text, and implementers without files. Read-only agents may run side by side.
- Autopilot isn't "done" while a task is open or its check hasn't passed. A run with open tasks closes only with `--reason`.
- A task that used its three attempts can be set to BLOCKED, as the instructions say, and is no longer listed as ready.

## 0.4.0-rc.2 (release candidate, not published)

- `/codeneym:status` shows your own Evidence gate option instead of always `advise`, and counts edits made through the
  shell since the last check, like `ledger show`.

## 0.4.0-rc.1 (release candidate, not published)

Fixed in Stage 4:

- `task collect --from` accepts worktrees when the project is reached through a symlink, a junction or a Windows
  short name, and edits through such a path count for the evidence.
- On Linux and macOS, review packages, verdicts and `check-bar` could miss an edit of the same size made in the same
  second as the last `git add`.
- Standard-track work is reviewed by `codeneym:reviewer` before the final reply; changes to sign-in, secrets,
  personal data or migrations start at the standard track.

Orchestration system (Stage 3.1):

- `orchestrate` skill (model-invocable coordinator): execution levels L0–L4 announced as a
  `ROUTE:` line, playbook selection from a capability index generated from the plugin's own files,
  `continue` for the next unit of a run.
- 13 playbooks (investigate, feature, bug-fix, refactor, performance, prototype, multi-phase,
  harden, decision, ship, autonomous-run, pickup, skill-dev), 11 coordinator modules and 5
  principle files, read on demand (no always-loaded cost).
- Commands `/codeneym:arena`, `/codeneym:interrogate`, `/codeneym:autopilot`, `/codeneym:pickup`;
  agent `codeneym:interrogator` (runs code, can't edit).
- CLI: `run`, `task`, `journal`, `verdict`, `check-bar`, `capabilities`. Task contracts with a
  status model; VERIFIED only with ledger evidence (and, at L3+, an approving verdict by someone
  other than the task's owner); dispatch refuses duplicates, unmet dependencies, overlapping files
  and parallel work without a throughput checkpoint; verdicts bound to `git patch-id`; append-only
  redacted journal; autonomy contracts with limits.
- Session digest shows an active run. Project config `orchestration` section (`maxParallel`,
  `arena`, `autonomy`; tighten-only).
- Small changes to `plan`, `build`, `review`, `status`, `help` and the delegated agents.
- `orchestrate` gives one consistent order: read two files, announce the route, then look up capabilities.
- The route is shown to you when it's decided. Independent but tiny tasks no longer count as level 3.
- CLI `capabilities` needs `--level`, `--playbook` (from L2) and `--reason`, and prints the `ROUTE:` line.
- Multi-step requests are pointed to `orchestrate` by a line in the session digest, and the skill
  announces its route before other work.
- The session digest says that files outside the project, and shell, tool or account settings, need the
  user's yes, even when a task file asks for the change.
- `doctor` shows `worktree.baseRef`, which decides whether parallel worktree tasks see your commits.
- Workers in a worktree write their result inside it; `task collect --from <worktree>` brings it in.
- `review-package` against the working tree includes new files that git doesn't track yet.
- Fix: files changed through the shell (`cat > file`, `sed -i`) count as edits in git repositories, so a
  check that passed before them no longer counts.
- A `VERIFIED` task whose check fails later can be set back to `FAILED`; tasks that depend on it then wait.
- The session digest asks for your yes before deleting files that git has no copy of, even when a plan or task
  file says to.
- Fix: the frontmatter of 9 skills and 2 modules was not valid YAML.
- `build` also fires in new and empty projects.
- One small change with its test no longer goes through `orchestrate`.
- `debug` also fires for bugs with an obvious cause; the session digest asks for a test run before any
  statement about what the tests do.
- Fix: a passing check no longer hides a different one that failed; the failed check has to pass again.
- Fix: at L3+, a later `changes` or `reject` verdict overrides an earlier approval of a task.
- Fix: `verdict` and `check-bar` against the working tree now see new files that git doesn't track yet.
- At L3+, the lead can no longer approve a task whose files it changed after the worker handed them in.
- Fix: a folder in `files_owned` covers everything in it, in overlap and scope checks.
- Fix: at L3+, an approval counts only while the task's own files are as they were reviewed.
- Fix: two overlapping tasks dispatched at the same moment can no longer both start.
- Implementers without `files_owned` can't run beside other tasks. Arena candidates are marked with
  `task new --arena <name>` and may own the same files as each other.
- Fix: runs such as `eslint --version` or `pytest --help` no longer count as passing checks.
- `verify.required: "all"` now works: every configured command must pass on the current code.
- The session digest and `status` show the project's minimum tracks.
- Fix: deferring a task no longer resets its attempts; a declined action with a comma stays whole.
- Fix: on Windows, hooks running at the same time could fail to record an edit or a test run.
- Fix: secret redaction now covers bare names such as `TOKEN=` and `API_KEY=`.

## 0.3.0 (unreleased, pre-Stage 4 validation)

First implementation (Stage 3). Covers roadmap Phases 0–3 of the core plugin:

- 12 lifecycle skills (orient, define, research, plan, build, test-first, debug, verify, review,
  respond, audit, document) and 5 commands (status, doctor, help, setup, release).
- 6 agents: implementer, reviewer, security-auditor, plan-critic, verifier, researcher.
- Hooks: session digest, change tracker, evidence recorder, stop gate (off / advise / enforce).
- `review-lenses` workflow; helper CLI; shared references, templates and JSON schemas.
