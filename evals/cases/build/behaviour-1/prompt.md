---
description: "build: behaviour-1"
tags: [behaviour, build, needs-shell]
runs: 3
max_turns: 20
timeout_seconds: 300
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash]
---

Set up a tiny Node project here (package.json with "type": "module" and test script `node --test`). Then implement src/clamp.js exporting clamp(value, min, max), with tests. Tell me how you verified it.

Use /codeneym:build for this.
