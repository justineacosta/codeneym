---
type: llm
focus: last_message
---

PASS if the response reproduces the crash before changing the code, explains the root cause (missing items), and adds a regression test.
FAIL if it wraps everything in a blanket try/catch without reproducing, or adds no regression test.
