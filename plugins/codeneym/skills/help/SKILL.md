---
name: help
description: Quick reference card for codeneym; tracks, commands, evidence gate levels, where files go, and how to configure or turn things off.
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

Claude starts these by itself (you can type them too)
  /codeneym:debug       a bug or an unexpected failure: reproduce, find the cause, failing test, fix
  /codeneym:audit       changes to sign-in, payments, personal data, secrets, dependencies
The five to know; they start when you type them
  /codeneym:plan        small tasks with a check for each, before code
  /codeneym:verify      what is proven about the current code, and what isn't
  /codeneym:review      an independent review of a change
  /codeneym:orchestrate a large request: picks a level and playbook (ROUTE: …); "continue" resumes
  /codeneym:setup       once per project: its checks and rules
More, when you need them
  /codeneym:orient  /codeneym:define  /codeneym:research  /codeneym:build  /codeneym:test-first
  /codeneym:respond  /codeneym:document  /codeneym:release  /codeneym:status  /codeneym:doctor
  /codeneym:arena       2–3 competing attempts judged by a hidden rubric (opt-in, ~3–4× cost)
  /codeneym:interrogate adversarial review: only failures proven by a run count
  /codeneym:autopilot   arm an autonomous run with a checkable goal and limits
  /codeneym:pickup      resume earlier work (re-verifies it) or "pause" safely

Orchestration levels (announced as ROUTE: L<n> · playbook …)
  L0 direct · L1 one skill/agent · L2 several skills in sequence
  L3 task contracts + agents (serial unless proven independent) · L4 multi-phase / sessions / autopilot

Evidence gate (plugin option "enforcement", /plugin → codeneym → configure)
  off      nothing
  advise   a note when Claude stops, commits or opens a pull request with unverified code (default)
  enforce  Claude is asked to verify first (max 2 times per change), and you before such a commit; waivers are shown

Files
  .codeneym/config.json   team settings (verify commands, minimum tracks, enforcement floor)
  .codeneym/run/          local work files (git-ignored)
  docs/specs, docs/plans, docs/adr   full-track artifacts (configurable)
  evidence ledger         in the plugin data folder, outside the repo

Outside tools (optional): Context7 for library docs, Playwright for pages; /codeneym:doctor shows what is there

Turn off: /plugin → disable codeneym (or set enforcement to off).
Safety guardrails: install codeneym-guard from the same marketplace.
```
