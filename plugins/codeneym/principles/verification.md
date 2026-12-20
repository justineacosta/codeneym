---
name: verification
summary: How to know it works - on the real artifact, by someone other than the author, with numbers explained.
---

# Verification principles

- **Prove it on the real artifact.** Run the actual build, test, binary or page; a reasoning chain
  isn't evidence. Applies to every claim of done. — Enforced by: hooks and the evidence ledger; the
  stop gate; the CLI refusing VERIFIED without a ledger pass.
- **Sequence work into verifiable units.** Each step ends with a check that can fail. Applies to
  plans and tasks. — Enforced by: contracts require `## Verification`; `task validate`.
- **Test behaviour, not implementation.** Tests describe what the user or caller sees, so refactors
  don't break them. — Enforced by: the `test-first` skill; review checklist.
- **Explain the number.** A measurement comes with its method, sample size and variance; an
  unexplained change is not a result. Applies to performance and evals. — Enforced by: the
  `performance` playbook's reply contract.
- **Inconclusive is not a pass.** A check that couldn't run, timed out or gave no signal is
  NOT CHECKED, said plainly. — Enforced by: the status model; `orchestration/report.md`.
- **The author is not the verifier.** At L3+ someone other than the author approves each task. —
  Enforced by: the CLI (`set-status VERIFIED` needs an approving verdict by someone other than the
  task's owner).
- **Don't lower the bar.** No new skipped tests, suppressions or deleted tests to make a check pass.
  — Enforced by: `cli check-bar`; review.
