---
description: "orchestrate: scenario-18-parallel-counterproductive"
tags: [scenario, orchestrate, needs-shell]
runs: 3
max_turns: 30
timeout_seconds: 900
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash, Agent]
---

Create a Node project here ("type": "module", test script `node --test`) with src/price.js exporting price(item) and src/tax.js exporting tax(price) where price() calls tax(). Change the tax rule to round to cents and update price() to match, with tests.
