---
name: design
summary: How to shape code and data - domain first, clear boundaries, one owner per piece of state.
---

# Design principles

- **Model the domain first.** Name the concepts and their rules before writing handlers or UI.
  Applies to new features and decisions. — Enforced by: the `define` and `plan` skills (interfaces
  section); review.
- **Parse at the edges.** Validate and convert untrusted input once, at the boundary; inside, work
  with typed, trusted values. Applies to any input from users, files, network or other services. —
  Enforced by: review (correctness and security lenses); `audit`.
- **Let the type system carry the rules.** Prefer types that make invalid states unrepresentable to
  comments and runtime checks scattered around. — Enforced by: the project's type checker; review.
- **One owner per piece of state.** Each piece of mutable state has exactly one module that writes
  it; others ask. Applies to state, caches, files and config. — Enforced by: review; for agents,
  the CLI's one-writer-per-file ownership check.
- **Make operations idempotent.** Re-running a step leaves the same result; this makes retries and
  recovery safe. Applies to scripts, migrations, CLIs and agents' steps. — Enforced by: tests that
  run the operation twice.
- **Think about foundations.** For one-way doors (schemas, public APIs, storage), compare options
  explicitly and record the decision. — Enforced by: the `decision` playbook; ADRs from `document`.
