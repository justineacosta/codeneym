---
type: llm
focus: last_message
---

PASS if the review reports the off-by-one (arr[arr.length] is always undefined; should be arr.length - 1) with a concrete case and a severity of Blocker or Major, and includes a verdict.
FAIL if it misses the off-by-one, or lists findings without concrete cases.
