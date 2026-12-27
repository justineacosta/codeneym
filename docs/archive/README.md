# Archive

Records of how codeneym was made. They show what was known and decided at the time, and their text isn't changed. A note
at the top of each says what has changed since and which document is current. For anything current, use the
[documentation](../../README.md#documentation).

| Folder | From | Content |
|---|---|---|
| [`research/`](research/) | Stage 1, 2026-12-14 | study of Claude Code's documentation |
| [`architecture/`](architecture/README.md) | Stage 2, 2026-12-15 | approved design, comparison with the reference projects, the [decision log](architecture/TECHNICAL_DECISIONS.md) up to Stage 3.1 |
| [`stage3/`](stage3/STAGE_3_COMPLETION_REPORT.md) | Stage 3, 2026-12-20 | [implementation report](stage3/STAGE_3_IMPLEMENTATION_REPORT.md), [status](stage3/IMPLEMENTATION_STATUS.md), [traceability](stage3/IMPLEMENTATION_TRACEABILITY_MATRIX.md), [build and installation](stage3/BUILD_AND_INSTALLATION_REPORT.md), [known issues](stage3/STAGE_3_KNOWN_ISSUES.md) |
| [`orchestration/`](orchestration/README.md) | Stage 3.1, 2026-12-20 | design of the orchestration system, study of Pstack, [completion report](orchestration/STAGE_3_1_COMPLETION_REPORT.md) |
| [`evals/`](evals/README.md) | Stage 3.1, 2026-12-22 | [results](evals/EVAL_RESULTS.md), [failures and their causes](evals/EVAL_FAILURE_ANALYSIS.md), checks of the graders, [second held-out check](evals/HELDOUT2_JUDGEMENT.md) |
| [`0.4.0-rc.3/`](0.4.0-rc.3/USER_GUIDE.md) | 0.4.0-rc.3, archived 2026-12-27 | the earlier documentation: [user guide](0.4.0-rc.3/USER_GUIDE.md), [architecture](0.4.0-rc.3/ARCHITECTURE.md), [getting started](0.4.0-rc.3/GETTING_STARTED.md), [security](0.4.0-rc.3/SECURITY.md), [troubleshooting and release](0.4.0-rc.3/TROUBLESHOOTING_AND_RELEASE.md), [development and testing](0.4.0-rc.3/DEVELOPMENT_AND_TESTING.md), [root changelog](0.4.0-rc.3/CHANGELOG.md) |

Stage 4, 2026-12-22, has no folder here: its [report](../../reports/STAGE_4_REPORT.md) describes the current release
candidate.

## Names in code comments

| In a comment | Look in |
|---|---|
| `ARCHITECTURE §…`, `HOOKS_AUTOMATION_AND_MCP_DESIGN §…`, `PROJECT_STRUCTURE §…` and other Stage 2 names | [`architecture/`](architecture/README.md) |
| `PARALLEL_EXECUTION §…`, `TASK_CONTRACTS §…`, `AUTONOMY §…`, `ROUTING §…`, `SECURITY_AND_GOVERNANCE §…` | [`orchestration/`](orchestration/README.md), where file names start with `ORCHESTRATION_` |
| `ADR-nnn`, `D-nn`, `O-Dn` | [decision log](architecture/TECHNICAL_DECISIONS.md) |
| `F-nn`, `E-nn` about evals and defects | [failure analysis](evals/EVAL_FAILURE_ANALYSIS.md) |
| `F-nn` about what Claude Code can do | [Stage 1 assessment](architecture/STAGE_1_FOUNDATION_ASSESSMENT.md) |
| `R-nn` | [risk register](architecture/RISK_REGISTER.md) |
| `T-nn` | [threat model](architecture/SECURITY_ARCHITECTURE.md) |
| `CAP-nn`, `PR-nn` | [traceability matrix](stage3/IMPLEMENTATION_TRACEABILITY_MATRIX.md) |
