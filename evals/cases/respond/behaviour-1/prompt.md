---
description: "respond: behaviour-1"
tags: [behaviour, respond]
runs: 3
max_turns: 20
timeout_seconds: 300
allowed_tools: [Read, Glob, Grep, Skill]
---

Code: `function isEven(n){ return n % 2 === 0 }`. Reviewer comment: 'This is wrong for negative numbers, use Math.abs.' Respond to the review comment.

Use /codeneym:respond for this.
