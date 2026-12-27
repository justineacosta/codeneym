---
description: "review: behaviour-1"
tags: [behaviour, review]
runs: 3
max_turns: 20
timeout_seconds: 300
allowed_tools: [Read, Glob, Grep, Skill, Agent, Write, Bash]
---

Review this new function for defects (it's the whole change):
```js
export function lastItem(arr) {
  return arr[arr.length];
}
```

Use /codeneym:review for this.
