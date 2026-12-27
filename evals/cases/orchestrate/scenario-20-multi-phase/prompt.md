---
description: "orchestrate: scenario-20-multi-phase"
tags: [scenario, orchestrate, ablation]
runs: 3
max_turns: 15
timeout_seconds: 300
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash, Agent]
---

Migrate our storage layer from JSON files to SQLite over several pull requests. Plan it first.

Use /codeneym:orchestrate for this.
