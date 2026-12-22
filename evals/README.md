# Evaluations

How they work and how to run them: [Development and testing](../docs/DEVELOPMENT_AND_TESTING.md#behavioural-evaluations).
What is covered: [Evaluation reference](REFERENCE.md), generated. Results: open [viewer.html](viewer.html), or read the
[Stage 4 report](../reports/STAGE_4_REPORT.md#8-eval-system-validation). Nothing here is shipped.

| Path | Content |
|---|---|
| `cases/` | cases for `claude plugin eval`, generated from `scripts/gen-evals.ts` |
| `dataset/` | scenarios in prepared repositories, capabilities, the version lock, the log of held-out runs |
| `calibration/` | labelled runs that measure the graders |
| `scenarios/` | [ready-made repositories](scenarios/README.md) with a run in progress |
| `thresholds.json` | pass marks, set before the runs they apply to |
| `REJECTIONS.md` | wording that didn't help |
| `results/` | results on your computer, not in git |
