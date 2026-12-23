# codeneym: Command Architecture and Catalog

> **Archived record, kept as written.** Stage 3.1 added `orchestrate` and four commands: `arena`, `interrogate`, `autopilot` and `pickup`. Current: [Skills, commands and agents](../../USER_GUIDE.md#skills-commands-and-agents).

> Stage 2 deliverable 9 of 19 · 2026-12-15 · Status: for review
> Labels: [V] verified · [A] assumption · [R] recommendation · [U] unresolved.

## 1. Command model

In Claude Code, skills and commands are one system (F-08). **Every codeneym command is a skill**
invoked as `/codeneym:<name>`. There is no `commands/` directory, and no command duplicates a
skill (ADR-003). Two behaviours:

| Kind | Frontmatter | Who can start it | Listing cost |
|---|---|---|---|
| Methodology command | default | User (`/codeneym:<name>`) **or** Claude (when relevant) | Description in context |
| Command-only | `disable-model-invocation: true` | User only. If Claude tries without the user having typed the command, Claude Code blocks the call ([V-today] skills) | None |

Design goals: easy to remember (one verb per lifecycle step), consistent arguments, no two
commands doing the same job, and safe defaults for side effects.

## 2. Syntax conventions

```
/codeneym:<verb> [target] [--flag[=value] ...] [free text]
```

- **Target** (optional, positional): a scope or a file. Recognised forms: a path, `diff`
  (working tree vs HEAD), `staged`, `branch` (vs default branch), `pr <n>`, `plan <path>`,
  `task <n>`.
- **Flags:** `--track=quick|standard|full`, `--delegate`, `--lenses=a,b`, `--base=<ref>`,
  `--json` (status/doctor).
- **Free text:** treated as the request description.
- The skill receives everything in `$ARGUMENTS` (with optional named `arguments`, [V] skills
  "Available string substitutions"). Parsing is done by the skill's procedure, with examples. The
  CLI never parses user free text.
- `argument-hint` in frontmatter shows the syntax in the `/` menu ([V] skills).

## 3. How commands pass context

| Context | How |
|---|---|
| User arguments | `$ARGUMENTS` substitution |
| Plugin paths | `${CLAUDE_PLUGIN_ROOT}` and `${CLAUDE_PLUGIN_DATA}` substituted in skill text ([V-today] skills), passed to the CLI as arguments |
| Work state | `.codeneym/run/<work-id>/` files; `cli status --json` |
| Project conventions | `.codeneym/config.json` (read by the CLI and hooks; skills ask the CLI) |
| Prior conversation | Normal conversation context; long artifacts are referenced by path |

## 4. Missing information

1. If a required target can't be inferred (for example `/codeneym:review` with no changes and no
   target), the skill says what it looked for and asks **one** question with the likely options.
