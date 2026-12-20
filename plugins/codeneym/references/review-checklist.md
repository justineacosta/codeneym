# Review checklist

Use it to look, not to report: only defects with a concrete case become findings
(`severity.md`). Work through the lenses relevant to the change.

## Correctness
- Does the change do what the contract (spec, criteria, plan task) says, for every criterion?
- Boundaries: empty, one, many; zero and negative numbers; max sizes; unicode; time zones.
- Error paths: are failures reported, or swallowed so they look like success?
- State: retries, partial failure, idempotency, concurrent access, ordering assumptions.
- Callers: grep for every caller of a changed function or type; do they still hold?

## Tests
- Is every changed behaviour covered by a test that would fail without the change?
- Do tests assert outcomes, not implementation details or mocks of the thing under test?
- Are failure cases tested, not just the happy path?
- Are tests deterministic (no real time, randomness, network or order dependence)?

## Maintainability
- Names say what things are; no misleading names.
- No duplicated logic that will drift; no dead code or leftover debugging.
- The change is no bigger than the problem: no speculative abstraction.
- Comments explain why, not what.

## Security (light; use `audit` for depth)
- Untrusted input validated at the boundary; no string-built queries, shell commands or paths.
- No secrets in code, logs or test fixtures that look real.
- Authorisation checked on every new entry point.

## Performance (only where it matters)
- New work inside loops over unbounded data; N+1 queries; unbounded memory or recursion.

## Accessibility (UI changes)
- Keyboard reachable, labelled controls, sufficient contrast, no information by colour alone.

## Re-review rules
- Read `decisions.md` first. A rejected or intended finding comes back only with a **new**
  concrete case.
- On a fix round, review the fix diff, plus the original finding's location.
