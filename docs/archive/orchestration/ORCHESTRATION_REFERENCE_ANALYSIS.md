# Orchestration Reference Analysis: Superpowers, Ponytail, Agent Skills, Pstack

> **Archived record, kept as written.** The four projects were compared for copied text again in Stage 4. Current: [License and provenance](../../../reports/STAGE_4_REPORT.md#15-license-and-provenance-review).

> Stage 3.1 design deliverable 1 · 2026-12-20 · Status: **design, awaiting approval**.
> Evidence: [reference-notes/](reference-notes/) (Pstack, newly studied) and
> [../architecture/reference-notes/](../architecture/reference-notes/) (the other three, re-checked
> unchanged or with small deltas, see [reference-recheck-2026-12-20.md](reference-notes/reference-recheck-2026-12-20.md)).
> Abbreviations: **SP** Superpowers `522986d`, **PT** Ponytail `c018488`, **AS** Agent Skills `6d9652e`,
> **PS** Pstack `6e5454d`, **CN** codeneym Stage 3 (`a821e4e`).

## 1. One-paragraph characterisations

- **SP** — a discipline library. Methodology skills (brainstorming, writing plans, TDD, systematic
  debugging, subagent-driven development, verification-before-completion) loaded through a forceful
  bootstrap ("if there's a 1% chance a skill applies, invoke it"). Orchestration = the
  subagent-driven-development and dispatching-parallel-agents skills: a fresh implementer per plan
  task plus spec and code reviewers. Gates are prose; no hooks enforce them.
- **PT** — an opinionated workflow plugin with modes and a review/audit system, strong report
  formats ("concrete case per finding", "what wasn't checked"), and hook-delivered context. Little
  multi-agent orchestration.
- **AS** — the broadest skills catalog (26 skills, 5 agents) organised by lifecycle phase, with
  anti-rationalisation tables, shared references, multi-host packaging and the most rigorous
  *measured* eval practice (trigger clauses moved from 0/12 to 12/12 firing). Orchestration is light
  (agents are specialist reviewers; depth ≤ 1).
- **PS** — a router-plus-playbooks system. One central skill (`poteto-mode`) matches the task to one
  of 22 playbook files, copies its steps into the todo list, and delegates to wrapped agents. Strong
  primitives for parallel work (`swarm`), bake-offs (`arena`) and adversarial review
  (`interrogate`), author-≠-verifier rules, decision trails, and serious eval methodology. Heavily
  Cursor-coupled; 59/60 skills hidden from the model listing.
- **CN** — proportional tracks, evidence ledger enforced by hooks, independent review agents, a
  deterministic CLI and file-based run state; **no central router, no playbooks, strictly sequential
  delegation.**

## 2. Comparison matrix (25 dimensions)

| # | Dimension | SP | PT | AS | PS | CN today |
|---|---|---|---|---|---|---|
| 1 | Product philosophy | discipline first, forced skill use | disciplined coding workflow, modes | lifecycle skills, portable, measured | operator's style as a system; autonomy, evidence | evidence-first, proportional, least privilege |
| 2 | Plugin architecture | skills + hooks (bootstrap) | skills, commands, hooks | skills, agents, hooks, multi-host manifests | skills, 2 agents, adapter doc; no hooks/commands | 2 plugins: skills, agents, hooks, workflow, CLI |
| 3 | Skills architecture | many small methodology skills | mode/workflow skills | 26 skills, anatomy + anti-rationalisation | 60 skills incl. 24 principles; router + leaves | 17 skills, linted anatomy, budgets |
| 4 | Skill discovery | bootstrap forces checking | descriptions + modes | trigger-tuned descriptions (eval-proven) | **hidden** (`disable-model-invocation`); slash or Read-by-path | descriptions (12 model-invocable), budgeted |
| 5 | Skill routing | model + "1% rule" | mode selection | model matching descriptions | router arrows ("fan-out → swarm") | model matching descriptions; skills hand off by name |
| 6 | Central entry point | `using-superpowers` bootstrap | modes | none | `poteto-mode` | none (session digest names tracks) |
| 7 | Playbooks | implicit in skills | modes | phase lists | **22 playbook files** with Reply contracts | workflows W1–W10 documented, carried by skills |
| 8 | Agents | implementer, reviewers (via prompts) | few | 5 specialist reviewers | poteto-agent wrapper, comment reviewer | 6 least-privilege agents |
| 9 | Delegation | fresh subagent per task, reviewers | minimal | specialist review, depth ≤ 1 | fresh-by-default, worker.md contract, pointers not context | brief files, depth 1, one implementer at a time |
| 10 | Parallel execution | dispatching-parallel-agents (independent problems) | — | — | swarm (slices/races), arena, interrogate; worktrees | review-lenses workflow only (read-only intent) |
| 11 | Task decomposition | writing-plans (bite-sized tasks) | task lists | planning-and-task-breakdown | throughput checkpoint, multi-phase plan with dependency graph | `plan` (tasks, interfaces, no graph) |
| 12 | Context management | files survive compaction | hook context | progressive disclosure, references | guard-the-context-window; subagents for bulk | digest ≤ 600 tok, references on demand, files |
| 13 | Workflow orchestration | skill chaining | modes | phase order | router + playbook + todo list | tracks + skills + CLI state |
| 14 | Methodologies | TDD, debugging, brainstorming | discipline rules | broad (spec, TDD, perf, security, a11y…) | principles (24), forensics, hillclimb | TDD, debug, verify, review, audit |
| 15 | Hooks & automation | SessionStart bootstrap | context hooks | session-start, SDD cache hooks | none | evidence hooks, stop gate, guard |
| 16 | Testing | skill-layout tests | some | script tests, eval runner | script tests only | 212 tests + static checks |
| 17 | Verification | verification-before-completion (prose) | report contract | evidence prose | PASS/ISSUES/BLOCKED, patch-id verdicts, author ≠ verifier | **hook-recorded evidence ledger + stop gate** |
| 18 | Quality gates | prose | prose | prose + checklists | prose + verdict vocabularies | deterministic (ledger) + prose |
| 19 | Behavioural evaluation | pressure tests | benchmarks | **two-arm evals, measured** | eval *playbook* (blinding, preregistration), no suite | 76 cases written, not run |
| 20 | Security | — | — | security skills | coordinator-only external writes; transcript scoping | guard plugin, redaction, untrusted-content rules |
| 21 | Error handling & recovery | 3-fix rule | — | debugging skill | respawn once → gap; stuck-agent probes; pause/pickup | 3-attempt rules; fail-open hooks; resume via files |
| 22 | Extensibility | add skills | add modes | add skills, shared refs | add playbook file + one name | project config; fixed catalog (checked) |
| 23 | Maintainability | skill tests | — | sync scripts, evals | encode-lessons-in-structure, /correct | linters, generated docs |
| 24 | Install & distribution | marketplace | marketplace | multi-host manifests | Cursor + generated Claude tree | marketplace, 2 plugins |
| 25 | Cross-environment | Claude-first, other hosts | Claude | Claude, Codex, Gemini… | Cursor-first, adapter doc | Claude Code only, 3 OSes |

## 3. Architectural patterns: evaluation for codeneym

| Pattern | Where | Problem solved | How | Strengths | Weaknesses | Requirements | Fit for CN |
|---|---|---|---|---|---|---|---|
| Central router + playbook files | PS | picks a procedure per task without loading every skill | one entry skill opens `playbooks/<name>.md` | near-zero listing cost; easy to add playbooks | routing over bare names is untested; router fades after one turn | a routing table, playbook anatomy | **Adopt**, with a routing table (name, triggers, anti-triggers) and routing evals |
| Hidden helper skills (`disable-model-invocation`) + Read-by-path | PS | listing budget | skills invisible to the model; invoked by reading files | budget | discoverability loss; Skill tool refuses them | stable paths (`${CLAUDE_PLUGIN_ROOT}`) | **Adopt for orchestration modules** (plain reference files, not skills) |
| Forced bootstrap ("1% rule") | SP | skills not used | SessionStart injection | high usage | context cost, coercive tone (P7) | hook | **Reject** (already rejected in Stage 2) |
| Fresh subagent per task + reviewers | SP, PS | context rot on long plans | new agent per task with a brief | quality | token cost | brief files | **Already in CN** (`build --delegate`); keep |
| Worker kickoff contract (worker.md) | PS | subagents don't see the lead's rules | every delegate reads a short contract first | portable, cheap | PS version forbids asking humans and reassigns authority | ≤ 15 lines | **Adopt, rewritten**: authority stays with the user via the lead; questions go back to the lead |
| Swarm (partition or race) | PS, SP (parallel agents) | independent work in parallel | N workers, own outputs, PASS/ISSUES/BLOCKED with SHA + method | throughput, coverage | conflicts, cost | file ownership, worktrees, aggregation | **Adopt** with ownership checks, worktree isolation and a serial-default rule |
| Arena (N attempts, held-back rubric, pick + graft) | PS | uncertain design choices | candidates in separate worktrees, judge, lead grafts | finds better designs | 3–4× cost; cross-vendor judge unavailable in Claude Code | worktrees, rubric | **Adopt opt-in only** (user asks, or one-way-door decisions with the user's yes) |
| Interrogate (run-proven adversarial findings) | PS | speculative review noise | adversaries must give a command + output; lead reruns | high precision | needs Bash for reviewers | read-only + Bash agent | **Adopt** as an independent-review option; complements CN's reviewer (read-only, case-based) |
| Author ≠ verifier; verdict bound to `git patch-id` | PS | self-grading | verifier never wrote the code; verdict survives rebases that don't change the patch | cheap, precise | — | git | **Adopt** in verification orchestration |
| Decision trail (append-only TSV) | PS | auditability of long runs | logger with injection-safe fields | resumable, auditable | — | logger | **Adopt** as `journal.md` written by the CLI |
| Pause safely + session pickup | PS | interruptions | safe boundary, wip commit (with consent), resume note; pickup verifies inherited claims | robust resumption | — | files | **Adopt**; CN already has run files and the digest |
| Throughput checkpoint | PS | over/under-parallelising | before fan-out: blocking steps, independent streams, shared state, smallest safe decomposition | cheap planning gate | — | — | **Adopt** in decomposition |
| Autonomous run with checkable predicate | PS | long unattended work | exit predicate, iterations, verify each, stop on predicate | clear stop | PS's "just do it" external actions | Claude Code `/loop`, turns | **Adopt with CN consent rules** (no external messages or irreversible acts) |
| Anti-rationalisation tables | SP, AS | discipline erosion | rationalisation → reality | proven | prose | — | **Already in CN** |
| Measured trigger evals | AS | unreliable firing | two-arm evals per description change | evidence | cost | eval runner | **Already in CN** (written); extend to routing |
| Eval blinding & preregistration | PS | biased evals | banned words, control arms, contamination checks | rigour | manual in PS | harness | **Adopt** into CN's eval runner design (deterministic where possible) |
| Specialist reviewer agents | AS, CN | depth in areas | agents per lens | quality | listing/delegation cost | — | **Keep** CN's set; add one adversarial agent |
| Principles library (24 leaves) | PS | shared judgment | index + leaves, citation rule | concise | honor-system | — | **Adopt a smaller library** of reference files; enforce what can be enforced |
| Host adapter doc | PS | portability | runtime name translation | multi-host | per-session read, model-dependent | — | **Reject** (CN is single-host; write native names) |
| Persona agents (Comment Sicko) | PS | comment cleanup | theatrical persona | fun | tokens, tone | — | **Reject** |
| Model slugs in prose | PS | cost/quality per role | prose ladder | — | brittle | — | **Reject**; agents use `inherit`/aliases in frontmatter only |

## 4. Shared, unique, overlapping, missing

- **Shared across all four:** fresh-context delegation for big work; verification before claiming
  done; reviews that need evidence; files that survive compaction.
- **Unique strengths:** SP — pressure-tested discipline; PT — report contracts; AS — measured
  triggers, broad catalog, multi-host packaging; PS — router/playbooks, swarm/arena/interrogate,
  author ≠ verifier, decision trails, eval methodology; CN — **deterministic evidence** (hooks,
  ledger, stop gate) and least-privilege agents.
- **Overlaps to avoid duplicating in CN:** PS playbooks *Feature/Bug fix/Investigation* overlap CN's
  existing `build`/`debug`/`orient` skills → CN playbooks must **sequence existing skills**, not
  restate them. PS `tdd`, `architect` overlap CN `test-first`, `plan`.
- **Missing everywhere:** tested routing (no reference tests that a prompt lands on the right
  procedure); deterministic file-ownership/conflict checks before parallel work; approval
  propagation into delegated work; evidence that survives into orchestration status (CN's ledger is
  the only deterministic evidence source).
- **Incompatible approaches:** PS's "never ask a human" and "external actions without asking" vs
  CN's consent rules; SP's forced bootstrap vs CN's P7 (no coercion); PS cloud agents/Custom Modes
  vs Claude Code.

## 5. Opportunities for original improvements in codeneym

1. **Tested routing**: a generated capability index (from skill/agent/playbook frontmatter) plus
   routing evals for 20 scenarios; route decisions are emitted as a grep-able `ROUTE:` line.
2. **Evidence-bound task status**: a task becomes VERIFIED only when the ledger shows a passing
   check after its last edit (deterministic, CLI-enforced) — no reference does this.
3. **Deterministic conflict prevention**: the CLI rejects dispatching parallel tasks with
   overlapping `files_owned` globs.
4. **Approval propagation** written into contracts and the run file.
5. **Levels × tracks**: one line combining coordination depth (level) and risk process (track), so
   simple work stays simple.
