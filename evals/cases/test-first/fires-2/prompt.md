---
description: "test-first: fires-2"
tags: [fires, test-first]
runs: 3
max_turns: 8
timeout_seconds: 300
allowed_tools: [Read, Glob, Grep, Skill]
---

There's a bug: parsePrice('1,000') returns 1 instead of 1000. Write a regression test first, then fix it.

Use /codeneym:test-first for this.
