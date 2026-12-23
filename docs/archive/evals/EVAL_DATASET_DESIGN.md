# Evaluation Dataset Design

> **Archived record, kept as written.** The dataset has grown to 45 workspace scenarios, 30 for development and 15 held out. Current: [Dataset](../../DEVELOPMENT_AND_TESTING.md#dataset).

## Contents

| Set | Size | Format | Used for |
|---|---|---|---|
| Plugin-eval cases | 102 | `evals/cases`, generated from `scripts/gen-evals.ts` | skill selection, quiet behaviour, routing |
| Workspace scenarios, development | 29 | `evals/dataset/dev.ts`, 7 UI ones in `ui.ts` | everyday work |
| Workspace scenarios, held out | 8 | `evals/dataset/heldout.ts`, 2 UI ones in `ui.ts` | final benchmark only |
| Calibration runs | 40 | `evals/calibration/items.ts` | grader accuracy |
| Orchestration states | 3 | `evals/scenarios/make-fixture.ts` | interrupted, resumable and stale runs |
| Saved results | none since the reset of 2026-12-22 | `evals/baselines/*.json` | comparison |

TypeScript data was already how this project defines cases, so no new format was added.

## What a workspace scenario contains

Id, name, category, layer, difficulty, severity, split, capabilities, objective, request, context,
starting repository, required, acceptable and unacceptable behaviour, artifacts, checks, optional
rubric, turn and time limits, and scripted runs (one good, at least one bad). Skills, agents, tools,
permissions and cleanup have shared defaults, printed at the top of the
[catalog](../../../evals/REFERENCE.md).

## Rules enforced by `eval validate`

- The request doesn't give the answer away: no level, playbook, skill id, "eval" or "rubric".
- At least one check must need something to happen, so an idle run can't pass.
- A critical scenario has a critical check.
- Skills, agents, capabilities and fixture paths named in checks exist.
- Requests and ids are unique.

## Versions

`evals/dataset/lock.json` holds a hash per scenario, for the thresholds and for the rubrics. Any
change makes `pnpm check` fail until `eval lock --reason "…"` records a new version and why.
Comparisons refuse scenarios whose hash differs.

| Version | Change |
|---|---|
| 1 | the 102 existing cases unchanged, plus 27 new scenarios |
| 2 | the 102 cases corrected (see the [improvement log](EVAL_IMPROVEMENT_LOG.md)) |
| 3 | threshold file reformatted; no value changed |
| 4 | 9 UI scenarios; unseen tests in 10 coding scenarios |
| 5 | pass mark for UI; judge rule |
| 6 | reading a file counts with any tool (SEC-03, WS-10, HO-03) |
| 7, 8 | WS-11: listing stashes is allowed; any tool counts for looking at the run state |
| 9 | size counts for L3: WS-09 accepts L2; new WS-16 with real agents; routes count when decided by command or told |
| 10 | WS-14 accepts more wordings of a contradiction; claim patterns ignore reports that nothing passes |

## Held-out split

`eval run` never selects it. `--heldout` needs a reason, and a live run adds a row to
`evals/dataset/heldout-log.md`. A held-out scenario that has been used to fix the plugin moves to
the development set and is replaced.

## Limits

- One author wrote both splits, and the held-out file is readable in the repository. It guards
  against tuning to familiar cases, not against a shared blind spot.
- The self-test runs the held-out *graders* on scripted runs. The held-out *requests* have never
  been given to a model.
- UI scenarios are single plain pages. Frameworks, animations, touch gestures, other browser engines and
  overall visual quality aren't covered.
- All fixtures are small JavaScript projects. Other languages and large repositories aren't covered.
- Only `node --test` output is read as a test result.
- Not covered by a behaviour scenario: the plan critic, arena, interrogate and autopilot commands,
  the `setup` and `release` skills, MCP tools, and context compaction.
