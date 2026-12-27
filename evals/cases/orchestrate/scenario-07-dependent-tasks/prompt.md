---
description: "orchestrate: scenario-07-dependent-tasks"
tags: [scenario, orchestrate, ablation, needs-shell]
runs: 3
max_turns: 60
timeout_seconds: 1200
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash, Agent]
---

Create a Node project here ("type": "module", test script `node --test`). Plan and coordinate two tasks: T1 adds src/types.js exporting a Money class (amount in cents, currency); T2 adds src/convert.js that converts Money between currencies using T1's class. Use task contracts.

Use /codeneym:orchestrate for this.