2. If an argument is ambiguous (`pr 12` but `gh` isn't installed), the skill explains the
   limitation and offers an alternative (a pasted diff or `branch`).
3. Never invent paths, PR numbers or commands. Prefer asking over guessing when a wrong guess
   would cause side effects.

## 5. Output structure (all commands)

1. **One status line** first: `codeneym <verb>: <result>`, e.g. `codeneym review: 3 findings
   (1 Major), verdict CHANGES_REQUESTED`.
2. **Body** in the skill's output contract (templates).
3. **Footer:** `NOT CHECKED:` (if anything) and `NEXT:` (one suggested next step, never executed
   automatically).

## 6. Error handling

| Error | Behaviour |
|---|---|
| CLI missing or `node` unavailable | Explain; continue without CLI features (self-reported evidence, packages built by asking Claude to run `git diff` instead); suggest `/codeneym:doctor` |
| CLI returns an error code (`CN_<AREA>_<REASON>`) | Show the code and its one-line meaning; follow the documented recovery |
| Invalid project config | Use defaults; say so; suggest `/codeneym:setup` |
| Host tool denied (e.g. WebFetch for research) | Report "unable to <action> due to permissions"; don't retry in loops |
| Side effect refused by the user | Stop; summarise the state; no partial pushes |

---

## 7. Command catalog

Arguments in `[]` are optional; `<>` are placeholders. "Invokes" lists skills, agents, workflow
and CLI.

| # | Command | Purpose | Kind |
|---|---|---|---|
| 1 | `/codeneym:orient` | Understand the relevant code before changing it | MI |
| 2 | `/codeneym:define` | Agree on goal and acceptance criteria | MI |
| 3 | `/codeneym:research` | Investigate a technical question with sources | MI |
| 4 | `/codeneym:plan` | Choose an approach and break it into tasks | MI |
| 5 | `/codeneym:build` | Implement in verified slices (or execute a plan) | MI |
| 6 | `/codeneym:test-first` | Drive one behaviour change with red → green | MI |
| 7 | `/codeneym:debug` | Find and fix a root cause | MI |
| 8 | `/codeneym:verify` | Run checks and produce evidence | MI |
| 9 | `/codeneym:review` | Independent review of a change | MI |
| 10 | `/codeneym:respond` | Work through review feedback | MI |
| 11 | `/codeneym:audit` | Security/quality audit | MI |
| 12 | `/codeneym:document` | Update docs and record decisions | MI |
| 13 | `/codeneym:release` | Prepare a release or finish a branch | Command-only |
| 14 | `/codeneym:status` | Show work and evidence state | Command-only |
| 15 | `/codeneym:doctor` | Diagnose installation and policy issues | Command-only |
| 16 | `/codeneym:help` | Quick reference | Command-only |
| 17 | `/codeneym:setup` | Create or update project config | Command-only |

### 7.1 `/codeneym:orient`
- **Syntax:** `/codeneym:orient [path|area] [free text]`
- **Required:** none. **Optional:** path or area; task description.
- **Flow:** read the request → find entry points (Grep/Glob; Explore agent for broad scope) →
  identify tests and the verify command → list risks → propose `TRACK:`.
- **Dependencies:** host Explore (optional); `references/tracks.md`.
- **Result:** orientation note (chat; a file in the full track).

### 7.2 `/codeneym:define`
- **Syntax:** `/codeneym:define [--track=standard|full] <feature or problem>`
- **Required:** a description (asks if missing).
- **Flow:** restate → ≤ 3 questions → criteria + non-goals + assumptions → (full) write the spec
  file → plan-critic pass → **end the turn for approval**.
- **Dependencies:** `templates/spec.md`; `codeneym:plan-critic`.
- **Result:** definition block or spec file with status `draft | approved`.

### 7.3 `/codeneym:research`
- **Syntax:** `/codeneym:research <question> [--depth=quick|thorough]`
- **Flow:** frame question → delegate to `codeneym:researcher` → synthesise with sources →
  optional research note.
- **Dependencies:** WebFetch/WebSearch permissions.
- **Result:** sourced answer; `UNVERIFIED:` items.

### 7.4 `/codeneym:plan`
- **Syntax:** `/codeneym:plan [spec <path>] [--track=standard|full] [free text]`
- **Flow:** load spec/definition → options + decision → tasks with verification → (full) plan file
  + plan-critic → end the turn for approval.
- **Dependencies:** `templates/plan.md`; plan-critic.
- **Result:** task list or plan file.

### 7.5 `/codeneym:build`
- **Syntax:** `/codeneym:build [plan <path>] [task <n>|all] [--delegate] [--track=...] [free text]`
- **Required:** a request or a plan.
- **Flow:** state the track → workspace init (CLI) → for each slice/task: (delegate? `cli brief` →
  `codeneym:implementer` : inline) → `test-first` → focused checks → status line → after all
  tasks: `verify` → suggest `review`.
- **Bounded autonomy (`task all`):** one approval at the start; a hedged reply isn't approval;
  requires a clean `git status` or a user-acknowledged baseline; stops on failure, ambiguity or an
  irreversible step.
- **Dependencies:** CLI `workspace`, `brief`; implementer; `test-first`, `verify`.
- **Result:** changes + per-task statuses + evidence.

### 7.6 `/codeneym:test-first`
- **Syntax:** `/codeneym:test-first <behaviour or bug>`
- **Flow:** detect the test command → failing test → confirm red → implement → green → refactor.
- **Result:** test + code + red/green evidence.

### 7.7 `/codeneym:debug`
- **Syntax:** `/codeneym:debug <symptom | failing command | issue text>`
- **Flow:** reproduce → localise → hypothesis → test hypothesis → root fix → regression test →
  verify; stop after 3 failed fixes.
- **Result:** root-cause statement, fix, guard test, evidence.

### 7.8 `/codeneym:verify`
- **Syntax:** `/codeneym:verify [--all] [--delegate]`
- **Flow:** determine checks (config/discovered) → run (or delegate to verifier) → `cli ledger
  show` → claim → evidence table → waiver if impossible (with reason).
- **Result:** evidence table; ledger updated.

### 7.9 `/codeneym:review`
- **Syntax:** `/codeneym:review [diff|staged|branch|pr <n>|<path>] [--base=<ref>] [--lenses=correctness,security,tests,maintainability]`
- **Flow:** `cli review-package` → reviewer (or the review-lenses workflow) → judge findings →
  (optional) fix rounds ≤ 3 → `cli decisions add` for rejected findings → report.
- **Dependencies:** CLI; reviewer; workflow (optional); `gh` (optional, for `pr`).
- **Result:** review report with verdict.

### 7.10 `/codeneym:respond`
- **Syntax:** `/codeneym:respond [pr <n>|<file>] [free text or pasted comments]`
- **Flow:** collect comments → verify each against the code → disposition table → fixes →
  verify → draft replies (posting replies needs explicit user approval).
- **Result:** disposition table; fixes; reply drafts.

### 7.11 `/codeneym:audit`
- **Syntax:** `/codeneym:audit [diff|branch|<path>] [--focus=security|quality|deps]`
- **Flow:** threat model → security-auditor → rank → report; offer fixes via `build`.
- **Result:** audit report.

### 7.12 `/codeneym:document`
- **Syntax:** `/codeneym:document [diff|<path>] [--adr "<decision>"]`
- **Flow:** detect doc drift → update docs → ADR if requested or consequential → changelog
  draft.
- **Result:** doc edits, ADR file, changelog entry.

### 7.13 `/codeneym:release` *(command-only)*
- **Syntax:** `/codeneym:release [pr|merge|keep|tag] [--bump=patch|minor|major]`
- **Flow:** check evidence is current (ledger) + review verdict → `git status` → present options
  with consequences → **wait for an explicit choice** → execute the chosen path (PR via `gh` if
  present) → release notes + rollback note.
- **Never:** force push, delete uncommitted work, publish packages without explicit instruction.
- **Result:** actions performed and their URLs/paths.

### 7.14 `/codeneym:status` *(command-only)*
- **Syntax:** `/codeneym:status [--json]`
- **Flow:** `cli status` → summary (work items, phase, tasks done/total, evidence at gen N,
  waivers, enforcement level).

### 7.15 `/codeneym:doctor` *(command-only)*
- **Syntax:** `/codeneym:doctor [--json]`
- **Flow:** `cli doctor` → checks (Node ≥ required, data dir writable, hooks heartbeat present this
  session, config valid, guard installed, Claude Code version vs `engines` if determinable) →
  explanation + fixes (no automatic changes).

### 7.16 `/codeneym:help` *(command-only)*
- **Syntax:** `/codeneym:help [topic]`
- **Flow:** print the static card, or the section for a topic (`tracks`, `evidence`, `guard`,
  `config`).

### 7.17 `/codeneym:setup` *(command-only)*
- **Syntax:** `/codeneym:setup [--enforcement=advise|enforce]`
- **Flow:** discover verify commands → propose `.codeneym/config.json` + `.codeneym/.gitignore` as
  a diff → write after approval → suggest an optional CLAUDE.md snippet (the user adds it).

## 8. Memorability and anti-duplication review

- One verb per lifecycle step: orient, define, research, plan, build, verify, review, audit,
  document, release, plus support verbs test-first, debug and respond.
- No synonyms (there is no "/check" next to "/verify", and no "/spec" next to "/define").
- Utilities are clearly separated (`status`, `doctor`, `help`, `setup`).
- Each command maps 1:1 to a skill. Agents and workflows are implementation details, never
  separate commands.
