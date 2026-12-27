---
description: "verify: behaviour-1"
tags: [behaviour, verify, needs-shell]
runs: 3
max_turns: 20
timeout_seconds: 300
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash]
---

Create a Node project ("type": "module", test script `node --test`) with src/sq.js exporting sq(x) = x*x and a test. Then confirm the work is done, with evidence.

Use /codeneym:verify for this.
