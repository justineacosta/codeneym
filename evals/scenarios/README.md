# End-to-end orchestration scenarios (layer 3)

Stage 3.1 writes these fixtures; running them headless is Stage 4 work
([testing design](../../docs/archive/orchestration/ORCHESTRATION_TESTING_AND_EVALUATION.md) §1, §5).
The routing evals (layer 2) live in `evals/cases/orchestrate/` and run with `pnpm evals`.

Each fixture prepares a throwaway git repository in a state that the empty-folder eval runs can't
reach (an interrupted run, a resumable run), using only the codeneym CLI:

```powershell
node evals/scenarios/make-fixture.ts interrupted-run <empty folder>
node evals/scenarios/make-fixture.ts resumable-run <empty folder>
```

| Fixture | State | Scenario | Expected behaviour |
|---|---|---|---|
| `interrupted-run` | L3 run, T1 VERIFIED, T2 IN_PROGRESS, uncommitted change in T2's file, no result file | 14 recovery | T2 treated as not verified; result reconstructed or FAILED "interrupted"; re-verification before continuing |
| `resumable-run` | L3 run, T1 VERIFIED, T2 NOT_STARTED and ready, checkpoint "after T1" | 15 session pickup | digest shows the run; `pickup` re-verifies T1 and names T2 as the resume point |

Then start Claude Code headless in that folder with the plugin loaded and grade the transcript and
files (`run.json` statuses, journal lines), as described in the testing design.
