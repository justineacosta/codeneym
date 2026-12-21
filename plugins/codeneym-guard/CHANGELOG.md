# Changelog: codeneym-guard

## 0.1.0 (unreleased, pre-Stage 4 validation)

First implementation (Stage 3): bash-guard and write-guard PreToolUse hooks (ask/deny only),
options `destructive`, `secrets`, `failClosed`, and tighten-only project settings.

- Fix: recursive deletes that leave the project through a path such as `./..` or `src/../..` are blocked.
- Fix: `git checkout .` asks, like `git checkout -- .`.
