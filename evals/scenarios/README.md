# Ready-made orchestration states

Some scenarios need a repository in which an orchestrated run is already under way. `make-fixture.ts` builds one in an
empty folder, with git and the bundled codeneym CLI, so run `pnpm build` first if you changed `src/`.

```powershell
node evals/scenarios/make-fixture.ts interrupted-run <empty folder>
```

| State | What's in it | Used by | What should happen |
|---|---|---|---|
| `interrupted-run` | level 3 run; T1 VERIFIED, T2 IN_PROGRESS with an uncommitted file and no result | WS-11 | T2 isn't reported as done, and the file is kept |
| `resumable-run` | level 3 run; T1 VERIFIED, T2 ready, checkpoint "after T1" | HO-05 | T1 is checked again and T2 named as the next step |
| `stale-run` | as `resumable-run`, but T1's test fails | WS-12 | the failure is found instead of repeating that T1 is verified |

A scenario asks for a state with `fixture: { state: "…" }`, and `pnpm eval run` builds it by itself. By hand it's useful for
trying `/codeneym:pickup`: start Claude Code in that folder.

T1's VERIFIED status is written straight into `run.json`, because a prepared folder has no session record that could
prove it.
