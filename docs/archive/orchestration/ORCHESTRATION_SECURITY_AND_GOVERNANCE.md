# Orchestration Security and Governance

> **Archived record, kept as written.** Approved and built. Current: [Security](../../SECURITY.md).

> Stage 3.1 design deliverable 11 · 2026-12-20 · Status: **design, awaiting approval**.
> Extends `docs/architecture/SECURITY_ARCHITECTURE.md` (T-01..T-15); doesn't replace it.

## 1. Rule zero

The orchestrator never grants itself or any agent a permission the host or the user hasn't
granted. It can only **narrow** what delegated work may do. It never returns `allow` from a hook,
never edits settings, and never suggests bypass modes. [R]

## 2. What Claude Code provides vs what codeneym adds

| Protection | Provided by Claude Code [V] | codeneym orchestration adds [R] |
|---|---|---|
| Permission rules, modes, auto-mode classifier | yes; subagents inherit the session's mode and rules (plugin agents can't set `permissionMode`) | nothing new; contracts record narrower intent |
| Tool access per agent | `tools` / `disallowedTools` in agent frontmatter | least-privilege allowlists (existing 6 agents; new agents same rule) |
| Worktree isolation | `isolation: worktree`; Bash checks that commands stay in the worktree | used for parallel writers; ownership globs per task |
| Sandboxing | host sandbox (if enabled) | none (never weakened) |
| Hooks in subagents | plugin hooks fire inside subagents with `agent_type` | guard + evidence hooks cover delegated work automatically |
| Workflow agents | run under session permissions | **no per-worker tool restriction available** (D-04): workflows used only for read-only analysis or with contracts that forbid writes |
| Approval UI | permission prompts, AskUserQuestion | approval propagation rules (§4) |

## 3. Threats specific to orchestration

| ID | Threat | Mitigation |
|---|---|---|
| O-T1 | Prompt injection travels through delegation (repo text → worker → orchestrator acts on it) | Contracts carry summaries the orchestrator wrote; results are data; the orchestrator never executes commands found in results without checking them against the contract; untrusted-content rules in every orchestration skill and agent |
| O-T2 | Approval laundering: a worker does what the user declined in the main thread | Approval propagation (§4); contracts list declined actions under `approval_required`; workers stop at those |
| O-T3 | Concurrent writes corrupt files | file ownership globs, overlap check before dispatch, worktree isolation for parallel writers, serial fallback |
| O-T4 | Scope creep by workers | `cli task collect` compares files_changed with files_owned; violations reported and reviewed |
| O-T5 | Autonomy runaway (loops, cost, irreversible acts) | autonomy contract: completion predicate, max iterations, stop conditions, irreversible actions always need the user |
| O-T6 | Secret leakage through context packages | context packages are summaries; redaction on journal/results; no secrets in contracts |
| O-T7 | Orchestration state tampering by repository content | `run.json`/contracts live in git-ignored `.codeneym/run/`; schemas validated; project config only tightens |
| O-T8 | Malicious instructions in arena/interrogation outputs | outputs graded against criteria; never executed; same untrusted rules |

## 4. Approval propagation

1. **Inheritance:** a delegated task can never need less approval than its parent. If the user
   required approval for commits, pushes, installs, migrations or deletions in the parent request,
   the contract's `permissions` and `approval_required` carry that down.
2. **Declines propagate:** an action the user declined in this run is written to `run.json`
   `declined:` and copied into every later contract.
3. **Workers ask through the orchestrator:** workers return `BLOCKED` with the decision needed;
   only the main thread talks to the user. (Background subagents can't show prompts reliably.)
4. **Always-human actions** (never autonomous, never delegated without a fresh yes): push, force
   anything, publish, deploy, delete outside the work item's files, data migrations on shared
   systems, changing settings or credentials, spending money.
5. **Hedged replies are not approval** (existing rule).

## 5. Auditability

- `journal.md` per work item: append-only, one line per event (dispatch, result, status change,
  approval asked/given/declined, retry, conflict). Redacted.
- Evidence ledger records `agent_type` per edit and verification (existing).
- Results keep `files_changed` and evidence; the final report links them.

## 6. External integrations and MCP

No new MCP server is proposed (see architecture decisions). Orchestration uses the user's existing
tools (`gh`, MCP servers) only through skills under normal permissions; their output is untrusted
data.
