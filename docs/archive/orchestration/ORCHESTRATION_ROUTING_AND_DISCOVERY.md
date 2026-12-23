# Orchestration Routing and Discovery

> **Archived record, kept as written.** Approved and built. The index now asks for a route first, and level 3 is only for tasks that are each worth an agent (O-D13, O-D14). Current: [How it decides](../../USER_GUIDE.md#how-it-decides-levels).

> Stage 3.1 design deliverable 6 · 2026-12-20 · Status: **design, awaiting approval**.

## 1. Two layers of routing

1. **Claude Code's own skill matching** decides whether `orchestrate` (or a specialist skill)
   engages. This works on descriptions in the listing [V]. `orchestrate`'s description covers only
   *multi-step / multi-part / continuation* requests; single-purpose requests keep reaching the
   existing skills directly (e.g. "why does this test fail?" → `debug`). This is how routing avoids
   duplicate activation.
2. **Inside `orchestrate`**: level, playbook, skills and agents are chosen from a **generated
   capability index**, not from memory.

## 2. Capability index (deterministic discovery)

`cli capabilities [--json]` builds the index from frontmatter at runtime (cached in memory, no
network):

| Source | Fields used |
|---|---|
| `skills/*/SKILL.md` | name, description, when_to_use, model-invocable?, metadata.phase |
| `agents/*.md` | name, description, tools, model |
| `playbooks/*.md` | name, summary, triggers, anti_triggers, min_level, default_track, skills, agents, parallel |
| `orchestration/*.md` | name, purpose, read-at phase |

`orchestrate` reads it once per run (~1,500 tokens). A build check (`check-capabilities`) fails when
a playbook names a skill/agent that doesn't exist, when two playbooks share a trigger phrase, or when
the index exceeds its budget.

## 3. Routing procedure (in `routing.md`)

1. **Active run?** Digest or `cli run show` → if yes and the request continues it, go to
   `continue` (no re-route).
2. **Level** (`levels.md`): lowest level that does the job.
3. **L0/L1:** pick the single skill/agent from the index (descriptions + phases). Emit
   `ROUTE: L1 · <skill>`. Done.
4. **L2+:** match the request against playbook `triggers`, exclude by `anti_triggers`, prefer the
   playbook with the highest `min_level` ≤ chosen level that still fits. Ties: ask one question if
   the difference matters (e.g. refactor vs feature: "should behaviour change?").
5. **No fit:** use `decompose.md` to write custom phases from existing skills (Pstack's
   "figure-it-out" idea) and say so: `ROUTE: L3 · custom phases`.
6. Copy the playbook's steps into the todo list.

### Overlap rules (written once in `routing.md`)

| Overlap | Rule |
|---|---|
| `orchestrate` vs a specialist skill | specialist wins for single-purpose requests; `orchestrate` only for multi-step coordination |
| feature vs refactor | behaviour change? yes → feature; no → refactor |
| bug-fix vs investigate | something is wrong and should be fixed → bug-fix; understand only → investigate |
| performance vs bug-fix | measurable slowness → performance; incorrect result → bug-fix |
| harden vs review skill | harden = multi-reviewer pre-merge confidence (L2+); a single review request → `review` (L1) |
| autonomous-run vs multi-phase | autonomy only when armed with `/codeneym:autopilot`; otherwise multi-phase with approvals |
| pickup vs status | status = report only; pickup = resume or pause with re-verification |
| arena vs prototype | prototype = cheap variants; arena = rubric-judged bake-off, opt-in |

### Circular routing prevention

- Playbooks may hand off to **one** next playbook at their end (feature → ship; investigate →
  bug-fix), never back to the one that called them within the same run; `run.json` records the
  playbook chain and `orchestrate` refuses a repeat without a stated reason. [R]
- Modules never route; they're procedures.

## 4. Agent routing

From the index plus `delegate.md`:

| Need | Agent | Constraint check |
|---|---|---|
| code change for one task | implementer | `files_owned` set; isolation if parallel |
| independent review | reviewer (read-only) | not the author of the change |
| adversarial proof | interrogator | no edit tools |
| security depth | security-auditor | risk escalator or request |
| plan/phase critique | plan-critic | full track / L4 |
| long or noisy checks | verifier | read-only intent |
| external facts | researcher | web may be denied |

Ownership: each task has exactly one `owner`; `cli task dispatch` refuses a second dispatch of an
IN_PROGRESS task (no duplicate assignments).

## 5. Context management

| What | Where it's preserved | How it's transferred |
|---|---|---|
| user intent, requirements, acceptance criteria | spec (full) or `run.json` goal + criteria | contract `## Objective`, `## Acceptance criteria` |
| architectural decisions | plan `DECISION:` lines, ADRs | contract `## Background` pointers |
| task dependencies | `run.json` task graph | `depends_on` |
| research | `research-<slug>.md` | path in background |
| execution history | `journal.md` | read by pickup, not sent to workers |
| evidence | ledger + result files | result `## Evidence`; VERIFIED set by CLI |

Rules: workers get pointers and summaries the lead wrote, never pasted conversation history; raw
evidence stays on disk and is referenced by path; the main thread keeps short summaries of results
(guard-the-context-window, Pstack). [R]

## 6. Progressive disclosure tiers (extends Stage 2 §9)

| Tier | Content | Loaded |
|---|---|---|
| T0 | digest (+ active run line) | session start |
| T1 | `orchestrate` description | always (listing) |
| T2 | `orchestrate` body | on invocation |
| T3 | capability index, `levels.md`, `routing.md` | at Route |
| T4 | one playbook + the modules its steps name | at the step |
| T5 | contracts/results | by the agent that needs them |
