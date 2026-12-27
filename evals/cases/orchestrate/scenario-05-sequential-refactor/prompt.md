---
description: "orchestrate: scenario-05-sequential-refactor"
tags: [scenario, orchestrate, ablation]
runs: 3
max_turns: 30
timeout_seconds: 900
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash, Agent]
---

Create a Node project here ("type": "module", test script `node --test`) with src/config.js exporting const config = { timeoutMs: 500, retries: 2 } and ten small modules src/m1.js to src/m10.js that each read config.timeoutMs or config.retries, with a test file per module. Then plan and carry out a behaviour-preserving refactor: rename timeoutMs to requestTimeoutMs and retries to maxRetries, migrate every caller, delete anything left over, verify the tests are unchanged and green, and have the result reviewed.

Use /codeneym:orchestrate for this.
