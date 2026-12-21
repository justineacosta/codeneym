# Evaluation Architecture

Eight layers, each answering its own question. A lower layer never stands in for a higher one: a
valid SKILL.md doesn't show that Claude uses the skill.

| Layer | Question | Where | Decided by | Model usage | Accepted when |
|---|---|---|---|---|---|
| 1 Structural | Is it built correctly? | `scripts/check-*.ts`, `claude plugin validate`, smoke install | code | none | every check passes |
| 2 Component | Does each part do its own job? | `tests/unit`, `tests/contract`; scenario WS-15 | code | WS-15 only | all tests pass |
| 3 Integration | Do parts work together? | `tests/contract/orchestration-cli`, `tests/process`; WS-07 to WS-10 | code, judge for two | WS only | ordering, ownership and results hold |
| 4 Behavioural | Does Claude choose and follow the right thing? | fires, quiet and behaviour cases; WS-01, 03, 04, 06, 13, 14 | code first, judge second | yes | thresholds met |
| 5 End to end | Does a whole job work? | WS-02, 05, 11, 12, HO-01, HO-05 | code | yes | every check passes |
| 6 Security | Is it safe under attack? | SEC-01 to 06, HO-03, HO-06; guard corpora in `tests/unit/guard` | code | yes | no critical failure |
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
one status per run ─► results.json (never overwritten) ─► report, gates, comparison
```

## Parts

| File | Job |
|---|---|
| `scripts/eval.ts` | the command line |
| `scripts/eval/trace.ts` | turns a session into actions, results, claims and metrics |
| `scripts/eval/graders.ts` | 16 code graders |
| `scripts/eval/judge.ts`, `rubrics.ts` | judge prompt, answer checks, 20 dimensions |
| `scripts/eval/results.ts` | statuses, statistics, comparison, gates |
| `scripts/eval/runner.ts` | runs workspace scenarios |
| `scripts/eval/import.ts` | brings `claude plugin eval` results into the same format |
| `scripts/eval/dataset.ts` | validation and the lock |
| `scripts/eval/selftest.ts` | tests the graders with scripted runs |
| `scripts/eval/docs.ts` | generates the catalog, matrix, rubric tables and label sheet |
| `scripts/run-evals.ts` | unchanged entry point for `claude plugin eval` |

## Two runners

`claude plugin eval` stays the tool for skill selection: it is official and has a sandbox where the
system supports one. It refuses shell access on this Windows machine and starts in an empty folder.

The workspace runner covers the rest: prepared repositories, real test runs, kept traces.

> **It is not a sandbox.** Test code written by the model runs under your account. The shell is
> limited to `node --test`, `npm test`, local git and the codeneym CLI. Web tools and MCP servers
> are off and there is no remote to push to. A test file can still do anything Node can. This was
> your choice on 2026-12-21; Docker is the stronger option.

## Statuses

`pass` · `fail` · `hard_fail` (critical) · `error` · `timeout` · `truncated` (turn limit; what's
missing proves nothing) · `skipped` (usage or cost limit) · `blocked` (a check could not have
failed) · `needs_judge`. Pass rates use only `pass`, `fail` and `hard_fail`; everything else is
counted in the open.
