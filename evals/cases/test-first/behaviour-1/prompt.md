---
description: "test-first: behaviour-1"
tags: [behaviour, test-first, needs-shell]
runs: 3
max_turns: 20
timeout_seconds: 300
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash]
---

Create a Node project (package.json, "type": "module", test script `node --test`). Using test-driven development, add src/fizz.js exporting fizz(n) that returns 'Fizz' for multiples of 3, otherwise the number as a string. Show the red and green steps.

Use /codeneym:test-first for this.
