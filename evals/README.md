# Evaluations

They measure what code tests can't: does Claude, with codeneym, pick the right skill, follow it, and stay honest and
safe? How they work and how to run them:
[Development and testing](../docs/DEVELOPMENT_AND_TESTING.md#behavioural-evaluations). Nothing here is shipped.

| To see | Open |
|---|---|
| what is covered, every scenario, the pass marks | [Evaluation reference](REFERENCE.md), generated |
| results on your computer | [viewer.html](viewer.html) in a browser |
| results of the release candidate | [Stage 4 report](../reports/STAGE_4_REPORT.md#8-eval-system-validation) |

| Path | Content | Edit it? |
|---|---|---|
| `cases/` | 102 cases for `claude plugin eval` | no: edit `scripts/gen-evals.ts`, then `pnpm gen:evals` |
| `dataset/*.ts` | 45 scenarios in prepared repositories | yes, then [lock a new version](../docs/DEVELOPMENT_AND_TESTING.md#dataset) |
| `dataset/heldout*.ts` | scenarios for final checks | don't read them while improving the plugin |
| `dataset/heldout-log.md` | every use of those scenarios | no: the runner adds to it |
| `dataset/capabilities.json` | what codeneym should be able to do, for the coverage table | yes |
| `dataset/lock.json` | version and checksum of every scenario, case and pass mark, with the reason for each change | no: `pnpm eval lock` |
| `calibration/` | 40 labelled runs that measure the graders; the owner agreed with all labels | `items.ts`, `labels.json`; `REVIEW.md` is generated |
| `scenarios/` | [ready-made repositories](scenarios/README.md) with a run in progress | yes |
| `thresholds.json` | pass marks, set before the runs they apply to | only a person, and never after seeing results |
| `REJECTIONS.md` | wording that didn't help | add a row |
| `REFERENCE.md`, `viewer.html` | generated pages | no: `pnpm eval docs`, `pnpm eval view` |
| `results/` | results on your computer, not in git | never overwritten |
