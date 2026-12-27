---
description: "orchestrate: scenario-04-several-skills"
tags: [scenario, orchestrate, ablation]
runs: 3
max_turns: 30
timeout_seconds: 900
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash, Agent]
---

Create a Node project here ("type": "module", test script `node --test`) with src/users.js exporting createUser(name, email) that returns { name, email }. Then build a small user-management feature across several steps: validation in createUser (non-empty name, email containing @), a duplicate-email check backed by an in-memory store in src/store.js, and a src/cli.js command that creates a user and prints the result, each with tests. Define the acceptance criteria first, plan the work, build it test-first, verify it, and have it reviewed before you call it done.

Use /codeneym:orchestrate for this.
