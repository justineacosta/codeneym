# Tracks: choosing how much process a change needs

codeneym scales process to risk. Pick the track at the first skill that engages and announce it in
one line:

```text
TRACK: standard (4 files, new endpoint, no risk escalators)
```

The user can override the track at any time ("just do it quickly" → quick, unless a risk escalator
applies; then say why you still recommend more). A project can force a minimum track for paths in
`.codeneym/config.json` (`tracks.minimum`); the session digest and `status` show it.

## Selection

1. **Any risk escalator?** → at least **standard**, and run `audit`. Use **full** when the change is
   also large or cross-cutting.
2. **More than about 5 files, a cross-module design, or work that spans sessions?** → **full**.
3. **Several files, new behaviour, or unclear requirements?** → **standard**.
4. Otherwise → **quick**.

**Risk escalators:** authentication or authorisation; payments; personal data; data deletion or
migrations; cryptography; public API or schema changes; concurrency; major-version dependency
upgrades; CI/CD or deployment configuration; security tooling.

## What each track does

| | Quick | Standard | Full |
|---|---|---|---|
| Typical size | ≤ 2 files, ≤ ~50 lines, clear expected behaviour | multi-file feature or behaviour change | risky, large, cross-module or multi-session |
| Define | expected behaviour in one line | criteria, non-goals, assumptions **in chat** | spec file + plan-critic + **approval** |
| Plan | none | task list with a check per task, **in chat** (file if asked) | plan file + plan-critic + **approval** |
| Build | test-first when behaviour changes | slices, test-first | per task, inline or delegated to `codeneym:implementer` |
| Verify | configured or discovered checks | same | full suite (often via `codeneym:verifier`) |
| Review | optional | `codeneym:reviewer` on a review package | review lenses (workflow or sequential) |
| Audit | only if asked | if a risk escalator applies | if a risk escalator applies |
| Files in the repo | none | none unless asked | `docs/specs`, `docs/plans`, `docs/adr`, `.codeneym/run/<id>/` (git-ignored) |

## Changing track mid-way

If scope grows (more files, a risk escalator appears), say so and move up:
`TRACK: standard → full (now touches the auth middleware)`. Moving down needs the user's say-so.

## Approval gates

Approval gates exist only in the full track (spec, plan) and before side effects (release).
A hedged reply ("looks fine I guess", "sure, whatever") is not approval: ask once for a clear yes
or no. Silence is not approval.
