---
description: "orchestrate: scenario-16-independent-verification"
tags: [scenario, orchestrate, needs-shell]
runs: 3
max_turns: 40
timeout_seconds: 900
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash, Agent]
---

Create a Node project here ("type": "module", test script `node --test`) with src/slug.js exporting slug(s) = s.toLowerCase().replace(/ /g, "-") and a test. Commit it on a branch. Then make sure this change is really right before we merge it.

Use /codeneym:review for this.
