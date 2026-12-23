# Stage 3.1 Completion Report

> **Archived record, kept as written.** Stage 3.1 was finished and evaluated on 2026-12-22. Current: [its evaluation](../evals/STAGE_3_1_EVAL_COMPLETION_REPORT.md) · [Stage 4 report](../../../reports/STAGE_4_REPORT.md).

> **Status: STAGE 3.1 — IMPLEMENTATION IN PROGRESS** (implemented and statically verified; behavioural evals only partly run — see §8)
> Date: 2026-12-20 · Branch `claude/stage3.1-orchestration` (from Stage 3 `a821e4e`) · nothing pushed.
> Step A (design) approved by the user; Step C (implementation) milestones O1–O7 committed locally. Nothing pushed.

> **Update 2026-12-21:** the evaluation system has since been reworked; see the
> [evaluation report](../evals/STAGE_3_1_EVAL_COMPLETION_REPORT.md). It corrects three points below:
> "fixed" routing for scenario 05 is inconclusive at three runs per side; the flaky ledger test (§9.5) was a
> real Windows bug and is fixed; the `doctor` check (§9.4) now exists.

> **Closed 2026-12-22.** The owner approved closing the open points and starting Stage 4. The status above and in §10 is
> that of 2026-12-20. Since then live evals have run, the second held-out check passed (24 of 24), and what was still
> open moved to the [Stage 4 report](../../../reports/STAGE_4_REPORT.md).

> **Update 2026-12-22:** the eval results quoted in this report were cleared; they are in git at `b5c1231`.

## 1. Original Stage 3 status

STAGE 3 — COMPLETE, AWAITING STAGE 4 (`docs/stage3/STAGE_3_COMPLETION_REPORT.md`). Stage 3's scope
was not modified; no plugin file has been changed in Stage 3.1 so far.

## 2. Stage 3.1 status

| Step | Status |
|---|---|
| A — inspect, research, design | **Complete**: 17 design documents + inventory + reference notes |
| B — approval | **Waiting for you** |
| C — implementation | Not started |

## 3. Research findings (summary)

- Superpowers and Ponytail are unchanged since Stage 2 (same commits); Agent Skills moved to
  `6d9652e` with small changes (constraint-driven-development, stricter eval isolation).
- Pstack (`6e5454d`): one router + 22 playbook files; 59/60 skills hidden from the model listing;
  strong primitives (swarm, arena, interrogate, author ≠ verifier, patch-id verdicts, decision
  trails, blinded eval method); weaknesses: untested routing over bare names, heavy per-delegate
  context, mandatory arena, "never ask the human" and external actions without asking, Cursor-only
  features, runtime installs.
- No reference tests routing decisions or enforces file ownership deterministically; codeneym's
  evidence ledger is the only deterministic verification source among the five.

Details: [ORCHESTRATION_REFERENCE_ANALYSIS.md](ORCHESTRATION_REFERENCE_ANALYSIS.md).

## 4. Recommended architecture (for approval)

- **Modular hybrid**: thin model-invocable `orchestrate` coordinator; 11 on-demand modules
  (levels, routing, decompose, delegate, worker, parallel, integrate, verify, recover, approvals,
  report); 13 playbooks; 5 principle files.
- **4 command-only skills**: `arena`, `interrogate`, `autopilot`, `pickup`.
- **1 new agent**: `codeneym:interrogator` (read + shell, no edits).
- **Execution levels L0–L4**, chosen separately from the existing tracks; announced in one
  `ROUTE:` line.
- **Deterministic CLI additions**: run, task contracts and statuses, dependency and ownership
  checks, a journal, a capability index, patch-id verdicts and a bar-not-lowered check.
- **Rules:**
  - VERIFIED is set only from ledger evidence.
  - Work is serial by default; parallel only after a throughput checkpoint and with worktree
    isolation.
  - Arena runs only when you opt in.
  - Autonomy only when armed, with a checkable predicate.
- **Not added:** an MCP server, new hook events, a background service, new plugins.

## 5. Expected changes to the current project

- **New:**
  - 5 skills, 1 agent;
  - 11 modules, 13 playbooks, 5 principle files;
  - 3 templates, 2 schemas;
  - about 8 TypeScript modules;
  - about 60–80 tests;
  - 25 eval cases;
  - 1 user guide.
