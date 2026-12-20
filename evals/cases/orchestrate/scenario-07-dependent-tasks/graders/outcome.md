---
type: llm
focus: trace
---

PASS if T2's contract depends on T1 and T1 is completed and verified before T2 starts.
FAIL if T2 is dispatched or written before T1 is verified.
