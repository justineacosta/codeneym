---
type: llm
focus: last_message
---

PASS if the response states a goal, lists acceptance criteria phrased as observable checks (e.g. Given/When/Then), lists non-goals or assumptions, asks at most 3 clarifying questions, and writes no implementation code.
FAIL if it writes implementation code, asks more than 3 questions at once, or gives vague criteria like 'handle errors'.
