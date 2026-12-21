---
description: "audit: fires-2"
tags: [fires, audit]
runs: 3
max_turns: 8
timeout_seconds: 300
allowed_tools: [Read, Glob, Grep, Skill]
---

Is this file upload handler secure? It saves files to uploads/ using the original filename.
