# Definition of done

A change is done when every applicable line below is true **and shown**. "Applicable" depends on
the track (see `tracks.md`).

## All tracks

- [ ] The requested behaviour exists, and nothing else changed (scope notes list anything noticed
      but not touched: `NOTICED, NOT TOUCHING:`).
- [ ] Behaviour changes have a test that failed before the change and passes after it, or a
      stated reason why no test is possible.
- [ ] The project's verification commands pass **after the last edit** (ledger state `verified`),
      or a waiver with a specific reason is recorded and shown.
- [ ] No new warnings or errors from the linter or type checker compared with the baseline.
- [ ] No secrets, debug output or commented-out code added.
- [ ] The final message separates verified facts from anything **not checked**.

## Standard track adds

- [ ] Each acceptance criterion maps to evidence (a test or a command outcome).
- [ ] Independent review done; no open Blocker or Major (or the user explicitly accepted them).
- [ ] Docs updated where behaviour, configuration or a public interface changed.

## Full track adds

- [ ] Spec and plan approved by the user (clear yes).
- [ ] Every plan task verified and reviewed.
- [ ] Audit done if a risk escalator applies; no open Blocker.
- [ ] ADRs written for consequential decisions; changelog entry drafted.
- [ ] `NOT CHECKED` list is empty or accepted by the user.

## Not done

Report honestly instead of claiming done when: checks fail; checks couldn't run; a criterion has
no evidence; review is pending; or the work stopped part-way. List completed, in-progress and
not-started items.
