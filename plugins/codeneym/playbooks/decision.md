---
name: decision
summary: Make an architecture or technology decision with options, evidence and an ADR.
triggers: [which should we use, choose between, architecture decision, should we adopt]
anti_triggers: [just do it, already decided]
min_level: 2
default_track: standard
skills: [orient, research, plan, document]
agents: [researcher, plan-critic]
modules: [approvals, report]
parallel: optional
next: [prototype, feature]
---

# Decision

## Use when

Choosing an architecture, technology, library or approach that is costly to reverse.

## Inputs and preconditions

The decision, its constraints and who decides (the user).

## Steps

1. Frame the decision: constraints, criteria with weights, what is out of scope
   (`principles/design.md`).
2. `orient` the current system; `research` external facts, several questions in parallel via
   `codeneym:researcher`.
3. Write at least two options with trade-offs against the criteria (use `plan` to sketch each);
   `codeneym:plan-critic` challenges them.
4. Optional: a `prototype` or arena for a one-way door, only with the user's yes.
5. Recommend, with the evidence.
6. After the user decides: `document` an ADR.

## Parallelism

Optional: independent research questions in parallel.

## Checkpoints

Criteria agreed before options are scored.

## Verification

Each claim about an option cites a source or a measurement.

## Done when

An ADR records the user's decision.

## Failure and recovery

Evidence too thin → say what would settle it and propose `prototype`.

## Reply

Options table. Recommendation. Evidence. ADR path once decided. Status: decided | awaiting the user.
