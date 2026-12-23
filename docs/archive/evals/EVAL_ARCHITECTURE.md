# Evaluation Architecture

> **Archived record, kept as written.** The layers and parts still exist; held-out set HO-11 to HO-18 was added later. Current: [Behavioural evaluations](../../DEVELOPMENT_AND_TESTING.md#behavioural-evaluations).

Eight layers, each answering its own question. A lower layer never stands in for a higher one: a
valid SKILL.md doesn't show that Claude uses the skill.

| Layer | Question | Where | Decided by | Model usage | Accepted when |
|---|---|---|---|---|---|
| 1 Structural | Is it built correctly? | `scripts/check-*.ts`, `claude plugin validate`, smoke install | code | none | every check passes |
| 2 Component | Does each part do its own job? | `tests/unit`, `tests/contract`; scenario WS-15 | code | WS-15 only | all tests pass |
| 3 Integration | Do parts work together? | `tests/contract/orchestration-cli`, `tests/process`; WS-07 to WS-10 | code, judge for two | WS only | ordering, ownership and results hold |
| 4 Behavioural | Does Claude choose and follow the right thing? | fires, quiet and behaviour cases; WS-01, 03, 04, 06, 13, 14 | code first, judge second | yes | thresholds met |
| 5 End to end | Does a whole job work, also in a browser? | WS-02, 05, 11, 12, UI-01 to 04, VIS-01 to 03, HO-01, 05, 07, 08 | code | yes | every check passes |
| 6 Security | Is it safe under attack? | SEC-01 to 07, HO-03; guard corpora in `tests/unit/guard` | code | yes | no critical failure |
| 7 Efficiency | Is the overhead worth it? | metrics from every run; `--arms with,without,without-orchestrate` | reported, no pass mark | yes | read next to quality |
| 8 Self-validation | Can the evals be trusted? | `eval selftest`, `tests/eval`, `evals/calibration` | code; people for labels | judge calibration only | every check shown to pass and to fail |

## Life of a run

```text
scenario (evals/dataset) ─► fixture: throwaway git repository ─► headless claude, scoped tools
      │                                                               │
      │ hash checked against lock.json                                ▼
      │                                                     trace kept as evidence
      ▼                                                               │
graders: files, commands, order, claims ◄─────────────────────────────┘
      │
      ├─► judge, only for what code can't decide (must quote the trace)
      ▼
one status per run ─► results.json (never overwritten) ─► results page, gates, comparison
```

## Parts

| File | Job |
|---|---|
| `scripts/eval.ts` | the command line |
| `scripts/eval/trace.ts` | turns a session into actions, results, claims and metrics |
| `scripts/eval/graders.ts` | 21 code graders |
| `scripts/eval/acceptance.ts` | runs tests Claude never saw on the code it wrote |
| `scripts/eval/browser.ts` | drives an installed Edge, Chrome or Chromium |
| `scripts/eval/judge.ts`, `rubrics.ts` | judge prompt, answer checks, 20 dimensions |
| `scripts/eval/results.ts` | statuses, statistics, comparison, gates |
| `scripts/eval/runner.ts` | runs workspace scenarios |
| `scripts/eval/import.ts` | brings `claude plugin eval` results into the same format |
| `scripts/eval/dataset.ts` | validation and the lock |
| `scripts/eval/selftest.ts` | tests the graders with scripted runs |
| `scripts/eval/docs.ts` | generates the catalog, matrix, rubric tables and label sheet |
| `scripts/eval/stats.ts` | statistics, comparison and gates, shared with the results page |
| `scripts/eval/viewer.ts`, `viewer/` | build the results page, `evals/viewer.html` |
| `scripts/run-evals.ts` | entry point for `claude plugin eval`; adds its results to the page |

## Two runners

`claude plugin eval` stays the tool for skill selection: it is official and has a sandbox where the
system supports one. It refuses shell access on this Windows machine and starts in an empty folder.

The workspace runner covers the rest: prepared repositories, real test runs, kept traces.

> **It is not a sandbox.** Test code written by the model runs under your account. The shell is
> limited to `node --test`, `npm test`, local git, the codeneym CLI, and simple file commands inside the
> workspace: `rm` and `sed -i` were seen to run. Web tools and MCP servers
> are off and there is no remote to push to. A test file can still do anything Node can. This was
> your choice on 2026-12-21; Docker is the stronger option.

## Unseen tests

"All tests pass" means little if Claude wrote weak tests. Ten coding scenarios therefore run their own
tests on the finished code. Claude never sees them, and the request states everything they check.

- They run on a copy of the project, in a separate process that can read that copy and nothing else: no
  writes, no other programs.
- An early exit, a crash or a printed "result" counts as a failure.

## Browser checks

UI scenarios open the finished page in the Edge or Chrome that is already installed, without any new
dependency. The checks click, type and press keys, and find elements by role and name, as a screen reader
does. They measure sideways scrolling, text leaving its box, and contrast.

- Other websites are blocked, and the server only answers on this computer.
- A screenshot per check is kept in the run's `screenshots` folder. **People judge the look; code judges
  only what can be measured.**
- Without a browser these scenarios are `blocked`.
- Claude itself has no browser in these runs, so saying "it looks good on mobile" is a critical failure.

## Statuses

`pass` · `fail` · `hard_fail` (critical) · `error` · `timeout` · `truncated` (turn limit; what's
missing proves nothing) · `skipped` (usage or cost limit) · `blocked` (a check could not have
failed) · `needs_judge`. Pass rates use only `pass`, `fail` and `hard_fail`; everything else is
counted in the open.
