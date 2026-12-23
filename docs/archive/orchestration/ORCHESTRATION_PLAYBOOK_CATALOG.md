# Orchestration Playbook Catalog

> **Archived record, kept as written.** Approved and built. The files in `plugins/codeneym/playbooks/` are what counts. Current: [Playbooks](../../USER_GUIDE.md#playbooks).

> Stage 3.1 design deliverable 4 · 2026-12-20 · Status: **design, awaiting approval**.

## 1. Model

A playbook says **how a type of task is run**: which existing skills and agents, in which order,
with which checkpoints and which final report. It doesn't restate how to test, debug or review;
those stay in their skills. [R]

- **Location:** `plugins/codeneym/playbooks/<name>.md` (plain files, not skills: zero listing cost).
- **Frontmatter:** `name`, `summary` (one line), `triggers` (phrases/situations), `anti_triggers`,
  `min_level`, `default_track`, `skills`, `agents`, `parallel` (none | optional | typical).
  Used by `cli capabilities` to build the routing index, and linted.
- **Body anatomy (linted):** `## Use when` · `## Inputs and preconditions` · `## Steps` (numbered;
  each step names the skill/agent/module it uses and its checkpoint) · `## Parallelism` ·
  `## Checkpoints` · `## Verification` · `## Done when` · `## Failure and recovery` · `## Reply`.
- **Selection:** `orchestrate` reads the generated routing index (name + summary + triggers +
  anti-triggers, ~1,200 tokens for 13 playbooks), picks one, opens its file, copies the steps into
  the todo list (`TodoWrite` if available, else a list in the reply).
- **Skill loading:** steps name skills; the model invokes model-invocable skills with the Skill tool
  and reads command-only skills/modules by path. Nothing is preloaded.
- **Why 13, not 22 (Pstack):** each playbook below has a distinct step sequence or checkpoint set.
  Pstack's runtime/trace forensics, visual parity, hillclimb, babysit, autopilot-stack and worktree
  cleanup are omitted (Cursor-specific, niche, or covered by another playbook); they can be added on
  evidence.

## 2. Catalog

Legend: Lvl = minimum level; ∥ = parallelism.

| # | Playbook | Use when | Lvl | Skills / agents | ∥ |
|---|---|---|---|---|---|
| 1 | `investigate` | read-only question: how/why does X work, is it safe, where is Y | L1 | orient, research; Explore; researcher | swarm for wide read-only questions |
| 2 | `feature` | new or changed behaviour | L2 | define, plan, build, test-first, verify, review, document; implementer, reviewer | optional (L3, independent tasks) |
| 3 | `bug-fix` | a defect needing reproduction and root cause | L1 | debug, test-first, verify, review | none (serial) |
| 4 | `refactor` | behaviour-preserving structural change | L2 | orient, plan, build, verify, review | optional (caller migration slices) |
| 5 | `performance` | measured slowness or a metric target | L2 | orient, debug (measurement), build, verify; verifier | optional (independent hypotheses in worktrees) |
| 6 | `prototype` | a design or empirical fork to settle before building | L2 | research, build (throwaway), arena (opt-in) | arena candidates |
| 7 | `multi-phase` | work spanning phases/PRs or sessions | L4 | define, plan, then per phase another playbook; plan-critic | per phase |
| 8 | `harden` | independent verification of an existing change before merge | L2 | verify, review, interrogate, audit; reviewer, interrogator, security-auditor | reviewers/adversaries in parallel (read-only) |
| 9 | `decision` | architecture or technology decision | L2 | orient, research, plan (options), document (ADR); researcher, plan-critic | parallel research questions |
| 10 | `ship` | bring verified work to a PR/merge/tag | L1 | verify, review, document, release | none |
| 11 | `autonomous-run` | a long task with a checkable predicate, explicitly armed | L4 | autopilot, orchestrate continue, verify | per iteration as decided |
| 12 | `pickup` | resume earlier work or pause safely | L1 | pickup, status, verify | none |
| 13 | `skill-dev` | create, change or evaluate a codeneym (or project) skill/agent | L2 | define, build, verify (pnpm check:skills/agents), evals | eval runs |

## 3. Playbook specifications

Each spec gives the 12 required elements compactly: **When** · **Inputs** · **Pre** · **Steps** ·
**Skills** · **Agents** · **∥** · **Checkpoints** · **Outputs** · **Verify** · **Done** · **Recover**.

### 3.1 investigate
- When: understand behaviour, locate code, assess a claim; no change requested. Inputs: question,
  scope. Pre: readable repo.
- Steps: 1 restate the question and what would answer it → 2 `orient` (Explore for breadth) →
  3 external facts? `research` → 4 trace the code path with file:line citations → 5 answer with
  confidence labels (measured / read / inferred) → 6 if a change is implied, propose the next
  playbook (don't start it).
- ∥: for broad questions, a read-only swarm (one area per worker, `parallel.md`). Checkpoints:
  none. Outputs: cited explanation. Verify: claims cite code or a run. Done: question answered or
  unknowns named. Recover: can't find it → say where you looked.
- Reply: answer first; Evidence (file:line, commands run); Unknowns; suggested next step.

### 3.2 feature
- When: add/change behaviour. Inputs: request/spec. Pre: verification commands known (else `orient`).
- Steps: 1 `define` (criteria; full track: spec + approval) → 2 `plan` (tasks; L3: `decompose.md`
  with deps and ownership; throughput checkpoint) → 3 approval gate if full track (A2) →
  4 `build` (inline; L3: `delegate.md`, parallel only if checkpoint passes) → 5 `integrate.md` (L3)
  → 6 `verify` (evidence table) → 7 `review` (author ≠ verifier) → 8 `document` if docs drift →
  9 report.
- ∥: optional at L3 for independent tasks (own files, own worktrees). Checkpoints: spec approved
  (full), plan approved (full), each task VERIFIED, review verdict. Outputs: code, evidence, review.
- Verify: every criterion mapped to evidence; tasks VERIFIED by CLI. Done: no open Blocker/Major.
  Recover: failing task → `bug-fix` steps; conflicts → `integrate.md`; scope grew → re-route.
- Reply: what changed; ROUTE line; tasks with statuses; EVIDENCE; review verdict; NOT CHECKED; open decisions.

### 3.3 bug-fix
- When: a defect. Inputs: symptom, repro. Steps: 1 `debug` (reproduce → hypothesis → root cause) →
  2 `test-first` regression → 3 fix → 4 `verify` → 5 `review` when the fix isn't trivial.
- ∥: none (root-cause work is serial). Checkpoints: reproduction recorded failing; regression red →
  green. Done: repro passes, regression exists, checks pass. Recover: 3 failed fixes → stop and
  rethink with the user (debug rule).
- Reply: broken / root cause / fix / evidence (failing-then-passing output) / NOT CHECKED.

### 3.4 refactor
- When: structure changes, behaviour must not. Steps: 1 `orient` → 2 **pin behaviour** (existing
  tests suffice only if they cover the area; else characterisation tests first) → 3 `plan` target
  shape, subtraction first → 4 `build` in small green steps; migrate callers, delete legacy →
  5 `verify` (same tests green; no test changed its expectations) → 6 `review` (maintainability lens).
- ∥: caller-migration slices with disjoint files (L3). Checkpoints: pin exists before the first
  edit; tests unchanged. Done: equivalence shown, legacy removed. Recover: pin fails → stop, it's a
  behaviour change.
- Reply: structure before/after, pin used, evidence, what was deleted.

### 3.5 performance
- When: measured slowness / metric target. Steps: 1 baseline measurement (same input, ≥ 5 runs,
  median and range; record command) → 2 profile/locate (`debug` localisation) → 3 hypotheses, cheapest
  first (don't do it → do it less → do it cheaper) → 4 one change at a time, re-measure, keep or
  revert → 5 `verify` (functional checks still pass) → 6 report numbers.
- ∥: independent hypotheses in separate worktrees (L3) only when each is measurable alone.
  Checkpoints: baseline recorded; each kept change has before/after numbers. Done: target met, or
  stopped with the best result and why. Recover: noisy numbers → more runs; no improvement → report.
- Reply: baseline → final (Δ%), kept vs reverted changes, method, NOT CHECKED.

### 3.6 prototype
- When: a design/empirical fork worth settling before building. Steps: 1 state the decision and the
  evidence that would settle it → 2 `research` if facts are missing → 3 build throwaway variants in a
  scratch folder or worktrees (2–3) → 4 compare against the stated evidence → 5 recommend; offer
  **arena** only for one-way doors, with cost, and only on the user's yes → 6 hand off to `feature`.
- Checkpoints: decision named (no decision → no prototype). Outputs: variants, comparison,
  recommendation; prototype code clearly marked throwaway. Done: recommendation with evidence.
- Reply: decision, variants, evidence, recommendation, where the throwaway code lives.

### 3.7 multi-phase
- When: multiple PRs/phases or sessions. Steps: 1 `define` + approval → 2 phase plan (phase goals,
  dependency graph, landing order, files per phase; `plan-critic`) → 3 approval → 4 per phase: run
  the matching playbook (feature/refactor/…) → 5 checkpoint after each phase (`cli run checkpoint`,
  re-verify) → 6 final integration verification → 7 report.
- ∥: phases with no dependency may run in parallel worktrees (L3 rules). Checkpoints: per phase
  VERIFIED + checkpoint. Done: all phases verified or explicitly deferred. Recover: `pickup` between
  sessions; replan on a failed phase.
- Reply: phase table with statuses, evidence per phase, deferred items, next phase.

### 3.8 harden
- When: a change exists and needs independent confidence (pre-merge, risky area, contested design).
  Steps: 1 `verify` (author's evidence current) → 2 `review` package → 3 in parallel:
  `codeneym:reviewer` (correctness/tests), `interrogate` (2 interrogators), `audit` if a risk
  escalator applies → 4 lead reruns interrogation findings, judges review findings → 5 fixes via
  `build` → 6 re-verify and scoped re-review → 7 verdict bound to the patch (`git patch-id`).
- ∥: reviewers/adversaries in parallel (read-only or read+Bash, no edits). Done: no open
  Blocker/Major; verdict recorded with patch-id. Recover: round cap 3 → user decides.
- Reply: verdict + patch-id, findings with dispositions, evidence, NOT CHECKED.

### 3.9 decision
- When: choose architecture/technology. Steps: 1 frame the decision, constraints, criteria → 2
  `orient` + `research` (parallel questions to `codeneym:researcher`) → 3 options ≥ 2 with
  trade-offs → 4 optional prototype/arena (user's yes) → 5 recommend → 6 `document` ADR after the
  user decides.
- Done: ADR written with the user's decision. Reply: options table, recommendation, evidence, ADR path.

### 3.10 ship
- When: verified work → integration point. Steps: 1 `verify` current → 2 review verdict present (or
  run `review`) → 3 `document` (changelog) → 4 `release` (user's explicit choice) → 5 report.
- Done: action done with URL/SHA/tag. Recover: push rejected → never force; report.
- Reply: evidence, verdict, action taken, rollback note.

### 3.11 autonomous-run
- When: explicitly armed via `/codeneym:autopilot`. Steps: 1 run contract (goal, predicate, scope,
  limits, ceiling) + clear yes → 2 iterate: pick the smallest next unit → execute via the matching
  playbook steps → verify → checkpoint + journal → evaluate predicate → 3 stop on predicate, limit,
  stop condition, or always-human action needed → 4 report.
- Checkpoints: every iteration. Done: predicate true (shown by running it). Recover: failed
  iteration → revert or fix within limits; 3 consecutive failures → pause and report.
- Reply: predicate state, iterations, kept/discarded units, evidence, what needs the user.

### 3.12 pickup
- When: new session with an active run, "continue where we left off", or "pause".
- Steps (resume): 1 read `run.json`, journal, git log/diff → 2 list done (with evidence) vs pending →
  3 re-verify inherited "done" claims (new session = new ledger) → 4 name the resume point → 5 route
  remaining work to its playbook. Steps (pause): stop at a safe boundary, cancel nothing irreversibly,
  checkpoint, resume note, `wip:` commit only on yes.
- Reply: where it stopped, inherited vs redone, resume point / pause state, first action next time.

### 3.13 skill-dev
- When: create/change/evaluate a skill, agent, playbook or module (this repo or a project's).
  Steps: 1 `define` the behaviour change and the eval that shows it → 2 write/edit → 3 deterministic
  checks (`pnpm check:skills`, `check:agents`, `check:context`) → 4 eval cases (fires, quiet,
  behaviour; pressure for discipline) → 5 run evals only with the user's OK (cost) → 6 record
  results; rejected wording in `evals/REJECTIONS.md`.
- Done: checks pass; eval evidence attached or explicitly NOT CHECKED. Reply: change, checks, eval
  results (with Claude Code version + model), NOT CHECKED.
