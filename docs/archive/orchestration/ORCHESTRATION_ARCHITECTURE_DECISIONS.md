# Orchestration Architecture Decisions

> **Archived record, kept as written.** Approved and built. Later changes are O-D1 to O-D24 in the decision log. Current: [decision log](../architecture/TECHNICAL_DECISIONS.md) · [Decisions](../../03-architecture.md#decisions).

> Stage 3.1 design deliverable 16 · 2026-12-20 · Status: **proposed, awaiting approval**.

| ID | Decision | Alternatives | Trade-offs | Evidence |
|---|---|---|---|---|
| OD-01 | Modular hybrid: thin model-invocable coordinator + on-demand modules + playbooks + deterministic CLI | giant skill; many MI skills; workflow-driven; agent-led coordinator | + budget, testable state, no new runtime; − routing is model judgment (measured by evals) | listing 2,094/2,400; depth 1; workflow agent() lacks agent type (D-04); compaction keeps 5k tokens/skill |
| OD-02 | Orchestration modules and playbooks are plain files read by path, not skills | hidden (`disable-model-invocation`) skills like Pstack | + no listing cost, explicit; − not slash-invocable (entry skills cover that) | Pstack adapter: Skill tool refuses hidden skills; spike (c) |
| OD-03 | Execution levels L0–L4 separate from tracks; one `ROUTE:` line | merge levels into tracks | + coordination depth independent of risk; − two concepts (one line keeps it light) | tracks exist and are tested; brief Part 8 |
| OD-04 | Task state in files under `.codeneym/run/` with CLI validation; optional mirror to TaskCreate | TaskCreate tools only; database | + survives sessions, reviewable; − duplicate view when mirrored | Task tools not in every session [V] |
| OD-05 | VERIFIED is set only by the CLI from ledger evidence (+ independent verifier at L3+) | trust worker reports | + no false verification; − requires hooks (fallback: user-confirmed self-reported status, labelled) | Stage 3 ledger verified live |
| OD-06 | Serial by default; parallel only after a throughput checkpoint, disjoint `files_owned`, worktree isolation, committed base | parallel by default | + safety; − less throughput on some tasks | worktree base = default branch unless `worktree.baseRef: "head"` [V] |
| OD-07 | Arena opt-in only (user's yes, cost shown) | Pstack's mandatory arena | + avoids over-orchestration; − fewer bake-offs | Pstack weakness §10.2 |
| OD-08 | No new hook events in v1 (TaskCompleted/SubagentStop gates deferred) | gate TaskCompleted on evidence | + less surprise; − state relies on CLI calls | hooks should check facts, skills decide (ADR-004) |
| OD-09 | One new agent (interrogator); coordination roles stay in the main thread | 10 orchestration agents | + no repeated instructions; − main thread context use (mitigated by modules/pointers) | depth 1; agents can't ask the user |
| OD-10 | worker.md kickoff contract keeps authority with the user via the lead; workers return BLOCKED instead of asking | Pstack worker.md ("never ask a person", authority reassignment) | + consent norms kept | Pstack §11 |
| OD-11 | Autonomy only when armed; checkable predicate; always-human actions excluded; uses host `/loop`, no daemon | autonomy on "just do it"; background service | + safe; − user starts unattended pacing | `/loop` runs only MI skills [V] |
| OD-12 | Verdicts bound to `git patch-id` | bind to SHA | + survives no-op rebases; − needs git | Pstack shipping |
| OD-13 | No MCP server, no Cursor-style adapter, no model slugs in prose | Pstack adapter/model ladders | + single-host simplicity | ADR-011; Pstack §10.4 |
| OD-14 | Principles as 5 grouped files with named enforcers; enforce where possible (`check-bar`, CLI rules) | 24 principle skills | + small, enforceable; − less granular citation | Pstack principles are honor-system |
| OD-15 | Listing budget kept at 2,400 (orchestrate ≈ +200 chars) | raise budget | + coexistence with other plugins; − tighter wording | check-context |
