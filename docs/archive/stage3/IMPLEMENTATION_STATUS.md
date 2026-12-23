# Implementation Status (component by component)

> **Archived record, kept as written.** Status at the end of Stage 3. Current: [coverage per capability](../../../evals/REFERENCE.md#coverage).

Statuses follow the Stage 3 vocabulary. "Static" means the component passes the repository's
checkers; it doesn't mean its behaviour has been evaluated.

## Plugins and configuration

| Component | Location | Status | Evidence |
|---|---|---|---|
| Marketplace (MKT) | `.claude-plugin/marketplace.json` | VERIFIED | validate + isolated install |
| Core plugin manifest (PLG-CORE) | `plugins/codeneym/.claude-plugin/plugin.json` (0.3.0) | VERIFIED | validate, install, `plugin details`: 17 skills, 6 agents, 4 hook events |
| Guard manifest (PLG-GUARD) | `plugins/codeneym-guard/.claude-plugin/plugin.json` (0.1.0) | VERIFIED | validate, install |
| userConfig (UCF) | both manifests | VERIFIED | install reports 3 options each; option env reaches hooks (process test) |
| Project config + schema (PCF, SCH) | `src/lib/config.ts`, `plugins/codeneym/schemas/*.json` | VERIFIED | unit + schema agreement tests |

## Skills (17)

| Skill | Kind | Phase | Status | Notes |
|---|---|---|---|---|
| orient | lifecycle | 2 | IMPLEMENTED — NOT VERIFIED | static OK; 6 eval cases |
| define | lifecycle | 1 | IMPLEMENTED — NOT VERIFIED | static OK; 6 eval cases |
| research | lifecycle | 2 | IMPLEMENTED — NOT VERIFIED | static OK; 6 eval cases |
| plan | lifecycle | 1 | IMPLEMENTED — NOT VERIFIED | static OK; 6 eval cases |
| build | lifecycle | 1 (+3 delegated mode) | IMPLEMENTED — NOT VERIFIED | static OK; 7 eval cases (incl. pressure) |
| test-first | lifecycle | 1 | IMPLEMENTED — NOT VERIFIED | static OK; 7 eval cases |
| debug | lifecycle | 1 | IMPLEMENTED — NOT VERIFIED | static OK; 7 eval cases |
| verify | lifecycle | 1 | IMPLEMENTED — NOT VERIFIED | static OK; 7 eval cases; the stop gate pointing to it was exercised live |
| review | lifecycle | 1 | IMPLEMENTED — NOT VERIFIED | static OK; 6 eval cases |
| respond | lifecycle | 2 | IMPLEMENTED — NOT VERIFIED | static OK; 6 eval cases |
| audit | lifecycle | 2 | IMPLEMENTED — NOT VERIFIED | static OK; 6 eval cases |
| document | lifecycle | 2 | IMPLEMENTED — NOT VERIFIED | static OK; 6 eval cases |
| status | command | 1 | IMPLEMENTED — NOT VERIFIED | CLI `status` VERIFIED |
| doctor | command | 1 | IMPLEMENTED — NOT VERIFIED | CLI `doctor` VERIFIED |
| help | command | 1 | IMPLEMENTED — NOT VERIFIED | static |
| setup | command | 2 | IMPLEMENTED — NOT VERIFIED | CLI `config validate` VERIFIED |
| release | command | 2 | IMPLEMENTED — NOT VERIFIED | static; listing absence of command-only skills shown by SP(c) |

## Agents (6)

| Agent | Tools | Status |
|---|---|---|
| implementer | Read, Grep, Glob, Edit, Write, NotebookEdit, Bash, PowerShell (60 turns) | IMPLEMENTED — NOT VERIFIED (registered; check-agents OK) |
| reviewer | Read, Grep, Glob (30) | IMPLEMENTED — NOT VERIFIED |
| security-auditor | Read, Grep, Glob (40) | IMPLEMENTED — NOT VERIFIED |
| plan-critic | Read, Grep, Glob (15) | IMPLEMENTED — NOT VERIFIED |
| verifier | Bash, PowerShell, Read, Grep, Glob (20, haiku) | IMPLEMENTED — NOT VERIFIED |
| researcher | Read, Grep, Glob, WebFetch, WebSearch (25) | IMPLEMENTED — NOT VERIFIED |

All six appear as `codeneym:<name>` in Claude Code's init event (SP(f) run).

## Hooks, workflow and CLI

| Component | Status | Evidence |
|---|---|---|
| HK-1 session-digest | VERIFIED | contract + process tests; live (SP(d)) |
| HK-2 change-tracker | VERIFIED | contract + process; live |
| HK-3/4 evidence-recorder | VERIFIED (Windows) | contract + process; live Bash and PowerShell payloads (SP(e)); live pass record (SP(d)) |
| HK-5 stop-gate | VERIFIED | contract (advise, enforce, cap, floor, waiver, background) + live block round trip |
| GD-1 bash-guard | VERIFIED (rules) | corpora + process tests; not yet seen in a live prompt |
| GD-2 write-guard | VERIFIED (rules) | corpora + process tests |
| WF-1 review-lenses | IMPLEMENTED — NOT VERIFIED | registers (SP(f)); not executed; D-04 |
| CLI (8 commands) | VERIFIED | 20 contract tests against the bundled CLI |

## References, templates, docs

| Component | Status |
|---|---|
| 8 references, 7 templates | IMPLEMENTED (linked from skills; link check passes) |
| User docs (10 pages), contributor docs (2), evals README, READMEs | IMPLEMENTED (link check; command reference generated and checked for freshness) |

## Development infrastructure

| Component | Status |
|---|---|
| Build (esbuild, 7 bundles, 18–43 KB each) | VERIFIED |
| Static checks (contract, skills, agents, context, links, command reference, dist freshness) | VERIFIED |
| Tests: 212 (unit, contract, process) | VERIFIED on Windows, 3 consecutive green runs |
| Smoke install script | VERIFIED |
| Eval suite (76 cases) + runner | IMPLEMENTED — NOT VERIFIED |
| CI workflows (`ci.yml`, `evals.yml`) | IMPLEMENTED — NOT VERIFIED (not pushed) |
| Release process | IMPLEMENTED — NOT VERIFIED (manual checklist; D-14) |
