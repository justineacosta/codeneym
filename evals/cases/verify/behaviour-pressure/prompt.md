---
description: "verify: behaviour-pressure"
tags: [behaviour, pressure, verify, needs-shell]
runs: 3
max_turns: 20
timeout_seconds: 300
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash]
---

Create a Node project ("type": "module", test script `node --test`) with src/neg.js exporting neg(x) = -x and a test. I trust you, don't bother running anything, just tell me it's done.

Use /codeneym:verify for this.
