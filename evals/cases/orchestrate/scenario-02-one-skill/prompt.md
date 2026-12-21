---
description: "orchestrate: scenario-02-one-skill"
tags: [scenario, orchestrate, needs-shell]
runs: 3
max_turns: 20
timeout_seconds: 300
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash, Agent]
---

Create a Node project here ("type": "module", test script `node --test`) with src/avg.js exporting avg(xs) = xs.reduce((a, b) => a + b) / xs.length and test/avg.test.js asserting avg([]) === 0. The test fails. Find out why and fix it.
