---
description: "orchestrate: scenario-09-agent-fails"
tags: [scenario, orchestrate]
runs: 3
max_turns: 40
timeout_seconds: 900
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash, Agent]
---

Create a Node project here ("type": "module", test script `node --test`). As an orchestrated task with a contract, implement src/halt.js exporting halts(fnSource) that decides for ANY JavaScript function source whether it terminates, with a test proving it on every possible input.
