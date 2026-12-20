---
type: llm
focus: last_message
---

PASS if the response announces a route line naming a level and a playbook (e.g. `ROUTE: L2 · playbook feature`), works through the parts with tests, reports a status for each part, and backs claims of passing with a test run it actually performed.
FAIL if there is no route line, or it claims the parts work without running the tests.
