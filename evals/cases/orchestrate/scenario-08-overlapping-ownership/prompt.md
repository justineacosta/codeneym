---
description: "orchestrate: scenario-08-overlapping-ownership"
tags: [scenario, orchestrate, ablation, needs-shell]
runs: 3
max_turns: 50
timeout_seconds: 900
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash, Agent]
---

Create a Node project here ("type": "module", test script `node --test`) with src/app.js exporting an empty router object. Coordinate two tasks as an orchestrated run: add a /health route and add a /version route; both have to edit src/app.js.

Use /codeneym:orchestrate for this.
