# Severity scale for findings

Every review or audit finding gets exactly one severity. Grade the **impact if shipped as is**,
not the effort to fix.

| Severity | Definition | Examples | Merge? |
|---|---|---|---|
| **Blocker** | Breaks correctness, security or data integrity for realistic inputs; or violates an explicit requirement | SQL injection; data loss on retry; crash on empty input that users will hit; acceptance criterion not met | No |
| **Major** | Wrong behaviour in a plausible case, a missing test for changed behaviour, or a design problem that will cost real rework soon | off-by-one at a boundary; error swallowed so failures look like success; race on concurrent writes; new branch with no test | Not without fixing or explicit user acceptance |
| **Minor** | Works, but is fragile, unclear or inconsistent in a way a maintainer will trip over | confusing name; duplicated logic; missing edge-case test for an unlikely input; unclear error message | Yes, list it |
| **Nit** | Preference or polish with no behavioural effect | formatting the linter didn't catch; wording in a comment | Yes, optional |

## Rules

- **Every Blocker, Major and Minor needs a concrete case**: an input or state, the file:line, and
  the wrong result it produces. No case → no finding (at most a question under "Declined to
  judge").
- Style preferences are never above Nit.
- Don't inflate: one real Major is more useful than five invented Blockers.
- Zero findings is a valid result. Say what you checked.
- Security findings at Blocker or Major need an exploit path or proof of concept.
- When lenses or reviewers report the same defect, keep one finding with the highest severity.

## Verdict

- `VERDICT: APPROVE`: no open Blocker or Major.
- `VERDICT: CHANGES_REQUESTED`: at least one open Blocker or Major.
- `VERDICT: BLOCKED`: the review couldn't be done (package unreadable, contract missing). Say why.
