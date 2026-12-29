# Configuration and state

## Two kinds of settings

| | Where | Who | Direction |
|---|---|---|---|
| User options | `/plugin` configure | you | free |
| Project config | `.codeneym/config.json` | the team | stricter only |

## Project config

```json
{
  "version": 1,
  "verify": { "commands": ["pnpm test", "pnpm typecheck"], "required": "all" },
  "enforcement": { "floor": "advise" },
  "evidence": { "ignore": ["**/*.md", "docs/**"] },
  "tracks": { "minimum": [{ "paths": ["src/payments/**"], "track": "full" }] },
  "paths": { "specs": "docs/specs", "plans": "docs/plans", "adr": "docs/adr" },
  "guard": { "protectedBranches": ["staging"], "destructive": "ask", "protectedPaths": ["infra/**"] },
  "stopGate": { "maxBlocks": 2, "waivers": "record" },
  "orchestration": { "maxParallel": 2, "arena": "ask", "autonomy": "off" }
}
```

| Key | Default | Rules |
|---|---|---|
| `version` | — | must be 1 |
| `verify.commands` | `[]` | replaces the built-in list; no-op commands rejected. If it names tests too, a linter alone isn't enough |
| `verify.areas` | `[]` | folders with checks of their own: `{ paths, commands }`; no pattern for the whole project |
| `verify.required` | `any` | `all` requires each command separately; no chained entries |
| `enforcement.floor` | `off` | off, advise, enforce |
| `evidence.ignore` | `**/*.md`, `docs/**`, `.codeneym/**` | yours replaces the default (`.codeneym/**` stays); match-everything patterns rejected |
| `tracks.minimum` | `[]` | strictest matching rule wins; an instruction to Claude |
| `paths.*` | `docs/…` | relative, inside the repository |
| `guard.protectedBranches` | main, master, release/* | added to the defaults |
| `guard.destructive` | `ask` | ask or deny |
| `guard.protectedPaths` | `[]` | globs |
| `stopGate.maxBlocks` | 2 | 1–3 |
| `stopGate.waivers` | `record` | record, or ask: Claude Code asks you before each waiver |
| `orchestration.maxParallel` | 4 | 1–4 |
| `orchestration.arena`, `.autonomy` | `ask` | ask or off |

Unknown keys are errors. An invalid section falls back to its default and is reported. Files over 64 KB are ignored.
The published contract is `plugins/codeneym/schemas/config.schema.json`.

## Files in your project

```
.codeneym/
├── config.json            team settings (commit it)
├── .gitignore             contains run/
└── run/                   local only
    ├── .session           session id, for the CLI
    └── <work-id>/
        ├── state.json         work item        (codeneym.work/1)
        ├── run.json           orchestration    (codeneym.run/1)
        ├── journal.md         append-only event log
        ├── decisions.md       rulings on findings
        ├── orientation.md     full-track note
        ├── research-<slug>.md
        ├── arena-<slug>.md
        ├── autonomy.json
        ├── task-<n>-brief.md / -report.md      delegated build
        ├── task-T<n>.md / -result.md           orchestrated tasks
        └── review-<n>.md      review packages
docs/specs, docs/plans, docs/adr    full-track documents
```

Retrying a task renames the old result to `…-attempt-<n>.md`.

## Files outside your project

`<plugin data>/sessions/*.json` (ledgers, pruned after the retention period) and `<plugin data>/logs/`.

## Task contract (`codeneym.task/1`)

| Field | Meaning |
|---|---|
| `id`, `title` | `T1`, short title |
| `status` | only the CLI writes it |
| `level`, `owner` | run level; agent or `main` |
| `depends_on`, `files_owned`, `files_read` | graph and ownership (relative globs) |
| `isolation` | `none` or `worktree` |
| `arena` | candidates of one arena may share files |
| `permissions` | `commits`, `installs`, `network`, all false by default |
| `approval_required` | includes declined actions |
| `timeout_turns`, `attempt` | 1–500 (default 60); 1–3 |

Required sections: Objective, Acceptance criteria, Verification. In Verification, the first `code` span of each line is
read as a check that must pass.

## Result (`codeneym.result/1`)

Header: `task`, `status` (`IMPLEMENTED_NOT_VERIFIED`, `BLOCKED` or `FAILED`), `agent`, `attempt`, `files_changed`.
Sections: Summary and Evidence, filled in; Blockers when blocked or failed.

## Run state

`run.json` holds level, playbook and hand-off chain, goal, task index, throughput checkpoint, the last 50 checkpoints, autonomy state, verdicts (last 100) and declined actions.

Since 0.4.0-rc.4 it also holds `gates` (the newer rules refuse, not only warn), the `base` commit, the request, type, reason and
risks, the highest level and track (`peak`), approvals, and how the run was closed (`closed`). A task also keeps what VERIFIED
rested on (files and checks), and its attempts. All of it is optional: a missing field means unknown, never passed.
