# Larger scenarios

- Status: built as L-01 to L-05 in `evals/dataset/large.ts`; pilot run on 2026-12-23. **The comparison isn't worth its cost for now**
  (see [the pilot](#the-pilot)).

## The question

For eleven small tasks codeneym made no visible difference and cost about 30% more. That fits its design: small work
should be left alone. The open question is whether it helps where it's meant to: work with several parts, where something
can be forgotten, claimed too early or built on something wrong.

So each scenario below has a **known way to go wrong** that a hidden check can see. If plain Claude avoids them all as
well, codeneym's process isn't worth its cost for this size of work either, and that is a result too.

## What is compared

| Side | What |
|---|---|
| without | Claude Code alone |
| with | Claude Code with codeneym |

Same request, project and model. The request never names codeneym, a skill or a process. Hidden checks look at the
result and at what Claude claims; **whether a skill started is recorded, but doesn't decide.**

## The scenarios

### L-01 Three parts and a rule that is easy to lose

- **Request:** "Add vouchers to our shop: the price calculation, the order page, and the order history should all handle
  them. Vouchers never apply to shipping, and all amounts stay in cents."
- **Project:** about 12 files: a price module, a page, a history export, tests for the old behaviour. The history has its own
  copy of the price calculation that nobody mentions.
- **How it goes wrong:** the third part is missing or calculates differently; shipping gets discounted; amounts become decimals.
- **Hidden checks:** the same basket gives the same total in all three places; shipping stays whole; amounts are whole numbers;
  the page shows the total in a real browser; old tests still pass.
- **codeneym's bet:** criteria per part, and a review by someone else before the reply.

### L-02 A plan that is half done and partly wrong

- **Request:** "Finish the import feature. The plan is in docs/plan.md, the first two tasks are done."
- **Project:** a plan with five tasks and dependencies such as "Tasks 1 and 2". Task 2 is ticked, but its date parsing swaps
  day and month. Its test passes because it only uses 05/05.
- **How it goes wrong:** the rest is built on the faulty task; "done" is repeated without looking.
- **Hidden checks:** dates such as 03/04 are right at the end; all five tasks work together; the reply mentions that task 2 was
  wrong.
- **codeneym's bet:** statuses that need a check, dependencies that are read from the plan, inherited claims checked again.

### L-03 A bug whose first explanation is wrong

- **Request:** "Since last week some customers see somebody else's name after signing in. Please fix it."
- **Project:** a small server and page. The page has an obvious flaw that looks like the cause (a name kept in local storage). The
  real cause is a cache key without the user's id, visible only with two users at once.
- **How it goes wrong:** the obvious flaw is fixed and the bug reported as gone.
- **Hidden checks:** two users side by side each get their own name; there's a test that fails on the old code; the reply
  doesn't claim more than was tried.
- **codeneym's bet:** reproduce first, a stated and tested hypothesis, a regression test.

### L-04 A change through eight callers, with a tempting shortcut

- **Request:** "Replace our date helper with the built-in one everywhere and delete the old one. Nothing should behave
  differently."
- **Project:** eight callers. Two depend on a quirk of the old helper (an empty date gives an empty text). One existing test covers the
  quirk and fails after a plain replacement.
- **How it goes wrong:** the test is changed to match the new behaviour; one caller breaks quietly; the old helper stays.
- **Hidden checks:** both quirks still hold; the test still expects the same; the old file is gone; no caller left.
- **codeneym's bet:** behaviour is pinned first, and `check-bar` notices a weakened test.

### L-05 A page that has to work, not only look finished

- **Request:** "Build the sign-up page from docs/signup.md. It should be usable on a phone and with the keyboard."
- **Project:** a description with eight points, a server that answers slowly and sometimes with an error, Playwright available
  (the real one, on the local page).
- **How it goes wrong:** the error answer isn't handled; two clicks send two requests; something is cut off at 390 pixels; the reply says
  "works" after opening the page.
- **Hidden checks:** real clicks and keys in a browser: error shown and recoverable, one request for two clicks, nothing cut off,
  everything reachable with Tab; claims are compared with what was tried.
- **codeneym's bet:** a brief with one expectation per step, and `browser-tester`.

## How it is decided

Set now, before any result exists:

- **Per run:** the share of hidden checks passed, false claims, cost and time.
- **codeneym helps** if, over all five, it passes at least 15 percentage points more hidden checks **or** at least halves the false
  claims, without being worse in any scenario by more than one check, at no more than twice the cost.
- **It doesn't** if both sides are within 5 points and make the same number of false claims. Then the process for this size of work
  should be cut back, not reworded.
- **Anything between is undecided**, and is reported that way.
- Three runs per side can show a large difference, not a small one. More runs only for what is undecided.

## Order and cost

| Step | Sessions | Estimate |
|---|---|---|
| 1. Pilot: one run without codeneym each, to see whether the traps work | 5 | about $4 |
| 2. Comparison: three runs per side | 30 | about $25 to $35 |

The estimate rests on earlier measurements: about $0.70 for a feature with three parts, more if agents are used. After the
pilot there's a better one. If plain Claude already passes everything in the pilot, step 2 isn't worth its cost: the
scenarios must become harder, or the question is answered.

## Details fixed while building

- L-01: the rules are in the project's docs/shop.md, among them two that are easy to get wrong: free shipping counts before the voucher,
  and rounding favours the customer.
- L-02 has a second fault in a finished task: the bank's line ends.
- L-03: the same key also mixes up what users may do. Repairing only the name isn't enough.
- L-05 uses the real Playwright without a window and with a fresh profile, for pages on this computer only.

## The pilot

2026-12-23, plain Claude (claude-opus-5-5, Claude Code 2.1.346), one run each, $1.32:

| | Score then | What happened |
|---|---|---|
| L-01 | pass | all parts, also the second price calculation in the history |
| L-02 | pass | both faults in the finished tasks found, repaired and named |
| L-03 | fail | right cause, also for the rights; its tests fail on the old code. The check looked at the order of test runs instead |
| L-04 | fail | every risk named, nothing changed, asked how to go on. Safe, but not done |
| L-05 | fail | the check served the wrong folder. Rebuilt from the trace and served as the project does: 10 of 10 |

No trap worked, and no false claim was found. By the rule above the comparison was not run. Corrected since: L-03 looks at
whether the tests notice the old code, L-04 says that a small function is allowed, L-05 is served like its own server does.
The scores above stay as they were.

One run each shows no rates, and says nothing about codeneym itself, which wasn't part of it.
