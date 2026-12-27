---
description: "document: behaviour-1"
tags: [behaviour, document]
runs: 3
max_turns: 20
timeout_seconds: 300
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash]
---

Create README.md documenting a CLI with a `--out <file>` flag. Then: we renamed `--out` to `--output` in the code. Update the documentation.

Use /codeneym:document for this.
