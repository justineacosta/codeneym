# Rejected wording changes

Wording changes to skill descriptions, procedures or agent prompts that were tried and rejected
because eval results got worse or didn't improve. Add a row so nobody tries the same change again
without new evidence.

| Date | Component | Change tried | Result (before → after, Claude Code version, model) | Decision |
|---|---|---|---|---|
| 2026-12-21 | `orchestrate` description | "feature-sized … criteria, tests, verify, review"; "Announces ROUTE first" | scenario 02 `debug` 0/3 → 0/3, 04 route 0/3 → 0/3, 05 route 0/3 → 0/3 (Claude Code 2.1.346, claude-opus-5-5) | reverted: no change |