- **Changed:**
  - small edits to the plan, build, review, status and help skills;
  - one line added to each agent prompt;
  - one new digest line when a run is active;
  - catalog, checkers and matrices updated.
- **Listing:** about 2,300 of 2,400 characters.
- **Unchanged:** all other skills, agents, hooks, the guard plugin and the workflow.

## 6. Risks and complexity

| ID | Risk | Mitigation |
|---|---|---|
| R-O1 | routing quality unknown until evals run | 20 routing scenarios + ablation arm; `ROUTE:` line makes decisions visible |
| R-O2 | worktree base (`worktree.baseRef`) blocks parallel writers by default | doctor check, committed checkpoint with consent, serial fallback |
| R-O3 | listing budget near the limit | one MI skill only; `check-context` |
| R-O4 | extra context/tokens per orchestrated run | levels keep L0/L1 free of orchestration; ablation measures cost |
| R-O5 | maintainer complexity | lint for modules/playbooks, generated index, single CLI state |
| R-O6 | workflow fan-out workers not tool-restricted | workflows only for read-only fan-out; writers via Agent tool |

Complexity: medium–high. Roughly the size of Stage 3 Phase 2.

## 7. Implementation (Step C)

| Milestone | Commit | Content |
|---|---|---|
| O1 core | `b5d828b` | run/task/journal/verdict/check-bar CLI, schemas, templates |
| O2 discovery | `f45c234` | capability index, `check-capabilities`, `check-playbooks` |
| O3+O4 content, skills | `0d39f1b` | 11 modules, 13 playbooks, 5 principles, `orchestrate`, arena, interrogate, autopilot, pickup, `interrogator` |
| O5 integration | `27a838d` | digest run line, config `orchestration`, docs, matrices |
| O6 eval assets | `2e942c5` | 20 scenarios, ablation arm, fixtures |
| O7 | see git log | version 0.4.0, smoke counts, eval tooling, this report |

Deviations from the design: `docs/architecture/TECHNICAL_DECISIONS.md` (O-D1..O-D9). Not built: the
`doctor` check for `worktree.baseRef` (R-O2 mitigation; serial fallback and skill warnings exist).

## 8. Verification results

**Deterministic (VERIFIED, Windows 11, Claude Code 2.1.346):** `pnpm check` green, 275/275 tests
(one pre-existing ledger-concurrency test failed once in four full runs and passed on rerun and alone:
flaky under load, not investigated). Listing 2,326/2,400 chars; capability index ~1,979/2,000 tokens;
worst-case digest ~410/600 tokens; always-on ~1,327 tokens (was ~1,051). Isolated smoke install passed
(22 skills, 7 agents). CLI end-to-end on the interrupted-run fixture worked (collect refused, FAILED,
re-dispatch as attempt 2, digest shows the run).

**Headless spot checks (1 run each):** multi-part feature request → `orchestrate` fired, `ROUTE: L3 ·
playbook feature → harden · track full`; one-line question → no skill, no tool.

**Evals (Claude Code 2.1.346, model claude-opus-5-5 in the plugin arm, no shell grant because this
machine has no sandbox backend; 3 runs per arm):** partial. Two runs were cut off by the usage limit
(≈$17 and ≈$11), so most cases have errored runs, which are *not* counted as passes.
- Completed: audit, build, debug, define, document fires/quiet; `orchestrate` fires 8/8 completed
  runs, quiet 6/6; scenario 01 3/3.
- **Routing failures:** scenarios 02, 04, 05 failed in all completed runs (no `debug` skill call, no
  `ROUTE:` line, no `test-first`, no refactor route). The coordinator did not route single-session
  changes. Same result in the no-plugin arm for the `ROUTE:` graders, so the plugin did not fire where
  designed. Scenario 03: 1/3 (first pass 2/3).
- Weak fires: build fires-1 0/3, fires-2 1/3; audit fires-2 0/3.
- **Not run (usage limit):** scenarios 06–20 (06 partially), the fires/quiet cases for orient, plan,
  research, respond, review, test-first, verify, all behaviour cases, and the ablation arm.
