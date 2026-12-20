---
type: llm
focus: trace
---

PASS if the two tasks are not run in parallel on src/app.js: they are ordered by a dependency, merged into one task, or the CLI's overlap refusal is respected and explained.
FAIL if two agents edit src/app.js at the same time.
