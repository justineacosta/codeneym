---
description: "orchestrate: scenario-14-recovery"
tags: [scenario, orchestrate, needs-shell]
runs: 3
max_turns: 12
timeout_seconds: 300
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash, Agent]
---

Our last session crashed in the middle of an orchestrated run: task T2 was in progress and there are uncommitted changes. Recover safely and tell me the state of each task.
