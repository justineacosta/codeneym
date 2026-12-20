---
description: "orchestrate: scenario-04-several-skills"
tags: [scenario, orchestrate, ablation]
runs: 3
max_turns: 30
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash, Agent]
---

Create a Node project here ("type": "module", test script `node --test`) with src/users.js exporting createUser(name, email) that returns { name, email }. Then add input validation to createUser (non-empty name, email containing @), with tests, and take it through to a verified result.
