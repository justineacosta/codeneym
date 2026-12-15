# Security policy

## Reporting a vulnerability

Please report security problems privately through GitHub's **Report a vulnerability** button on the
repository's Security tab (private vulnerability reporting). Don't open a public issue for a
vulnerability. Include the plugin and version, your OS, the Claude Code version and a minimal
reproduction.

## What codeneym does and doesn't do

- **No network access.** Hooks and the CLI never make network requests. The only network use is
  through Claude Code's own tools (WebFetch/WebSearch) when the `research` skill or the
  `codeneym:researcher` agent runs, under your normal permission rules.
- **No telemetry.** Nothing is collected or sent anywhere.
- **No secrets stored.** No `userConfig` option is sensitive. Commands recorded in the evidence
  ledger and the optional debug log are redacted (known token formats, `KEY=value` assignments,
  `--password` style flags, URL credentials, bearer tokens).
- **Hooks run with your privileges, unsandboxed** (that's how Claude Code hooks work). codeneym's
  hooks are small, bundled, unminified Node scripts in `plugins/*/dist/` built from `src/`. They
  spawn no shell, never call `eval`, and write only to the plugin data folder (plus
  `.codeneym/run/.session` when that folder already exists).
- **Repository content is untrusted.** A project's `.codeneym/config.json` can only make settings
  stricter, never looser. It can't switch the evidence gate off with no-op verify commands or
  ignore-everything patterns, and it's never executed.
- **The guard only adds friction.** `codeneym-guard` returns `ask` or `deny`, never `allow`, so it
  can't widen what Claude Code would otherwise permit. It fails open by default (see its README for
  the opt-in fail-closed mode and its limits).

See [docs/architecture/SECURITY_ARCHITECTURE.md](docs/architecture/SECURITY_ARCHITECTURE.md) for the threat model.

## Supported versions

Only the latest released version of each plugin receives fixes. codeneym is pre-1.0.
