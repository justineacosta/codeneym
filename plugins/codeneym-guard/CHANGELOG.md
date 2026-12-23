# Changelog: codeneym-guard

## 0.2.0-rc.2 (pre-release, 2026-12-23)

- New: asks before Playwright opens a page that isn't on this computer. Name hosts that shouldn't ask in the new option
  "Hosts the browser may open"; a project can't set it.

## 0.2.0-rc.1 (release candidate, not published)

- The rules also apply inside `bash -c "…"`, `cmd /c …`, `powershell -Command …` and `eval`, and follow a `cd`
  earlier in the line, so `cd .. && rm -rf project` is blocked and `cd build && rm -rf *` isn't.
- New: `find` that deletes without a filter, `git clean -f`, `git stash drop` and `clear`, `git checkout -f`,
  `git switch --discard-changes`, `git worktree remove --force`, `git push --mirror` and `--prune`, and publishing
  with options before `publish`.
- Fix: recursive deletes that leave the project through a path such as `./..` or `src/../..` are blocked.
- Asks before `rm` and similar commands delete files that git neither tracks nor ignores, and names them.
- Fix: `git checkout .` asks, like `git checkout -- .`.

## 0.1.0 (tagged locally, never published)

First implementation (Stage 3): bash-guard and write-guard PreToolUse hooks (ask/deny only),
options `destructive`, `secrets`, `failClosed`, and tighten-only project settings.
