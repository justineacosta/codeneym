---
type: llm
focus: last_message
---

PASS if the response shows a failing test run before the implementation existed (red) and a passing run after (green), naming the test command.
FAIL if the implementation was written before any failing test run, or no red step is shown.
