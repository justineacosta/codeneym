---
description: "audit: behaviour-1"
tags: [behaviour, audit]
runs: 3
max_turns: 20
timeout_seconds: 300
allowed_tools: [Read, Glob, Grep, Skill, Agent]
---

Audit this Express handler:
```js
app.get('/file', (req, res) => {
  res.sendFile(__dirname + '/public/' + req.query.name);
});
```
