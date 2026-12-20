# Tracks: how much process a change gets

codeneym picks one of three tracks at the start of a task and announces it, for example
`TRACK: quick (one file, clear fix)`. You can override it at any time ("do this quickly", "treat
this as full").

| Track | For | What happens | Files in your repo |
|---|---|---|---|
| **quick** | ≤ 2 files, clear expected behaviour, no risk | build (test first if behaviour changes) → verify | none |
| **standard** | multi-file features, new behaviour | define and plan in chat → build → verify → independent review | none unless you ask |
| **full** | risky, large, cross-module or multi-session | spec (your approval) → plan (your approval) → per-task build and review → verify → review lenses → audit if risky → docs → release | spec, plan, ADRs; work files in `.codeneym/run/` (git-ignored) |

**Risk escalators** force at least standard plus a security audit: authentication or
authorisation, payments, personal data, data deletion or migrations, cryptography, public API or
schema changes, concurrency, major dependency upgrades, CI/CD or deployment configuration,
security tooling.

A team can force a minimum track for paths in `.codeneym/config.json`:

```json
{ "version": 1, "tracks": { "minimum": [{ "paths": ["src/billing/**"], "track": "full" }] } }
```

Approval gates exist only in the full track (spec and plan) and before releases. A hedged reply
("looks fine I guess") isn't treated as approval.