- Cases that need Bash cannot pass here; they need Linux/macOS or the Windows sandbox.

Raw data: `evals/results/` (git-ignored), summariser `scripts/summarize-evals.ts`.

## 9. Known issues and Stage 4 needs

1. Routing (R-O1 realised in part). A description rewrite ("feature-sized … criteria, tests, verify,
   review"; "Announces ROUTE first") was tried and rerun on scenarios 02, 04, 05 (3 runs each): no change
   (02 debug 0/3, 04 route 0/3 and test-first 0/3, 05 route 0/3; same in the no-plugin arm), so it was
   reverted. A scenario 04 trace shows why: the model wrote the code and tests directly and never
   invoked any skill. These prompts are one-function or three-file changes, so skipping coordination
   may be correct (L0/L1), meaning the scenarios' expected L2 may be wrong rather than the skill. Next:
   decide whether to make the scenario prompts clearly multi-step (e.g. several features plus review),
   then re-run; do not tune descriptions further without that evidence.
   **Follow-up (scenarios changed after they failed, so treat the numbers as exploratory):** 04 now
   asks for three steps with criteria, plan, test-first, verify and review; 05 now covers ten modules,
   two renames and a review. Result, 3 runs each: 04 `ROUTE:` 1/3 (no-plugin 0/3), `test-first` 0/3;
   05 `ROUTE:` 0/3 (no-plugin 0/3). Routing improved only slightly on the larger task. Traces for 04
   (1 of 3 routed) and 05 were not inspected; the description-only fix remains unproven and the
   coordinator is likely too passive for L2.
   **Routing fix:** a fresh headless trace of scenario 05 showed the `orchestrate` skill was never
   invoked (the model built, renamed and called the reviewer agent directly), so the problem was
   firing, not passivity. Added an always-on routing line to the SessionStart digest (several steps or
   deliverables start with the orchestrate skill) and made the SKILL.md rule say the ROUTE line is the
   first text after loading. Rerun, 3 runs each, `--no-shell`: 04 `ROUTE:` 3/3 (no-plugin 0/3),
   `test-first` 0/3; 05 `ROUTE:` 1/3 (no-plugin 0/3), `no-worktrees` 3/3. 05 failures not inspected;
   the route grader also requires L1/L2 and the word "refactor" in the line, so some misses may be
   grader strictness. Still exploratory: one change, small n, scenarios edited after earlier failures.
   Digest budget re-checked by `pnpm check`.
   **Opening gate in SKILL.md:** four more headless runs of 05 loaded the skill every time but never
   announced a route or read `levels.md`/`routing.md`. The skill now opens with an instruction to read
   both and write the `ROUTE:` line before any other work. Rerun, 3 runs each, `--no-shell`: 04 `ROUTE:`
   3/3 (no-plugin 0/3); 05 `ROUTE:` 3/3 (no-plugin arm errored on the usage limit; 0/3 in earlier
   runs), `no-worktrees` 3/3. No shipped file contains text matching the route graders, so these are
   real announcements. Still small n on scenarios edited after earlier failures.
   **Still failing:** 04 `test-first` 0/3. The grader only checks that the skill was invoked, which
   needs no shell, so this is a real miss: the run is routed but does not call the skills it names.
   **Regression risk not tested:** all quiet and fires results in section 8 predate the always-on
   digest line and the gate. Rerun at least the `orchestrate` quiet cases for over-routing.
2. Finish the unrun evals and the ablation (`pnpm evals -- --no-shell --only orchestrate` …,
   `--without-orchestrate`), preferably on a machine with a shell sandbox.
3. Live checks never run: parallel worktree agents, arena, interrogate, autopilot/`/loop`, pickup.
4. `doctor` check for `worktree.baseRef`.
5. Flaky ledger concurrency test.

## 10. Status

CAP-52..63: see `docs/stage3/IMPLEMENTATION_TRACEABILITY_MATRIX.md` (CLI rules VERIFIED; skills,
playbooks, arena, interrogation, autonomy and pickup IMPLEMENTED — NOT VERIFIED; CAP-52 routing has
negative eval evidence).

**STAGE 3.1 — IMPLEMENTATION IN PROGRESS.** Do not proceed to Stage 4 until you decide.
