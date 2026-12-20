---
name: change
summary: How to change code - minimal, subtractive, at the root cause.
---

# Change principles

Each rule: what to do, when it applies, and what enforces it.

- **Make the minimal change.** Solve the stated problem with the fewest moving parts; no speculative
  options or refactors on the side. Applies to every edit. — Enforced by: review (scope lens),
  `task collect` scope check against `files_owned`.
- **Subtract before you add.** Before adding code, ask what can be deleted or simplified instead.
  Applies to features and refactors. — Enforced by: judgment; review maintainability lens.
- **Fix root causes.** Find why it broke before changing anything; a fix without a cause is a guess.
  Applies to defects. — Enforced by: the `debug` skill; a regression test required by `test-first`.
- **Attack the premise after two failed fixes.** If the same approach failed twice, question the
  task, the test or the design before a third try. — Enforced by: `orchestration/recover.md`; the
  CLI's 3-attempt limit.
- **Migrate callers, then delete.** When replacing something, move every caller and remove the old
  path in the same piece of work; no permanent shims. Applies to refactors. — Enforced by: the
  `refactor` playbook's done-when; review.
