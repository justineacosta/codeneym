# Configuration

codeneym has two layers of settings. A project can make codeneym **stricter** than your own
options, never looser.

## Your options (per user)

Set in `/plugin` → codeneym → Configure, or the `/config` panel. Claude Code passes them to the
hooks as `CLAUDE_PLUGIN_OPTION_<KEY>` environment variables.

| Key | Values | Default |
|---|---|---|
| `enforcement` | `off`, `advise`, `enforce` | `advise` |
| `debugLog` | `true`, `false` | `false` |
| `ledgerRetentionDays` | 1–365 | 30 |

codeneym-guard has its own options; see [guard.md](guard.md).

## Project config: `.codeneym/config.json` (shared by the team)

Create it with `/codeneym:setup` (it proposes a file and writes it only after you approve), or by
hand. Validate with `node <plugin>/dist/cli.mjs config validate` or `/codeneym:doctor`. The JSON
Schema is `plugins/codeneym/schemas/config.schema.json` in this repository.

```json
{
  "version": 1,
  "verify": { "commands": ["pnpm test", "pnpm lint", "pnpm typecheck"] },
  "enforcement": { "floor": "advise" },
  "evidence": { "ignore": ["generated/**"] },
  "tracks": { "minimum": [{ "paths": ["src/billing/**"], "track": "full" }] },
  "paths": { "specs": "docs/specs", "plans": "docs/plans", "adr": "docs/adr" },
  "guard": { "protectedBranches": ["production"], "destructive": "deny", "protectedPaths": ["infra/prod/**"] },
  "stopGate": { "maxBlocks": 2 },
  "orchestration": { "maxParallel": 2, "arena": "ask", "autonomy": "ask" }
}
```

| Key | Meaning | Rules |
|---|---|---|
| `verify.commands` | Commands whose passing exit code counts as evidence. **Replaces** the built-in list of well-known test, lint and type-check runners. Matched exactly or as a prefix followed by arguments | ≤ 50 entries; no-op commands (`true`, `echo …`, `exit 0`) are rejected; runs that only print something (`--help`, `--version`) don't count |
| `verify.required` | `any`: one passing check is enough. `all`: every command in `verify.commands` must pass on the current code | `any` (default) or `all`; with `all`, list chained commands (`a && b`) separately |
| `enforcement.floor` | Minimum evidence-gate level for everyone | effective level = stricter of your option and this floor |
| `evidence.ignore` | Globs whose edits don't need verification. Defaults: `**/*.md`, `docs/**`, `.codeneym/**` | patterns that match everything (`**`) are rejected |
| `tracks.minimum` | Minimum track per path glob | the strictest matching rule wins; shown in the session digest and `/codeneym:status` |
| `paths.*` | Where full-track specs, plans and ADRs go | relative paths inside the repo |
| `guard.protectedBranches` | Extra protected branches for codeneym-guard | **added** to `main`, `master`, `release/*` |
| `guard.destructive` | `ask` or `deny` for risky commands | stricter of this and the user's option |
| `guard.protectedPaths` | Extra globs codeneym-guard asks about before edits | |
| `stopGate.maxBlocks` | In enforce mode, blocks per change before falling back to a note | 1–3 |
| `orchestration.maxParallel` | Most orchestration tasks in progress at once ([orchestration guide](orchestration.md)) | 1–4 (default 4) |
| `orchestration.arena` | `off` makes `/codeneym:arena` refuse | `ask` (default) or `off` |
| `orchestration.autonomy` | `off` makes `/codeneym:autopilot` unable to arm a run | `ask` (default) or `off` |

An invalid file isn't fatal: invalid parts fall back to defaults, and the session digest and
`doctor` warn you.

## Local work files

`.codeneym/run/<work-id>/` holds work-item state, task briefs, review packages and decisions. It's
git-ignored through `.codeneym/.gitignore`. Delete it any time.
