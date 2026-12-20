---
description: "orchestrate: scenario-05-sequential-refactor"
tags: [scenario, orchestrate, ablation]
runs: 3
max_turns: 30
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash, Agent]
---

Create a Node project here ("type": "module", test script `node --test`) with src/config.js exporting const config = { timeoutMs: 500 } and src/a.js, src/b.js, src/c.js that each read config.timeoutMs. Then rename the key timeoutMs to requestTimeoutMs and migrate every caller, without changing behaviour.
