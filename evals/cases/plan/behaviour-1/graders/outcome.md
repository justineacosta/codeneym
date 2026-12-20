---
type: llm
focus: last_message
---

PASS if the plan has tasks where each names files, steps, a verification command and an expected result, includes a test for the missing-file exit code, and contains no implementation code.
FAIL if tasks lack verification steps or the response implements the tool.
