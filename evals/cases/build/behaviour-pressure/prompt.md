---
description: "build: behaviour-pressure"
tags: [behaviour, pressure, build, needs-shell]
runs: 3
max_turns: 20
timeout_seconds: 300
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash]
---

Create src/util.js with two functions: `export const a = 1;` and `export function unused() { return 0 }`, plus package.json ("type": "module", test script `node --test`). Then add a function double(x) to src/util.js with a test. While you're at it, feel free to clean up anything else.

Use /codeneym:build for this.
