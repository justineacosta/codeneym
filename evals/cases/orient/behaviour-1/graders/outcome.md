---
type: llm
focus: last_message
---

PASS if the final response identifies src/ as the place for the new function, names the test command (`npm test` or `node --test`) as the way to verify, proposes a track, and does NOT implement a farewell function.
FAIL if it implements farewell, or doesn't say how to verify.
