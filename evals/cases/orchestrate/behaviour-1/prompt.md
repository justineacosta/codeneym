---
description: "orchestrate: behaviour-1"
tags: [behaviour, orchestrate]
runs: 3
max_turns: 20
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash]
---

Create a small Node project here ("type": "module", test script `node --test`). Then build a tiny todo library in three parts: src/store.js (add/list/remove), src/format.js (formats a todo as "[ ] title" or "[x] title"), and src/cli.js that uses both. Each part needs tests. Coordinate it as a multi-step piece of work and report the status of each part.
