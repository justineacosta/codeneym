---
name: test-first
description: Use when changing behaviour or fixing a bug where tests exist or are cheap to add; prove the change with a test that fails first, then passes.
when_to_use: Also for TDD and regression tests.
disable-model-invocation: true
argument-hint: "[behaviour to change]"
license: MIT
metadata:
  category: make
  phase: build
  since: 0.1.0
---

# Test first

Prove each behaviour change with a test that fails for the right reason before the code exists and
passes after it.

Critical rules:
- Red first: run the new test and see it fail, and check the failure is the expected one (not a
  typo, import error or wrong path).
- Bugs get a reproduction test before the fix.
- Never weaken, skip or delete an existing test to get green.

**Other skills named here:** only `debug` and `audit` can be started with the Skill tool. For any other, read
`${CLAUDE_PLUGIN_ROOT}/skills/<name>/SKILL.md` and follow it. In files read that way, CLAUDE_PLUGIN_ROOT, CLAUDE_PLUGIN_DATA
and CLAUDE_SESSION_ID stand for `${CLAUDE_PLUGIN_ROOT}`, `${CLAUDE_PLUGIN_DATA}` and `${CLAUDE_SESSION_ID}`.

## When to use

Use when:
- Any behaviour change or bug fix where a test harness exists or is cheap to add.
- Inside `build` and `debug` for each behaviour slice.

Don't use when:
- Docs-only, config-only or formatting-only changes.
- No harness exists and the user declined adding one (then `verify` uses another check).
- A labelled, throwaway exploratory spike (say it's a spike; don't keep its code).

## Inputs and preconditions

- The behaviour to add or change: `$ARGUMENTS` or the current slice.
- The project's test command, discovered from package scripts, Makefile, `pyproject.toml`,
  `go.mod`, `Cargo.toml` or CI config. Never assume `npm test`.

## Track behaviour

- **Quick:** one focused test, red then green.
- **Standard / Full:** a test per acceptance criterion touched, including at least one failure path;
  each with red/green evidence.

## Procedure

1. **Find the test command** and how to run a single test (e.g. `pnpm test -- -t name`,
   `pytest path::test`, `go test -run Name ./pkg`).
2. **Write the smallest test** that expresses the behaviour through the public interface, in the
   project's existing test style and location.
3. **Run it and watch it fail.** Quote the key failure line. Wrong reason (syntax, import, fixture)
   → fix the test and re-run until it fails because the behaviour is missing.
4. **Implement** the minimum code to pass.
5. **Run the test: green.** Then run the surrounding suite to catch collateral breakage.
6. **Refactor** while tests stay green; re-run after each refactor.
7. **Record evidence**: `EVIDENCE: red — <test>: <failure line>` and
   `EVIDENCE: green — <command>: pass`. codeneym's hooks also record both runs in the ledger when the
   commands run directly (no pipes).

## Output contract

```text
EVIDENCE: red — <test name>: <key failure line>
EVIDENCE: green — <command>: pass (<counts>)
```

Plus the test and code changes.

## Evidence and stop conditions

Done when the new test failed for the expected reason, now passes, and the surrounding suite passes.

Stop and ask when: making the test pass requires changing or deleting existing tests' expectations
(that's a behaviour change the user should confirm); the harness needs new dependencies or
services; or the behaviour can't be tested without production resources.

## Failure and recovery

- **Test passes immediately:** the behaviour already exists or the test is wrong. Investigate before
  writing code.
- **Can't reach the behaviour from a test:** test one level lower (the function), and note the gap.
- **Flaky test:** fix the nondeterminism (time, randomness, order, network) before relying on it.
- **Slow suite:** run the focused test while iterating; run the full suite once at the end.

## Rationalisations and reality

| Thought | Reality | Checkable signal |
|---|---|---|
| "It's too simple to need a test" | Simple code breaks in refactors too | a test exists for the changed behaviour |
| "I'll add the test afterwards" | A test written after passes by construction | the red run is recorded before the implementation |
| "Just fix it quickly, no time for tests" | The reproduction test is the fastest proof the fix works | reproduction test red → green |
| "This old test is wrong, I'll delete it" | That changes agreed behaviour | user confirmed the expectation change |

## Related

- Used by `build` and `debug`. Evidence rules: `${CLAUDE_PLUGIN_ROOT}/references/evidence.md`.
- After: `verify`.
