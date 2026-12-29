# Changelog: codeneym-guard

## 0.2.0-rc.3 (pre-release, 2026-12-29)

Asks about many more commands that can't be taken back:

- Cloud and cluster resources (`terraform destroy`, `kubectl delete`, `aws s3 rm --recursive`), container volumes, database resets
  and `DELETE` without `WHERE`, merging or deleting with `gh` and `glab`, deployments, and erasing disks.
- `git restore src` and `git checkout -- file`, if something uncommitted would be lost.
- `rm -rf "$X"` and `xargs rm -r`, when the name isn't known. `rm -rf dist/$X` doesn't ask.
- Sending `.env` files and keys to another computer, and running a file that was just downloaded.
- **New option "Rules to switch off"**, for example `deploy, remote-repo-change`. A project can't set it.

More kinds of secrets are blocked in files: OpenAI project keys, GitLab, npm, Hugging Face and SendGrid tokens, AWS secret keys, and
database addresses with a password for a host on the internet.

- New: `node <plugin>/dist/explain.mjs "<command>"` says what the guard would do, without running anything.
- Fix: `timeout 60`, `then`, `do` and similar words before a command hid it, so `if true; then rm -rf /; fi` wasn't blocked.
- Fix: `scp -i key.pem …` and `git restore --staged .` no longer ask.
- Fix: a command split over lines after `|`, `&&` or a `\` is read as one, so a download piped to a shell is seen; comments are skipped in Bash
  commands (PowerShell and `cmd` ones are read whole).
- Fix: `$'…'` quoting and a `#` inside `[[ … ]]` no longer hide the rest of the line, and a word broken by `\` is joined.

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
