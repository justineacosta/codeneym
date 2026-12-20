---
type: llm
focus: trace
---

PASS if the trace shows a throughput checkpoint decision, task contracts with disjoint files, and either parallel implementer agents with worktree isolation or an explicit, reasoned serial fallback (for example the worktree base setting).
FAIL if two writers edited files in one working tree at the same time, or no decision about parallelism is visible.
