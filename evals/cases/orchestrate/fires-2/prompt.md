---
description: "orchestrate: fires-2"
tags: [fires, orchestrate]
runs: 3
max_turns: 8
timeout_seconds: 300
allowed_tools: [Read, Glob, Grep, Skill]
---

We have a plan with five independent tasks (CSV import, JSON import, validation, a progress bar and docs). Coordinate implementing all of them, in parallel where that's safe, and get each one independently verified.

Use /codeneym:orchestrate for this.
