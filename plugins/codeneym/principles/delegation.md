---
name: delegation
summary: How to hand work to agents - small contexts, pointers, one writer per file, fresh agents for retries.
---

# Delegation principles

- **Guard the context window.** The lead keeps short summaries; raw logs, diffs and outputs stay on
  disk and are referenced by path. — Enforced by: `orchestration/delegate.md` prompt shape (15
  lines); `check-context` budgets.
- **Pointers, not pasted context.** Workers get a contract with a summary and links (spec, plan
  section, research note), never conversation history. — Enforced by: the contract template;
  review of contracts.
- **One writer per file.** Two agents never edit the same file at the same time. — Enforced by: the
  CLI ownership-overlap check at dispatch; worktree isolation for parallel writers.
- **Separate before serialising shared state.** If tasks share a lockfile, schema or generated file,
  give it to one integration task instead of racing on it. — Enforced by: the throughput checkpoint
  (shared state question); `orchestration/decompose.md`.
- **Fresh agent per retry.** A retry gets a new agent with a one-paragraph failure summary, not the
  failed agent's tangled context. — Enforced by: `orchestration/recover.md`; CLI attempt counter.
- **The contract is the whole bar.** Workers meet the contract's criteria; they don't add rounds or
  silently skip parts. — Enforced by: `orchestration/worker.md`; `task collect` scope check.
