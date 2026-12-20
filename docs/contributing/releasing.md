# Releasing

Each plugin is versioned on its own (SemVer) in `plugins/<plugin>/.claude-plugin/plugin.json`.
Tags use the form `<plugin>--v<version>`, for example `codeneym--v0.3.0`.

## Checklist

1. `pnpm install --frozen-lockfile && pnpm check` passes locally, and CI is green on all three OSes.
2. `pnpm smoke` passes (isolated install from the local marketplace).
3. Behavioural evals for changed skills have run (`pnpm evals`), with results noted.
4. Bump `version` in the changed plugin's `plugin.json`. Keep `engines.claude-code` at the
   lowest version you have actually tested.
5. Update the plugin's `CHANGELOG.md` (kept by hand; Changesets can't version plugins because they have no `package.json` by design).
6. Commit, then tag: `git tag codeneym--v<version>` (and/or `codeneym-guard--v<version>`).
7. Push the commit and tags. Users who installed from the GitHub marketplace get the new version
   on their next plugin update.

Never retag a published version; publish a new patch instead.
