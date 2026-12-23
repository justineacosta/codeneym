# Orchestration Project Structure

> **Archived record, kept as written.** Approved and built. Current: [Architecture](../../ARCHITECTURE.md#overview).

> Stage 3.1 design deliverable 13 · 2026-12-20 · Status: **design, awaiting approval**.
> New items marked **NEW**; changed items **CHG**; everything else unchanged.

```text
plugins/codeneym/
├── skills/
│   ├── orchestrate/SKILL.md          NEW  model-invocable coordinator (≤ ~2,500 tokens)
│   ├── arena/SKILL.md                NEW  command-only
│   ├── interrogate/SKILL.md          NEW  command-only (also read by verify.md)
│   ├── autopilot/SKILL.md            NEW  command-only
│   ├── pickup/SKILL.md               NEW  command-only (resume + pause)
│   ├── plan/SKILL.md                 CHG  Depends on / Owner lines at L3
│   ├── build/SKILL.md                CHG  delegated mode → delegate.md / parallel.md
│   ├── review/SKILL.md               CHG  mention interrogate
│   ├── status/SKILL.md               CHG  active run view
│   ├── help/SKILL.md                 CHG  levels, new commands
│   └── … (12 others unchanged)
├── orchestration/                    NEW  on-demand modules (not skills; zero listing cost)
│   ├── levels.md  routing.md  decompose.md  delegate.md  worker.md
│   ├── parallel.md  integrate.md  verify.md  recover.md  approvals.md  report.md
├── playbooks/                        NEW  13 playbook files with routing frontmatter
│   ├── investigate.md feature.md bug-fix.md refactor.md performance.md prototype.md
│   ├── multi-phase.md harden.md decision.md ship.md autonomous-run.md pickup.md skill-dev.md
├── principles/                       NEW  5 grouped principle files
│   └── change.md design.md verification.md delegation.md meta.md
├── agents/
│   ├── interrogator.md               NEW  Read Grep Glob Bash PowerShell
│   ├── implementer.md reviewer.md …  CHG  worker.md line + result-file format
├── templates/
│   ├── task-contract.md              NEW
│   ├── task-result.md                NEW
│   └── arena-note.md                 NEW
├── schemas/
│   ├── run.schema.json               NEW
│   └── task.schema.json              NEW
└── dist/cli.mjs                      CHG  run · task · journal · capabilities · verdict commands

src/
├── lib/run.ts  task.ts  journal.ts  capabilities.ts  patch-id.ts  bar-check.ts   NEW
├── hooks/session-digest.ts                                           CHG  active-run line
└── cli/commands/ (run, task, journal, capabilities, verdict)          NEW

scripts/
├── check-playbooks.ts                NEW  anatomy, frontmatter, references resolve
├── check-capabilities.ts             NEW  index builds, no dangling names, no duplicate triggers, budget
├── check-skills.ts / check-agents.ts / check-context.ts   CHG  new catalog entries, modules lint
└── lib/catalog.ts                    CHG  catalog adds 5 skills, 1 agent

tests/
├── unit/run.test.ts task.test.ts capabilities.test.ts patch-id.test.ts bar-check.test.ts   NEW
└── contract/orchestration-cli.test.ts                                                        NEW

evals/
├── cases/orchestrate/                NEW  fires/quiet + scenarios 1–20 (generated)
└── scenarios/                        NEW  headless E2E fixtures (Stage 4 runs)

docs/
├── orchestration/                    NEW  this design set (17 docs + reference notes)
└── user/orchestration.md             NEW  user guide (levels, playbooks, commands, autonomy)
```

## Purpose of new directories

| Directory | Purpose | Why not existing places |
|---|---|---|
| `orchestration/` | coordinator procedures read at the phase that needs them | not skills (budget, Skill-tool refusal for hidden skills); not `references/` (those are shared vocabulary for all skills; modules are coordinator-only procedures) |
| `playbooks/` | task-type sequences with routing metadata | distinct anatomy and lint; selected by the coordinator |
| `principles/` | shared engineering standards | short, grouped, each naming its enforcer |
| `src/lib/run.ts` etc. | deterministic coordination state | CLI is the single deterministic surface (no new hook events) |

No new plugin, MCP server, hook event or workflow file. The existing `review-lenses` workflow is
reused for read-only lens fan-out.
