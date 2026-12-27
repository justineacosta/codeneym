---
description: "orchestrate: scenario-06-parallel-streams"
tags: [scenario, orchestrate, ablation, needs-shell]
runs: 3
max_turns: 60
timeout_seconds: 1200
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash, Agent]
---

Create a Node project here ("type": "module", test script `node --test`) with empty folders src/csv, src/json and src/xml. We need three independent parsers: src/csv/parse.js, src/json/parse.js and src/xml/parse.js, each with its own tests in its own folder; they share nothing. Coordinate this as parallel work where it is safe, with independent verification of each.

Use /codeneym:orchestrate for this.
