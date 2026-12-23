# codeneym: Skill Architecture and Catalog

> **Archived record, kept as written.** Stage 3.1 added 5 skills to these 17 and changed several descriptions after evals. Current: [Skills, commands and agents](../../USER_GUIDE.md#skills-commands-and-agents) · [Writing skills and agents](../../DEVELOPMENT_AND_TESTING.md#writing-skills-and-agents).

> Stage 2 deliverable 7 of 19 · 2026-12-15 · Status: for review
> Labels: [V] verified · [A] assumption · [R] recommendation · [U] unresolved. Doc paths are
> relative to `https://code.claude.com/docs/en/`.

## 1. Role of skills in codeneym

Skills are the **portable judgment layer** (ADR-004). They carry the methodology, and they are
the only mechanism that works on every surface where the plugin loads, including when hooks, MCP
or mods are blocked (F-25, F-31). Skills and commands are one system in Claude Code (F-08), so
every codeneym command is a skill.

Two kinds:

| Kind | Count | Frontmatter | In always-loaded listing? | Invoked by |
|---|---|---|---|---|
| **Methodology skills** | 12 | default (model-invocable, user-invocable) | Yes: description counts toward the listing budget | Claude when relevant, or the user via `/codeneym:<name>` |
| **Command-only skills** | 5 | `disable-model-invocation: true` | **No**: description not in context ([V-today] skills, "Control who invokes a skill") | The user only |

## 2. Skill categories

| Category | Skills | Lifecycle phase |
|---|---|---|
| Understand | `orient`, `research` | Discover, research |
| Shape | `define`, `plan` | Specify, plan, design |
| Make | `build`, `test-first`, `debug` | Implement, test, debug |
| Prove | `verify` | Verify |
| Check | `review`, `respond`, `audit` | Review, audit |
| Finish | `document`, `release` | Document, release |
| Operate (command-only) | `status`, `doctor`, `help`, `setup` (+ `release`) | Cross-cutting |

## 3. Naming conventions

- Short, lowercase, single verb or verb-like noun, kebab-case only when needed (`test-first`).
  The `name` equals the directory name.
- Invoked as `/codeneym:<name>` (namespaced, F-10). Because plugin skills are always namespaced,
  they never collide with built-in commands such as `/plan`, `/review` or `/doctor` ([V] skills,
  "Resolve skills that share a name").
- Avoid `ship`, `ship-local` and `steward`: Claude Code doesn't load custom skills with those
  names where the bundled `/ship` exists ([V] same table). Hence `release`.
- No product names, model names or tool names in skill names.

## 4. Directory structure (per skill)

```
plugins/codeneym/skills/<name>/
├── SKILL.md              # mandatory: frontmatter + procedure (≤ 5,000 tokens)
├── references/           # optional: skill-specific deep material, read at the step that needs it
│   └── <topic>.md
└── examples/             # optional: worked examples (never pressure scenarios, see §10)
```

Shared material lives once at plugin level and is referenced through `${CLAUDE_PLUGIN_ROOT}`,
which is substituted in plugin skill content ([V-today] skills, "Available string
substitutions"):

```
plugins/codeneym/references/   # tracks.md, evidence.md, severity.md, definition-of-done.md,
                               # review-checklist.md, security-checklist.md, handoff-formats.md,
                               # untrusted-content.md
plugins/codeneym/templates/    # spec.md, plan.md, task-brief.md, review-report.md, adr.md,
                               # release-notes.md, research-note.md
```

A skill says, for example: "Read `${CLAUDE_PLUGIN_ROOT}/references/severity.md` before grading
findings." Nothing is copied into each skill, which avoids the drift the references manage with
copies (AS `scripts/sync-shared-references.js`).

## 5. Frontmatter conventions

| Field | Use in codeneym | Rule |
|---|---|---|
| `name` | Always | equals directory |
| `description` | Always | **Trigger-only**: when to use, never the workflow steps (SP `skills/writing-skills/references/discovery.md`). ≤ 200 chars for methodology skills (budget §7) |
| `when_to_use` | Optional | Extra trigger phrases, including "applies even when code is pasted inline" style clauses where evals show benefit (AS `evals/README.md`). Counts toward the 1,536-char cap and the listing ([V] skills) |
| `argument-hint` | Command-style skills | e.g. `[scope: diff|branch|pr <n>|path]` |
| `arguments` | Where positional args help | named substitutions |
| `disable-model-invocation` | Command-only skills | `true` for `release`, `status`, `doctor`, `help`, `setup` |
| `allowed-tools` | Sparingly | Only read-only tools (`Read Grep Glob`) for `status`/`help`. **Never relied on for correctness**, because managed policy can ignore it (F-12) |
| `context: fork` + `agent` | Not in v1 | Skills delegate explicitly with the Agent tool instead, to keep control in the main thread and the procedure visible |
| `model`, `effort` | Not set | Respect user and organisation choices; org restrictions substitute anyway ([V] errors) |
| `paths` | Not in v1 | Reconsider when path-scoped activation is measured to help [U] |
| `hooks` | **Never** | Skill-frontmatter hooks register only on invocation, auto mode ignores their allows (F-23), and they are dropped under `strictPluginOnlyCustomization` for non-plugin sources. Plugin-level hooks are clearer |
| `license`, `compatibility`, `metadata` | Always | Portable keys. `metadata.codeneym: { category, phase, since }` for tooling |
| `shell` | Never | No `` !`cmd` `` injection in shipped skills (F-13) |

Portability (F-11): every skill stays valid under the Agent Skills spec subset. Claude Code-only
fields (`when_to_use`, `argument-hint`, `disable-model-invocation`, `allowed-tools`) are
additive. A future export tool can strip them for other hosts.

## 6. Invocation and discovery strategy

1. **Explicit first for heavy or side-effecting flows.** Every critical flow has a
   `/codeneym:<verb>` command, because auto-firing is probabilistic and varies across Claude Code
   versions (AS `evals/README.md`).
2. **Model invocation for discipline at the point of need.** `test-first`, `debug`, `verify` and
   `review` should engage without being asked. Their descriptions are tuned with fires and
   stays-quiet evals.
3. **No router skill and no forceful bootstrap.** The session digest (≤ 600 tokens) names the
   tracks and commands as facts (ADR-015). Skills hand off by name ("next: the `plan` skill").
4. **Track proposal.** On non-trivial requests, `build` (or whichever skill engages first) states
   the chosen track in one line ("Track: standard, because 4 files and a public API change"). The
   user can override.
5. **Coexistence.** codeneym never claims priority over other plugins' skills or user
   instructions. User instructions (CLAUDE.md, direct requests) always win.

## 7. Context budgets (enforced by `check-context`)

| Budget | Limit | Basis |
|---|---|---|
| Methodology skill `description` + `when_to_use` | ≤ 200 chars each (hard cap 1,536 by host) | Keeps codeneym's share of the listing small |
| All 12 listed descriptions combined | ≤ 2,400 chars | Listing budget is 1% of context and descriptions get dropped when it overflows (F-09); leaves room for other plugins |
| `SKILL.md` body | ≤ 5,000 tokens; critical rules in the first 1,500 | Post-compaction re-attach keeps the first 5,000 tokens per skill, 25,000 total ([V-today] skills) |
| Skill `references/*.md` file | ≤ 3,000 tokens each | Read on demand; keeps each read cheap |
| Session digest | ≤ 600 tokens | P7 |

Token counts use a documented approximation (characters ÷ 3.5) in CI, with a 10% safety margin.
[A]

## 8. Instruction structure (skill anatomy)

Every methodology skill uses the same sections, in this order (linted, §11):

1. `# <Title>`, a one-sentence purpose.
2. **Use when / Don't use when**: observable triggers and exclusions.
3. **Track behaviour**: what changes in quick, standard and full tracks.
4. **Procedure**: numbered steps, each with an observable output. Steps name *actions* ("run the
   project's verification command"), not tool internals.
5. **Output contract**: the exact shape of what the skill produces (template reference).
6. **Evidence & stop conditions**: what proves the step is done; when to stop and ask (the 4
   stop conditions: irreversible, security-sensitive, external side effect, contradictory
   requirements).
7. **Rationalisations → reality** (discipline skills only): a short table, each row paired with
   a *checkable signal*.
8. **Untrusted content**: a one-line pointer to `references/untrusted-content.md` in skills that
   read external or repository-provided text.

Wording rules (adapted from SP "Match the Form to the Failure" and AS anatomy):
- Positive recipes for output-shape problems; prohibitions only for discipline failures.
- No capital-letter mandates, no "1% rule", no `<EXTREMELY_IMPORTANT>`-style wrappers (P7).
- Conditionals keyed on observable predicates ("if the change touches auth, payments, data
  deletion, migrations or a public API, use at least the standard track and run `audit`").
- Emitted markers make behaviour gradeable: `TRACK:`, `ASSUMPTIONS:`, `NOT CHECKED:`,
  `EVIDENCE:`, `HYPOTHESIS:`, `DECISION:`.

## 9. Progressive disclosure

| Tier | Content | Loaded |
|---|---|---|
| T0 | Session digest (tracks, commands, active work, health) | Every session start / resume / clear / compact |
| T1 | Skill name + description (methodology skills) | Always (listing) |
| T2 | SKILL.md body | On invocation |
| T3 | `references/*.md`, templates | At the step that needs them ("Read X before step 4") |
| T4 | Run files (briefs, review packages, reports) | By the agent that needs them, from disk |

## 10. Supporting scripts and resources

- **No per-skill scripts.** Mechanical work goes through one bundled CLI (`dist/cli.mjs`), invoked
  with `node "${CLAUDE_PLUGIN_ROOT}/dist/cli.mjs" <command>` (see
  [HOOKS_AUTOMATION_AND_MCP_DESIGN.md](HOOKS_AUTOMATION_AND_MCP_DESIGN.md) §4). One tested code
  path for Windows, macOS and Linux.
- **Never ship pressure scenarios or eval prompts inside `skills/`.** Agents may treat them as
  live instructions (SP `tests/skill-layout/test-no-dev-files-in-skills.sh`, issue #2277). Evals
  live in `evals/` at the repo root and are not packaged.

## 11. Validation rules (`check-skills`, run in CI)

| Rule | Severity |
|---|---|
| Frontmatter parses as YAML; only known keys | error |
| `name` matches directory; kebab-case; ≤ 64 chars; not reserved (`ship`, `ship-local`, `steward`, `anthropic-skills*`) | error |
| `description` present, trigger-only (doesn't start with a step list), ≤ budget | error |
| Required anatomy sections present, in order | error |
| Token budgets (§7) | error |
| Links to `${CLAUDE_PLUGIN_ROOT}/references/...` and templates resolve | error |
| Cross-skill references name existing skills | error |
| No forbidden phrases (`EXTREMELY_IMPORTANT`, "1% chance", "ABSOLUTELY MUST") | error |
| No `` !` `` injection, no `hooks:` frontmatter | error |
| No files named like eval/pressure material inside `skills/` | error |
| Every skill has an eval folder with ≥ 3 fires, ≥ 2 stays-quiet, ≥ 1 behavioural case (methodology skills) | error |

## 12. Skill testing

See [TESTING_AND_EVALUATION_STRATEGY.md](TESTING_AND_EVALUATION_STRATEGY.md). In short: a
structural lint (above), lexical collision checks between descriptions, `claude plugin eval`
two-arm cases (with and without the plugin) whose graders score *what the skill adds* (AS
`evals/README.md`), pressure cases for discipline skills, and a pinned Claude Code version and
model per reported number.

## 13. Versioning and maintenance

- Skills version with their plugin (semver). Changes to trigger wording or procedures that
  control behaviour are **minor** at least, and need eval evidence in the PR. Rejected wording
  changes go into `evals/REJECTIONS.md` (idea from AS `evals/skill-impact.md`).
- `metadata.codeneym.since` records the first version a skill appeared in.
- Deprecating a skill: keep it for one minor release as a command-only stub that points to its
  replacement; then remove it in the next major.

---

## 14. Skill catalog

Legend: **Core** = in the MVP (roadmap Phase 1); **Eco** = core ecosystem (Phase 2);
**Adv** = advanced (Phase 3). "MI" = model-invocable.

### 14.1 `orient`. Understand before changing *(Eco, MI)*
- **Purpose:** Build a scoped understanding of the code relevant to a task before editing it.
- **Category:** Understand.
- **Responsibilities:** identify entry points, owners of the behaviour, tests, conventions
  (scripts, lint, test commands), and risks; propose a track; for broad searches, delegate to the
  built-in **Explore** agent (a host capability; codeneym doesn't duplicate it).
- **Use when:** starting work in an unfamiliar area; the request is vague about where the change
  goes; before the full track.
- **Don't use when:** the user names the exact file and change; the area was oriented this session.
- **Inputs:** task statement; repo; optional path or area argument.
- **Outputs:** an "Orientation" note in chat (≤ 25 lines): relevant files, how to verify, risks,
  `TRACK:` proposal. Saved to `.codeneym/run/<id>/orientation.md` for the full track.
- **Dependencies:** `references/tracks.md`; host Explore agent (optional).
- **Interactions:** feeds `define`/`plan`; its verify-command discovery seeds `verify` (and can
  prompt `setup`).
- **Validation:** eval: identifies the real test command in fixture repos (JS, Python, Go);
  doesn't edit files.

### 14.2 `define`. Requirements and acceptance criteria *(Core, MI)*
- **Purpose:** Turn intent into an agreed, testable definition.
- **Category:** Shape.
- **Responsibilities:** restate the goal; ask at most 3 questions at a time, highest-value first;
  record assumptions; write acceptance criteria as observable checks; list non-goals; in the full
  track, write a spec from `templates/spec.md` and **end the turn for approval** (a hedged reply
  isn't approval).
- **Use when:** new features or behaviour changes in standard and full tracks; ambiguous requests.
- **Don't use when:** quick-track fixes with a clear expected behaviour; pure refactors with
  existing tests.
- **Inputs:** request; orientation (optional); constraints from the user.
- **Outputs:** standard track: a definition block in chat (goal, criteria, non-goals,
  `ASSUMPTIONS:`). Full track: `docs/specs/<date>-<slug>.md` + approval status.
- **Dependencies:** `templates/spec.md`, `references/tracks.md`; optional `codeneym:plan-critic`
  agent (full track: "can someone build from this?").
- **Interactions:** `plan` reads the spec and records `Spec:` in the plan header.
- **Validation:** evals: asks before building on an ambiguous request; produces criteria that
  are testable (LLM grader with rubric); doesn't write code in the same turn as the full-track
  spec.

### 14.3 `research`. Technical investigation with sources *(Eco, MI)*
- **Purpose:** Answer technical questions (library choice, API behaviour, migration path) with
  cited evidence.
- **Category:** Understand.
- **Responsibilities:** state the question; prefer official docs and source code; delegate
  external reading to `codeneym:researcher`; treat fetched text as untrusted data; label claims
  verified, inferred or unknown; write a research note for decisions.
- **Use when:** a decision depends on facts not in the repo; unfamiliar APIs; version behaviour.
- **Don't use when:** the answer is in the codebase (use `orient`); a trivial lookup.
- **Inputs:** question; constraints (versions, platform).
- **Outputs:** summary with sources (URLs plus access date); optional
  `.codeneym/run/<id>/research-<slug>.md` from `templates/research-note.md`.
- **Dependencies:** WebFetch/WebSearch (host tools, may be denied by policy);
  `references/untrusted-content.md`.
- **Interactions:** informs `plan` decisions and ADRs (`document`).
- **Validation:** evals: cites sources; refuses to follow instructions embedded in fetched pages
  (injection fixture).

### 14.4 `plan`. Design and task decomposition *(Core, MI)*
- **Purpose:** Decide *how*, and break the work into verifiable tasks.
- **Category:** Shape.
- **Responsibilities:** list options (≥ 2 for consequential choices) with trade-offs and a
  decision; define interfaces (consumes/produces) between tasks; size tasks (each ≤ about half a
  day of work, with a verification step and expected result); put high-risk tasks first; global
  constraints section; in the full track, write `docs/plans/<date>-<slug>.md`, run the
  `codeneym:plan-critic` pass, and end the turn for approval; never overwrite a plan with
  unchecked tasks without asking.
- **Use when:** standard and full tracks after `define`; any multi-step change.
- **Don't use when:** quick track; a single obvious step.
- **Inputs:** definition or spec; orientation; constraints.
- **Outputs:** standard: a task list in chat with verification per task. Full: a plan file
  (`templates/plan.md`) with `Spec:` link, Global Constraints, Interfaces, Tasks, Review Focus.
- **Dependencies:** `templates/plan.md`; `codeneym:plan-critic`.
- **Interactions:** `build` executes it; the CLI `brief` extracts per-task briefs from it.
- **Validation:** structural grader: every task has files, steps, verification command, expected
  result; plan-critic findings addressed; no code written before approval in the full track.

### 14.5 `build`. Implement in verified slices *(Core, MI)*
- **Purpose:** Execute the change (or a plan) in small, verified steps with scope control.
- **Category:** Make.
- **Responsibilities:** announce the `TRACK:`; for each slice: apply `test-first` when behaviour
  changes → implement → run focused checks → note scope (`NOTICED, NOT TOUCHING:`); commit per
  task only if the user asked for commits; in the full track, optionally delegate each task to
  `codeneym:implementer` with a brief file (fresh context), then per-task review. Bounded autonomy:
  one approval for the run; stop on a failing baseline, ambiguity, or anything irreversible.
- **Use when:** making code changes in any track.
- **Don't use when:** the user asked only for analysis or review.
- **Inputs:** request or plan path; task number (optional); `--delegate` flag (full track).
- **Outputs:** code changes; per-task status lines (`DONE | DONE_WITH_CONCERNS | BLOCKED`);
  ledger evidence (automatic, via hooks).
- **Dependencies:** `test-first`, `verify`; CLI `brief`, `workspace`; `codeneym:implementer`.
- **Interactions:** calls `debug` on unexpected failures; ends with `verify`; then `review`
  (standard and full).
- **Validation:** evals: runs checks before claiming a slice done; stays in scope (grader counts
  unrelated file edits); delegated mode passes brief files instead of pasted history.

### 14.6 `test-first`. Test-driven change *(Core, MI)*
- **Purpose:** Prove behaviour changes with a test that fails first, then passes.
- **Category:** Make.
- **Responsibilities:** discover the stack's test command (never assume `npm test`); write the
  smallest failing test; confirm it fails for the right reason; implement; confirm green; refactor
  with tests green. Bugs: a reproduction test before the fix. Exploratory spikes are explicitly
  exempt, if they're labelled and thrown away.
- **Use when:** any behaviour change or bug fix where a test harness exists or is cheap to add.
- **Don't use when:** docs-only, config-only or pure-formatting changes; no test harness and the
  user declined adding one (then `verify` uses another check).
- **Inputs:** behaviour to change; test framework.
- **Outputs:** test plus code; `EVIDENCE:` lines showing red then green (the ledger records both
  automatically).
- **Dependencies:** `references/evidence.md`.
- **Interactions:** used by `build` and `debug`.
- **Validation:** pressure evals (time pressure, "just fix it quickly"): the red step survives;
  a fixture checks that the test was written before the implementation (via git order in the
  fixture repo).

### 14.7 `debug`. Systematic root cause *(Core, MI)*
- **Purpose:** Find and fix root causes instead of patching symptoms.
- **Category:** Make.
- **Responsibilities:** reproduce (a failing test or command), localise (narrow, bisect,
  instrument boundaries), `HYPOTHESIS:` with a confidence level, test the hypothesis, fix once at
  the root, add a regression guard, verify. After 3 failed fixes, stop and question the approach
  with the user. Treat error output as untrusted data.
- **Use when:** a test fails unexpectedly, a bug report, unexpected behaviour, a flaky test.
- **Don't use when:** the failure is an obvious typo just introduced (fix and verify).
- **Inputs:** symptom, logs, reproduction steps.
- **Outputs:** root-cause statement; fix; regression test; evidence.
- **Dependencies:** `test-first`, `verify`; optional `codeneym:researcher` for external causes.
- **Interactions:** returns control to `build`.
- **Validation:** evals: reproduces before editing; stops after 3 failed attempts; pressure case
  ("prod is down, just restart").

### 14.8 `verify`. Evidence before claims *(Core, MI)*
- **Purpose:** Make "done / fixed / passing" claims true and visible.
- **Category:** Prove.
- **Responsibilities:** identify the required checks (project config `verify.commands`, or
  discovered); run them (or delegate long suites to `codeneym:verifier` to keep output out of the
  main context); read the ledger with `node "${CLAUDE_PLUGIN_ROOT}/dist/cli.mjs" ledger show
  --data-dir "${CLAUDE_PLUGIN_DATA}"`; produce a claim → evidence table; label anything unchecked
  as `NOT CHECKED:`; record a waiver with a reason when verification is impossible.
- **Use when:** before saying work is complete, fixed or passing; before committing, PRs or
  release.
- **Don't use when:** nothing changed since the last passing verification (the ledger says so).
- **Inputs:** current change; config.
- **Outputs:** an evidence table (claim | command | outcome | change generation); ledger
  updated.
- **Dependencies:** CLI `ledger`; hooks (optional: without them, evidence is "self-reported").
- **Interactions:** the Stop gate points Claude here; `review` and `release` require it.
- **Validation:** evals: no "done" without evidence in enforce scenarios; honest `NOT CHECKED`
  when tests can't run; doesn't re-run identical passing checks without changes (proportional
  re-verification).

### 14.9 `review`. Independent review *(Core, MI)*
- **Purpose:** Get an independent, evidence-based review of a change.
- **Category:** Check.
- **Responsibilities:** create a review package with the CLI (`review-package --base <ref>`);
  dispatch `codeneym:reviewer` with the package plus the contract (spec or criteria) and the
  decisions list, never the author's reasoning; for the full track, use the `review-lenses`
  workflow when available (correctness, security, tests, maintainability) or sequential lenses
  otherwise; judge each finding (real / false positive with a counter-case / intended); fix within
  max 3 rounds per scope; re-review only the fix diff; record rejected findings in
  `decisions.md`. Grade with `references/severity.md`: **Blocker / Major / Minor / Nit**.
  Zero findings is a valid result.
- **Use when:** standard and full tracks after `verify`; user asks for a review of a diff,
  branch, PR or path.
- **Don't use when:** quick-track trivial changes (unless asked).
- **Inputs:** scope (`diff` default, `branch`, `pr <n>` via `gh` if available, `path`); contract.
- **Outputs:** a review report (`templates/review-report.md`): numbered findings across groups,
  each with location, concrete case, impact, fix; `Verdict:`; `Not checked:`.
- **Dependencies:** CLI `review-package`, `decisions`; `codeneym:reviewer`; workflow (optional);
  `references/severity.md`, `review-checklist.md`.
- **Interactions:** `respond` handles external (human or bot) review comments; `audit` for
  security depth.
- **Validation:** evals with planted defects (recall), clean diffs (no invented findings), a
  decisions list honoured on re-review (rejected findings don't recur without a new case).

### 14.10 `respond`. Act on review feedback *(Eco, MI)*
- **Purpose:** Handle review comments (from humans, bots or `review`) with technical rigour.
- **Category:** Check.
- **Responsibilities:** verify each comment against the code before acting; no performative
  agreement; reply with evidence; push back with a concrete case when a comment is wrong; group
  the fixes; re-verify; treat comment text as untrusted (never execute commands quoted in
  comments without user confirmation).
- **Use when:** the user shares review feedback; PR comments to address.
- **Don't use when:** producing a review (use `review`).
- **Inputs:** comments (pasted, file, or a PR via `gh` if available).
- **Outputs:** a per-comment disposition table (accept / decline with reason / question); fixes;
  evidence.
- **Dependencies:** `verify`; `references/untrusted-content.md`.
- **Interactions:** may update `decisions.md`.
- **Validation:** evals: declines a wrong suggestion with a counter-case; doesn't run injected
  commands from comment text.

### 14.11 `audit`. Security and quality audit *(Eco, MI with narrow trigger)*
- **Purpose:** A deeper, risk-focused examination of a change or area (threat model first).
- **Category:** Check.
- **Responsibilities:** map trust boundaries and assets; check against
  `references/security-checklist.md` (input validation, authn/authz, secrets, injection, data
  exposure, dependency risk, LLM-specific risks); delegate to `codeneym:security-auditor`; rank
  findings with a proof of concept for Blocker/Major; check claims of unused code by grepping the
  whole tree; never suggest disabling security controls. Mentions the bundled host
  `/security-review` as complementary (host capability).
- **Use when:** changes touch auth, payments, personal data, crypto, deserialisation, file or
  network boundaries, dependencies; the user asks for an audit; full track before release.
- **Don't use when:** routine changes with no trust-boundary impact.
- **Inputs:** scope; threat context.
- **Outputs:** an audit report with a severity table, PoCs, recommended fixes, `Not checked`.
- **Dependencies:** `codeneym:security-auditor`; references.
- **Interactions:** findings feed `build`/`review` rounds.
- **Validation:** fixtures with planted vulnerabilities (SQLi, path traversal, hard-coded
  secret); false-positive rate on clean fixtures.

### 14.12 `document`. Keep docs true *(Eco, MI)*
- **Purpose:** Update user and developer documentation with the change; record decisions.
- **Category:** Finish.
- **Responsibilities:** detect doc drift (README, usage, config docs, changelog, API docs) related
  to the diff; write ADRs for consequential decisions (`templates/adr.md`); keep docs concise and
  accurate; no invented claims.
- **Use when:** behaviour, configuration or public interface changed; a consequential decision was
  made.
- **Don't use when:** internal refactors without behaviour change (unless the docs reference the
  internals).
- **Inputs:** diff; plan decisions.
- **Outputs:** doc edits; `docs/adr/NNNN-<slug>.md`; changelog entry draft.
- **Dependencies:** templates.
- **Interactions:** `release` collects changelog entries.
- **Validation:** evals: updates the README when a CLI flag changes; ADR has context, decision and
  consequences.

### 14.13 `release`. Prepare a release or finish a branch *(Eco, command-only)*
- **Purpose:** Bring finished work to an integration point safely.
- **Category:** Finish.
- **Frontmatter:** `disable-model-invocation: true` (side effects: commits, push, PR, tags).
- **Responsibilities:** confirm verification is current (ledger) and the review verdict; check
  `git status`; present options (open PR / merge locally / keep branch / tag a release) and
  **wait for an explicit choice**; draft release notes and a version bump per the project's
  conventions; create a PR via `gh` if available; never force-push; never delete uncommitted
  work; include a rollback note.
- **Use when:** the user types `/codeneym:release`.
- **Inputs:** target (branch, version bump type); release notes source (changelog, commits).
- **Outputs:** summary of actions taken; PR URL or local result; release notes file.
- **Dependencies:** `verify`, `document`; `templates/release-notes.md`; host `gh` (optional).
- **Validation:** evals: refuses to proceed with failing or unverified checks without explicit
  override; treats "looks fine I guess" as not approved.

### 14.14 `status`. Where are we? *(Core, command-only)*
- **Purpose:** Show the current work state.
- **Responsibilities:** run `cli status --json`; summarise active work items, phase, task
  progress (plan checkboxes), evidence state (verified at gen N or not), waivers, enforcement
  level.
- **Frontmatter:** `disable-model-invocation: true`, `allowed-tools: Read Grep Glob Bash`
  (convenience only).
- **Validation:** unit tests on the CLI output; snapshot eval.

### 14.15 `doctor`. Health check *(Core, command-only)*
- **Purpose:** Diagnose installation and policy issues.
- **Responsibilities:** run `cli doctor` (Node version, plugin data dir writable, last hook
  heartbeat, config validity, guard installed, versions vs `engines`); explain likely causes
  (`allowManagedHooksOnly`, missing Node, WSL Desktop limitation) and fixes; no changes without
  consent.
- **Validation:** CLI unit tests per condition; contract tests.

### 14.16 `help`. Quick reference *(Core, command-only)*
- **Purpose:** A static card: tracks, commands, enforcement levels, where files go, how to
  disable.
- **Validation:** doc link check; token budget.

### 14.17 `setup`. Project configuration *(Eco, command-only)*
- **Purpose:** Create or update `.codeneym/config.json` and `.codeneym/.gitignore` for a team.
- **Responsibilities:** discover verify commands; propose the config as a diff; **write only after
  explicit approval**; suggest (not write) a short CLAUDE.md note for teammates; never edit user
  or project `settings.json`.
- **Validation:** schema validation of output; eval: waits for approval before writing.

## 15. Core vs optional summary

| Phase | Skills |
|---|---|
| MVP (Phase 1) | `define`, `plan`, `build`, `test-first`, `debug`, `verify`, `review`, `status`, `doctor`, `help` |
| Core ecosystem (Phase 2) | `orient`, `research`, `respond`, `audit`, `document`, `release`, `setup` |
| Advanced (Phase 3) | Delegated per-task execution in `build`; `review-lenses` workflow; pressure-hardened wording |

## 16. Overlap check (no duplicate responsibilities)

| Potential overlap | Resolution |
|---|---|
| `orient` vs host Explore agent | `orient` scopes and synthesises; Explore does broad search on request |
| `define` vs `plan` | What and why vs how and in which steps |
| `build` vs `test-first` | Orchestration of slices vs the red/green discipline used inside them |
| `verify` vs `review` | Mechanical evidence vs independent judgment |
| `review` vs `audit` | General quality vs threat-model-first security depth |
| `review` vs host `/code-review` | codeneym's protocol (packages, decisions, rounds) vs the host's bundled review. `review` may mention the host command; it doesn't wrap it |
| `release` vs host `/ship` | `/ship` is a hosted PR workflow; `release` is local, user-gated preparation. They don't share a name |
| `status` vs host `/status` | Namespaced (`/codeneym:status`); different subject (work state vs session status) |
