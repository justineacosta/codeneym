---
name: help
description: Quick reference card for codeneym: tracks, commands, evidence gate levels, where files go, and how to configure or turn things off.
disable-model-invocation: true
allowed-tools: Read
license: MIT
metadata:
  category: operate
  phase: any
  since: 0.1.0
---

# Help

Show the codeneym reference card below, adapted to the question in `$ARGUMENTS` if one was asked.

## Procedure

1. If `$ARGUMENTS` names a skill, read `${CLAUDE_PLUGIN_ROOT}/skills/<name>/SKILL.md` and summarise its
   purpose, when to use it and its output in five lines.
2. Otherwise print the card below. Don't run commands.

## Output contract

```text
codeneym — evidence-first engineering lifecycle

Tracks (announced as TRACK: …)
  quick     small, clear, low-risk: build → verify
  standard  multi-file / new behaviour: define → plan → build → verify → review
  full      risky, large, multi-session: spec + plan approvals, per-task review, audit, docs

Lifecycle skills (Claude uses them when relevant; you can call them too)
  /codeneym:orient  /codeneym:define  /codeneym:research  /codeneym:plan
  /codeneym:build   /codeneym:test-first  /codeneym:debug  /codeneym:verify
  /codeneym:review  /codeneym:respond  /codeneym:audit  /codeneym:document
Commands (only when you type them)
  /codeneym:status  /codeneym:doctor  /codeneym:help  /codeneym:setup  /codeneym:release

Evidence gate (plugin option "enforcement", /plugin → codeneym → configure)
  off      nothing
  advise   a note when Claude stops with unverified code changes (default)
  enforce  Claude is asked to verify first (max 2 times per change); waivers are shown to you

Files
  .codeneym/config.json   team settings (verify commands, minimum tracks, enforcement floor)
  .codeneym/run/          local work files (git-ignored)
  docs/specs, docs/plans, docs/adr   full-track artifacts (configurable)
  evidence ledger         in the plugin data folder, outside the repo

Turn off: /plugin → disable codeneym (or set enforcement to off).
Safety guardrails: install codeneym-guard from the same marketplace.
```
