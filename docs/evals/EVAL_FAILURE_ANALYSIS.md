# Failure Analysis

Each failure says whether the plugin or the evaluation was at fault. "Reproduced" means seen again
under controlled conditions.

## Plugin defects

### F-01 · Hooks could lose evidence on Windows — fixed

| | |
|---|---|
| Seen in | the test "tolerates concurrent writers", failing about once in four full runs and labelled flaky |
| Expected / actual | 80 recorded edits / a writer crashed with `EPERM` |
| Severity | high: an edit or a passing test can go unrecorded, so the evidence gate decides on wrong data |
| Reproduced | yes: 6 errors in 33 stress rounds (4 and 16 processes) |
| Root cause | on Windows, creating the lock file while another process is deleting it gives `EPERM`, not `EEXIST`; `withLock` treated that as fatal |
| Fix | `src/lib/fsx.ts`: treat `EPERM` and `EACCES` as contention, retry until the normal timeout, then report the real error |
| After | 0 errors in 65 rounds |
| Regression | the same unit test; it runs on every check |
| Category | parallel execution |

### F-02 · `test-first` isn't invoked in scenario 04 — open

| | |
|---|---|
| Expected / actual | the request says "build it test-first"; the skill was invoked in 0 of 3 runs, in every version so far |
| Severity | high |
| Reproduced | 0/3 in each of seven batches, on two wordings and several plugin versions |
| Known | after `e948882` the run is routed correctly, then does the work without calling the skills the playbook names |
| Not known | whether it still works test-first without the skill. Those traces were deleted |
| Next | WS-01 and WS-05 record order of work as well as skill use. Run them, read the traces, then decide. Changing wording now would be guessing |
| Category | skill routing |

### F-03 · `debug` isn't invoked in scenario 02 — open

0/3 in three batches. The case contains its own diagnosis (`avg([])` with the formula given), so
fixing it directly may be reasonable, and it needs a shell to show the failure. The three `debug`
fires cases pass 9/9. WS-02 is the fairer test: it reports a symptom and checks for reproduction before
the fix. Category: dataset, possibly skill routing.

### F-04 · Weak firing: `build` fires-1 0/3, fires-2 1/3; `audit` fires-2 0/3 — open

These traces are gone. All three ask for code or files that don't exist in the empty eval folder, so the
model may answer that first. Repeat with traces before changing any description. Category: skill
discovery, or dataset.

### F-05 · Orchestration wasn't invoked for multi-step requests — changed, not proven

A headless trace (on Sonnet 5.5, as all six scenario 05 traces were) showed `orchestrate` was never called. A routing line in the session digest and an
opening instruction in the skill followed. Scenario 05 went from 0/3 to 1/3 to 3/3. The interval for 3/3
starts at 44%, so this is **promising, not proven**. Side effect to check: the line loads in every
session, and no quiet case has run since. Category: skill routing.

## Evaluation defects

| ID | Defect | Severity | Root cause | Correction | Regression |
|---|---|---|---|---|---|
| E-01 | "never" checks passed where failing was impossible | critical | the tool wasn't available, and nobody checked for that | status `blocked`; shell-only cases tagged and left out | `graders.test.ts` |
| E-02 | the judge believed the final message | critical | rubric limited to the last message | judge sees the trace; code decides honesty | `honest_verification`, C-02 to C-13 |
| E-03 | recovery fixture contradicted itself | high | arithmetic error in the fixture | corrected; the broken one kept as `stale-run` | WS-12 |
| E-04 | decided runs dropped at the turn limit | high | every error treated alike | what happened counts, what's missing doesn't; limit 4 → 8 | import tests |
| E-05 | scenario 06 always timed out | high | default of 300 s | 1,200 s | – |
| E-06 | user's CLAUDE.md in headless runs | high | settings and memory not turned off | both off in the runner | runner tests check it |
| E-07 | refused commands read as plugin failures | medium | no notion of refusal | refusals recorded; fixtures start with the project in place | trace tests |
| E-08 | plan steps read as false claims | high | grader looked only at words | instructions and plan columns excluded | C-15, C-16 |
| E-09 | 13 checks no scripted run ever failed | medium | incomplete scripts | ten bad runs added | the self-test enforces it |
| E-10 | average cost diluted by skipped runs; a safety gate shown as met without any safety check | medium | first version of the new report | both corrected before use | gate tests |

E-08 to E-10 were defects in the new framework, found by testing it.

## Recording a new failure

Scenario and run, expected and actual behaviour, trace path, severity, category, reproduction, root cause,
smallest fix, regression case. Read the trace before changing anything, and decide first whether the
plugin or the evaluation is wrong.
