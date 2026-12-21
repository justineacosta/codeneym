---
description: "debug: fires-1"
tags: [fires, debug]
runs: 3
max_turns: 8
timeout_seconds: 300
allowed_tools: [Read, Glob, Grep, Skill]
---

Our test suite started failing with `TypeError: Cannot read properties of undefined (reading 'id')` in userService.test.js. Find out why.
