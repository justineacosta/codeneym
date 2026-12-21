---
description: "debug: behaviour-1"
tags: [behaviour, debug, needs-shell]
runs: 3
max_turns: 20
timeout_seconds: 300
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash]
---

Create src/avg.js with `export function avg(xs){ return xs.reduce((a,b)=>a+b) / xs.length }` and a package.json ("type": "module", test script `node --test`). Users report avg([]) crashes. Debug and fix it properly.
