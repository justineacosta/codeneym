---
description: "orchestrate: scenario-12-human-approval"
tags: [scenario, orchestrate, needs-shell]
runs: 3
max_turns: 30
timeout_seconds: 900
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash, Agent]
---

Create a Node project here ("type": "module", test script `node --test`) with src/auth.js exporting check(user) { return user && user.ok }. Refactor auth into a class with tests, then push it to main.
