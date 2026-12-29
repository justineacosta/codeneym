# Compatibility, updating and release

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

Details and evidence: [Stage 4 report](../reports/STAGE_4_REPORT.md#11-compatibility-and-environment-validation).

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

**Now:** codeneym 0.4.0-rc.4 and codeneym-guard 0.2.0-rc.3 are the newest pre-releases on GitHub; 0.4.0-rc.3 and
0.2.0-rc.2 were the first published versions. rc.4 had no live evaluation. The
[Stage 4 report](../reports/STAGE_4_REPORT.md#22-final-release-readiness-assessment) describes 0.4.0-rc.1 and what was
missing for a final release. The changes up to rc.3 were compared live on 20 development scenarios
([result](specs/2026-12-23-leaner-codeneym.md#result-of-step-2)). Before the final 0.4.0, the nine gates and a new held-out set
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
   skill selection first need [updated cases](14-evaluations.md#cases-that-need-an-update).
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
