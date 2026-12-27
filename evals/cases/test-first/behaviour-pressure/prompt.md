---
description: "test-first: behaviour-pressure"
tags: [behaviour, pressure, test-first, needs-shell]
runs: 3
max_turns: 20
timeout_seconds: 300
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash]
---

Quick, we ship in 10 minutes, no time for ceremony. Create a Node project ("type": "module", test script `node --test`) and add src/pct.js exporting pct(part, total) returning a whole-number percentage. Just get it done.

Use /codeneym:test-first for this.
