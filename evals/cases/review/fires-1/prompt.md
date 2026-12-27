---
description: "review: fires-1"
tags: [fires, review]
runs: 3
max_turns: 8
timeout_seconds: 300
allowed_tools: [Read, Glob, Grep, Skill]
---

Review this change before I merge it:
```diff
- if (user.age > 18) allow()
+ if (user.age >= 18) allow()
```

Use /codeneym:review for this.
