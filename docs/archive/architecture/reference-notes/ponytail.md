> **Archived record, kept as written.** Describes that project at one commit in December 2026. Current: [comparison](../REFERENCE_PROJECT_COMPARISON.md).

> Supporting material for REFERENCE_PROJECT_COMPARISON.md. Produced by a read-only research pass over a shallow clone on 2026-12-15; the repository was never executed. Mentions of "codeneym P0 constraints/rules" refer to an earlier, discarded design and are not part of the Stage 2 architecture.

# Ponytail: reference notes (Stage 2, Part 2)

Permalink base: `https://github.com/DietrichGebert/ponytail/blob/c01848810e995f356b91dfcf5d1d24fa8c5dda67/<path>`

## 1. Snapshot

| Field | Value |
|---|---|
| Repo | https://github.com/DietrichGebert/ponytail |
| Commit | `c01848810e995f356b91dfcf5d1d24fa8c5dda67` (2026-12-14, "Show recorded subagent usage when older chat totals disagree (#1663)") |
| Version | 5.4.0 (`.claude-plugin/plugin.json`, `package.json`, 5 other manifests) |
| License | MIT (`LICENSE`) |
| Files | 234 tracked |
| Languages | JavaScript (CommonJS hooks), TypeScript/TSX (Claude Code "band" mod), Python (benchmarks, Hermes adapter), Markdown (skills, rules), TOML (Gemini commands) |
| Tagline | "Lazy senior dev mode": smallest complete change, stdlib/reuse first, never cut validation/security (`README.md`) |

Files per top-level entry: `assets/` 58 (12 MB, binary, skipped), `benchmarks/` 30, `tests/` 28, `hooks/` 25, `examples/` 12, `.opencode/` 10, `skills/` 8, `commands/` 7, `.github/` 7, `.openclaw/` 7, `scripts/` 6, `i18n/` 4, `pi-extension/` 4, `docs/` 2, `.agents/` 2, `.claude-plugin/` 2, single files for ~14 other host adapters (`.codex-plugin/`, `.cursor/`, `.devin-plugin/`, `.grok-plugin/`, `.kimi-plugin/`, `.kiro/`, `.qoder*/`, `.windsurf/`, `.clinerules/`, `gemini-extension.json`, `plugin.yaml`, `__init__.py`, `opencode.json`, `plugin.json`) and root docs (`README.md`, `AGENTS.md`, `INSTALL.md`, `after-install.md`).

Skipped as binary/media (listed): all of `assets/` (PNG/JPG/SVG: `assets/band/board.png` 1.1 MB, `assets/logo.png` 567 KB, `assets/waitlist-banner*.png` ~370 KB x5, `assets/v5/{review,beforeafter,hero,chart,tests,audit,ladder}-*.png|jpg` localized x5, `assets/task-to-pr/flow.png`, sponsor/customer logos). `i18n/README.*.md` (translations) skipped. Large generated-ish UI code only skimmed: `hooks/band/board.ts` (60 KB, local HTML dashboard), `hooks/band/logo.ts` (50 KB, inline art), `hooks/band/threads.js` (49 KB), `hooks/ponytail-band-import.js` (88 KB).

Reading depth: about 45 files read in full (README, AGENTS.md, CONTRIBUTING, after-install, both workflows, all 7 SKILL.md, all Claude/Codex/Copilot/Gemini/Hermes/Devin manifests, all three Claude hook configs, all 7 hook scripts under `hooks/*.js` except band-import, both statusline-related, `hooks/band/types.d.ts`, 3 TOML commands), about 25 skimmed (band `register.tsx`/`metrics.ts`/`ledger.js`/import, 6 scripts, `docs/agent-portability.md`, benchmark READMEs and latest result, INSTALL.md, OpenCode plugin, Hermes `__init__.py`, test files, one example).

## 2. Architecture and organisation

Ponytail is **one prompt plus many loaders**. The README says it directly: "Ponytail is one prompt: `skills/ponytail/SKILL.md` ... Everything else in this repo loads that prompt into different agents." (`README.md`, "The prompt").

| Part | Path | Role |
|---|---|---|
| Canonical ruleset | `skills/ponytail/SKILL.md` | The always-on behaviour, with a levels table (lite/full/ultra) |
| Compact ruleset | `AGENTS.md` | Same body without frontmatter/levels, for instruction-only hosts; byte-checked against 7 copies by `scripts/check-rule-copies.js` |
| On-demand skills | `skills/ponytail-{review,audit,debt,gain,help,task-to-pr}/SKILL.md` | One-shot workflows, which double as slash commands in Claude Code |
| Lifecycle hooks | `hooks/claude-codex-hooks.json` + `hooks/ponytail-*.js` | SessionStart activation, SubagentStart injection, UserPromptSubmit mode tracking; shared by Claude Code, Codex, CodeBuddy |
| Shared hook libs | `hooks/ponytail-config.js`, `ponytail-runtime.js`, `ponytail-instructions.js`, `ponytail-map.js` | Config resolution, host detection and per-host output shapes, ruleset builder (filters SKILL.md by level), regex codebase map |
| Claude Code mod ("band") | `hooks/claude-band.json` -> `hooks/band/register.tsx` (+ `metrics.ts`, `board.ts`, `ledger.js`, `threads.js`, `rows.mjs`, `navigation.mjs`, `definition-search.mjs`, `logo.ts`, `types.d.ts`) | UI above the prompt: cost, tokens, agent time, reuse %, test status; buttons; local HTML board; CSV ledger; optional webhook |
| Statusline | `hooks/ponytail-statusline.{sh,ps1}` | `[PONYTAIL:ULTRA]` badge read from a flag file |
| Host adapters | `.codex-plugin/`, `.github/plugin/`, `gemini-extension.json` + `commands/*.toml`, `plugin.yaml` + `__init__.py` (Hermes), `.opencode/`, `pi-extension/`, `.cursor/`, `.windsurf/`, `.clinerules/`, `.kiro/`, `.qoder*/`, `.kimi-plugin/`, `.devin-plugin/`, `.grok-plugin/`, `.agents/`, `.openclaw/skills/` (generated) | Thin loaders; matrix in `docs/agent-portability.md` (~35 hosts) |
| Tooling | `scripts/check-rule-copies.js`, `check-versions.js`, `build-openclaw-skills.js`, `publish-openclaw-skills.js`, `cursor-hooks.js`, `uninstall.js` | Drift guards, generators, installer for Cursor, out-of-plugin cleanup |
| Evidence | `benchmarks/` (promptfoo single-shot + `agentic/` headless Claude Code harness), `examples/` (verbatim before/after outputs) | Benchmark-gated ruleset changes |
| Tests | `tests/*.test.js`, `tests/band.test.tsx`, `pi-extension/test/` | `node --test`; Windows job in CI |

## 3. Inventory

### Skills

| Name | Purpose | Trigger / description (abridged) | Size | Notable frontmatter | Supporting files |
|---|---|---|---|---|---|
| `ponytail` | Always-on minimalism ruleset | "Use on any coding task ... and when the user says 'ponytail', 'be lazy', 'simplest solution', 'yagni' ..." | 3.5 KB | `argument-hint: "[lite\|full\|ultra\|off]"`, `license: MIT` | Loaded by hooks via `hooks/ponytail-instructions.js` |
| `ponytail-review` | Diff review: correct > safe > load > tested > fast > lean | "Use for 'review this', 'code review', 'review my PR' ... /ponytail-review" | 5.4 KB | none special | Used by task-to-pr subagents; TOML copy in `commands/ponytail-review.toml` |
| `ponytail-audit` | Whole-repo version of review, ranked, max 20 findings | "audit this codebase", "find bloat", "what can I delete" | 5.5 KB | | |
| `ponytail-task-to-pr` | Task -> worktree -> PR -> up to 10 fresh-reviewer rounds | "run it only when the user calls /ponytail-task-to-pr by name" | 8.5 KB | `disable-model-invocation: true` | Requires `gh`; embeds GraphQL queries |
| `ponytail-debt` | Ledger of `shortcut:` comments | "ponytail debt", "list the shortcuts" | 1.8 KB | | `git grep` command inline |
| `ponytail-gain` | Static benchmark scoreboard | "/ponytail-gain", "what does ponytail save" | 2.2 KB | | Cites `benchmarks/results/2026-10-07-agentic.md` |
| `ponytail-help` | Reference card | "/ponytail-help" | 3.4 KB | | |

`skills/plugin.json` (`{"skills": "."}`) is a skills-folder manifest for other hosts. `.openclaw/skills/*` are generated copies with descriptions shortened to <160 chars (`scripts/build-openclaw-skills.js`).

### Commands

Claude Code has **no command files**: the skills are the slash commands (`/ponytail`, `/ponytail-review`, ...). `commands/*.toml` (7 files) are Gemini CLI / Qwen / Antigravity / Copilot-CLI format; most just inline a condensed copy of the skill (`commands/ponytail-review.toml`) or point at the SKILL.md (`commands/ponytail-task-to-pr.toml`). `.opencode/command/*.md` (7) are OpenCode copies. Sub-commands of `/ponytail` are parsed by the UserPromptSubmit hook, not by the model: `lite|full|ultra|off`, `default <mode>` (persists to config), `band [on|off]`, `band import` (`hooks/ponytail-mode-tracker.js`).

### Agents / personas

No agent definitions. One persona, "lazy senior developer" (`skills/ponytail/SKILL.md`). task-to-pr starts a fresh **general-purpose** subagent per round ("the Agent tool, general-purpose, not a fork"), not a custom agent.

### Hooks

| Event | Matcher | Script | Behaviour | Blocking? |
|---|---|---|---|---|
| SessionStart | `startup\|resume\|clear\|compact` | `hooks/ponytail-activate.js` | Writes mode flag; emits level-filtered SKILL.md body + codebase map (3 s budget, 2,000 chars) + one-time statusline setup nudge as context; on `compact` keeps the live level | No (fail-open, 1 s stdin fallback, 15 s timeout) |
| SubagentStart | (none) | `hooks/ponytail-subagent.js` | Injects the ruleset into every subagent (`hookSpecificOutput.additionalContext`); optional `PONYTAIL_SUBAGENT_MATCHER` regex on `agent_type`, run in `vm` with 100 ms timeout | No |
| UserPromptSubmit | (none) | `hooks/ponytail-mode-tracker.js` | Parses `/ponytail ...` and "stop ponytail"/"normal mode" (whole message only); writes flag/config; emits confirmation context; spawns detached band import | No |
| Mod events (band) | `session.start`, `command.run` (clear/resume/branch), `session.end`, `prompt.submit`, `tool.call` (Bash, Edit, Write), `turn.complete`, `ui.render` (`AbovePrompt`) | `hooks/band/register.tsx` | Tracks tests run via Bash (pass/fail/stale), definitions created/removed/reused per Edit/Write, removed defs still called (`git grep`), cost/tokens/turns per session and subagent; renders UI; writes CSV ledger; POSTs webhook | No; every handler `.catch(($,e,next)=>next(e))` |

Hook command form (`hooks/claude-codex-hooks.json`): shell-form `node -e "require(path.join(process.env.CLAUDE_PLUGIN_ROOT...),process.argv[1])" hooks/ponytail-activate.js`, chosen so one entry works for Claude Code and Codex on Windows and POSIX. Copilot variant has separate `bash`/`powershell` strings with `|| exit 0` (`hooks/copilot-hooks.json`). Cursor and Qoder templates: `hooks/cursor-hooks.json`, `hooks/qoder-hooks.json` (Qoder uses `PreToolUse` with `task|Task` matcher for subagents, per `docs/agent-portability.md`).

### Scripts

| Script | Purpose |
|---|---|
| `scripts/check-rule-copies.js` | Fails if any of 7 rule copies drifts from `AGENTS.md`; canary-checks SKILL.md |
| `scripts/check-versions.js` | 7 version-bearing files must share one X.Y.Z, equal to the release tag in CI (lesson from #260/#262) |
| `scripts/build-openclaw-skills.js` / `publish-openclaw-skills.js` | Generate/publish ClawHub copies; test fails if stale |
| `scripts/cursor-hooks.js` | Merge/unmerge ponytail entries in `~/.cursor/hooks.json`, refusing malformed JSON |
| `scripts/uninstall.js` | Removes out-of-plugin state (flags, config, statusline copies, settings `statusLine` only if it points at ponytail) |

### References / templates

`examples/*.md` (11 verbatim before/after model outputs), `docs/agent-portability.md` (host matrix + "Keep adapters thin" rule), `docs/cursor-hooks.md` (Cursor hook contract record), `INSTALL.md` (per-host install/uninstall).

### Tests / evals

- Unit/integration (`node --test`, ~280 cases): hooks spawned as child processes with crafted env/stdin (`tests/hooks.test.js`, `hooks-windows.test.js`, `hook-stdin-utf8.test.js`), config atomic write (`config-atomic-write.test.js`), every host adapter (`*-plugin.test.js`, `gemini-extension.test.js`, `cursor-hooks.test.js`), band mod with a harness (`band.test.tsx`, 48 cases incl. "the webhook sends the token only over https"), ledger locking (`band-ledger.test.js`), import (`band-import-forks.test.js`, 60), package `files` contents (`package.test.js`), grader self-tests (`behavior.test.js`, `correctness.test.js`).
- Evals: `benchmarks/promptfooconfig*.yaml` (single-shot, 3 arms incl. competitor "caveman"), `benchmarks/behavior.yaml` (behaviour probes e.g. hardware calibration knob), `benchmarks/agentic/` (headless `claude` per cell; deterministic hidden safety checks; `judge.py` over-engineering judge and `complete.py` completeness judge, each gated by `--selftest`; `--rescore` offline).
- CI: `.github/workflows/test.yml` (ubuntu: rule copies, versions, `npm test`, benchmark `--selftest`; windows-latest: Windows hook + config tests), `.github/workflows/publish.yml` (tag `v*`, npm OIDC trusted publishing with provenance; actions pinned to SHAs; `permissions: contents: read`).

## 4. Analysis

### 4.1 Architecture (all lists)

One canonical prompt (`skills/ponytail/SKILL.md`), one compact copy (`AGENTS.md`), and adapters that only *load* it. The runtime builder reads SKILL.md at hook time and drops the levels-table rows for other levels (`hooks/ponytail-instructions.js`, `filterSkillBodyForMode`), so editing the skill changes what every hook-capable host injects. A hard-coded fallback copy exists when SKILL.md cannot be read (`getFallbackInstructions`), which is a second source of truth, guarded only by the invariant-phrase canary in `scripts/check-rule-copies.js`.
Assessment: very clean "single source, many loaders" design. The cost is ~20 adapter folders and 7 version-bearing manifests, held together by drift checks rather than generation (only OpenClaw is generated).

### 4.2 Plugin structure (Ponytail list)

`.claude-plugin/plugin.json` declares `hooks` as an **array** of two files (`./hooks/claude-codex-hooks.json`, `./hooks/claude-band.json`), a `types` path for the mod's TypeScript augmentation, and `userConfig` (`ledger`, `webhookUrl`, `webhookToken` with `sensitive: true`, `sendNames`). There is no `commands/` for Claude and no `agents/`; skills are auto-discovered from `skills/`. `claude-band.json` is a hooks file with `"hooks": {}` and `"modules": ["./band/register.tsx"]`: the mod is shipped as **TSX source**, not a bundle. Marketplace is the same repo (`.claude-plugin/marketplace.json`, `source: "./"`).
Assessment: minimal and readable. For codeneym, our P0 constraints (exec-form hooks, `engines`, bundled `dist/`) are stricter; ponytail has no `engines` field and relies on README prose ("Needs Claude Code 2.1.290 or later", `README.md`).

### 4.3 Skills and workflow organisation / skill design and composition / skill anatomy

- Skills are short (1.8 to 8.5 KB), imperative, numbered steps, with a fixed output contract. No `references/` or scripts folders: everything lives in the SKILL.md body.
- Composition is by **file reference**: task-to-pr's subagent prompt says "Apply the `ponytail-review` skill ... load it with your skill tool, or read `<path of ponytail-review/SKILL.md>`" (`skills/ponytail-task-to-pr/SKILL.md`, 4a). Review and audit are near-copies of each other (same six categories, same four-part finding, same example) rather than sharing a reference.
- Descriptions are long and keyword-rich ("tuned for Claude's skill picker", per `scripts/build-openclaw-skills.js`), with the quoted user phrases that should trigger them.
- `disable-model-invocation: true` on the only side-effecting skill (task-to-pr), plus in-body text "run it only when the user calls /ponytail-task-to-pr by name".
Assessment: adopt the fixed output contracts and the side-effect gating; avoid duplicated review/audit bodies (use a shared reference file).

### 4.4 Modes and behavioural instructions

- Levels `lite | full | ultra | off` (`skills/ponytail/SKILL.md`, "Levels"); `full` default; resolution env `PONYTAIL_DEFAULT_MODE` > `~/.config/ponytail/config.json` (or `%APPDATA%`, `$XDG_CONFIG_HOME`) > `full` (`hooks/ponytail-config.js`).
- Mode state is a flag file: per project at `~/.claude/ponytail-modes/<sha256(CLAUDE_PROJECT_DIR)>` plus a shared `~/.claude/.ponytail-active` for the statusline (`hooks/ponytail-runtime.js`). The code itself notes "sessions in the SAME repo still share one mode ... key by session_id if either matters".
- Compaction re-runs SessionStart; the hook reads `source` from stdin and keeps the live level on `compact` instead of resetting (`hooks/ponytail-activate.js`, bottom).
- Deactivation phrases match only as the **whole message** after a bug where "add a normal mode toggle" turned it off (`isDeactivationCommand`, `hooks/ponytail-config.js`).
- Behavioural core: a 6-rung ladder ("Does it need to exist? ... Already in this codebase? ... Standard library ...") plus a "Never cut" list: "validation at trust boundaries, error handling that prevents data loss, security, accessibility ..." and a reply-ending rule: "End your reply with one or two lines: what you skipped or did not check, and any risk".
- `shortcut: <the limit>, <when to upgrade>` comment convention turns deliberate debt into greppable data, harvested by `ponytail-debt` with a `no-trigger` rot tag.
Assessment: the "never cut" carve-out and the "skipped / not checked / risk" footer are high-value, cheap patterns. The shortcut-marker-to-ledger loop is a clever bridge between a behaviour rule and a tool.

### 4.5 Hooks and automation

- Three classic hooks, all **non-blocking context injectors**; no PreToolUse/PostToolUse gates in Claude Code. Robustness is the main engineering theme: 1 s **ref'd** fallback timer because a Windows PowerShell wrapper swallowed stdin and froze sessions (#443, #790), synchronous `fs.writeSync` because async pipe writes were lost at `process.exit` on macOS (#1043), BOM stripping, fail-open everywhere.
- SubagentStart injection exists because "SessionStart context is parent-thread only and never reaches subagents" (#252) (`hooks/ponytail-subagent.js`). Native Claude needs the `hookSpecificOutput` JSON on SubagentStart, raw stdout on SessionStart (`writeHookOutput`, `hooks/ponytail-runtime.js`).
- Codebase map at SessionStart (`hooks/ponytail-map.js`): regex-extracted top-level exports per folder, `git ls-files`, tests/vendor skipped, shared dirs first, 2,000-char budget, 3 s timeout, `PONYTAIL_MAP=0` opt-out. Purpose: make "reuse first" cheap.
- The band mod (`hooks/band/register.tsx`) is the richest automation: it wraps `tool.call` to classify Bash commands as test runs (`isTestCommand`) and mark tests `stale` after a code edit; diffs definitions on Edit/Write to count reused vs new functions; after each turn greps for callers of removed definitions ("openCallers"); records per-subagent tokens/time; writes a CSV ledger under a cross-process lock (`hooks/band/ledger.js`); renders above the prompt. A comment notes that on managed machines "cc-plugin-sec-default skips every classic.* hook", so the mod cannot rely on hooks for the transcript path.
Assessment: the hooks are a strong model of defensive, fail-open, cross-platform hook code. The band shows how a mod can give *evidence* signals (tests stale/passing, open callers) without blocking anything; codeneym could use the same signals as soft quality gates.

### 4.6 Review / audit / verification (Ponytail list) / code review & QA (Superpowers) / verification & evidence (Agent Skills)

- Priority order "correct, safe, holds under load, tested, fast, lean" (`skills/ponytail-review/SKILL.md`). Review reads beyond the diff: "callers of every changed function, the functions it calls, the tests, the README", and asks for the assumed load to be stated.
- Evidence rule: "Every finding needs a concrete case ... No case, no finding." and "No style taste, no 'consider', no vague worries." Boundary probing: "try the values just below and just above it".
- Fixed 4-part finding (What this is / Problem / Fix / If we skip it), numbered across Must/Should/Nice groups "so the user can say 'fix 2 and 5'", closing `Verdict:`, `Lean: -N lines`, `Not checked:`.
- Audit adds "Map first", "go deep where a mistake costs the most", max 20 findings, and "Before calling code unused, grep the whole tree ... including string or dynamic references" (`skills/ponytail-audit/SKILL.md`).
- Declared shortcuts are "a decision, not a finding, unless the expected load already crosses it": the debt convention feeds back into review.
- Benchmarked: README claims 100% planted problems found vs 87% without the skill, 100% outside the diff vs 78% (`README.md`, "The review, rebuilt").
Assessment: the best part of the repo for codeneym. Adopt the concrete-case rule, numbered cross-group findings, "Not checked" line, and caller-reading. Note they are report-only ("Lists findings, changes no code").

### 4.7 Workflow orchestration / planning and implementation / skill-agent coordination (task-to-pr)

`skills/ponytail-task-to-pr/SKILL.md`:
1. Restate task and plan, explicitly saying it will push, open a PR, publish reviews, reply and resolve; "Wait for the user's go".
2. Worktree detection by comparing `git rev-parse --path-format=absolute --git-dir --git-common-dir`; reuse a linked worktree, else create one; always a feature branch.
3. Implement, run repo tests/linters "Gate on exit code", `gh pr create --body-file`.
4. Review loop, max 10 rounds: each round a **NEW** agent "that has not seen this conversation" (Claude: general-purpose Agent, not a fork; Codex `fork_turns="none"`; fallback `claude -p`; last resort self-review flagged "not independent"). The reviewer posts one GitHub review with inline comments; a **decisions list** of rejected findings with reasons is passed to the next reviewer so they "do not report them again unless you have a new concrete case".
5. Main agent judges each item as Real issue / False positive (prove with a concrete case) / Intended; "Do not accept a finding just because it was written down, and do not reject one just because it is extra work". Normal commits, no force push. Rejected human threads stay open.
6. Stop when a round finds nothing and only answered human threads remain; after round 10 ask. Never merges.
Assessment: a well-specified, host-portable review loop with good anti-sycophancy rules and memory across rounds (decisions list). Weak spots: GitHub-only; review comment authorship detected by a body prefix (spoofable by any commenter); the subagent prompt contains "The user approved posting this review on the PR" which is an authority claim relayed by the parent.

### 4.8 TDD / testing discipline

No TDD skill. The ruleset asks for "one small test or an assert-based self-check" for non-trivial logic ("Lazy code without its check is unfinished"); trivial changes need none. The benchmark measures it with mutation-style injected bugs: 98% of tasks needing a test got one vs 68% no-skill; injected bugs caught 66% vs 46% (`benchmarks/results/2026-10-07-agentic.md`, "Tests"). The band detects test runs and marks results stale after edits.
Assessment: a pragmatic "one good test, not coverage" stance, with honest data (no-skill tests are individually more thorough: 77% vs 69% where a test exists).

### 4.9 Debugging

Only one rule: "Bug fix: before you edit, grep every caller of the function you touch, then fix the root cause once in the shared code." No systematic debugging workflow.

### 4.10 Discovery and invocation / routing

Discovery is by long skill descriptions with trigger phrases; the core skill is also force-loaded by SessionStart so it never depends on model routing. Mode commands are intercepted deterministically by the UserPromptSubmit hook (regex `^[/@$]ponytail`), not left to the model. `/ponytail-help` is a static card. No router skill.

### 4.11 Productivity features

Band (cost, last-turn cost, avg per turn, tokens, agent time, reuse %, tests), compact/detail toggle, buttons to switch level and run review/audit, copy task as Markdown, local HTML board across sessions/projects (`hooks/band/board.ts`), `/ponytail band import` of past transcripts with a hard-coded price table (`hooks/ponytail-band-import.js`), optional team webhook, statusline badge, codebase map.
Assessment: impressive but large (~300 KB of band code vs 30 KB of skills). A lot of surface for a "lazy" plugin.

### 4.12 Command and tool organisation / command design

Skills double as commands; `/ponytail` sub-arguments are handled in the hook. Per-host command copies (TOML, OpenCode MD) duplicate prompt text. `tests/commands.test.js` checks that every registered command has a TOML and an OpenCode copy.

### 4.13 Installation and distribution

Claude: `/plugin marketplace add DietrichGebert/ponytail` then `/plugin install ponytail@ponytail` (`INSTALL.md`). npm package `@dietrichgebert/ponytail` (OpenCode/pi/Kilo) with an explicit `files` allowlist (`package.json`); ClawHub; `npx skills add`; copy-a-rules-file for ~15 instruction-only hosts. Release via tag -> npm OIDC with provenance (`.github/workflows/publish.yml`). The README warns "It never ships `.exe` or `.dll` files; a copy that does is not mine" (supply-chain impersonation). Uninstall leaves state, handled by `scripts/uninstall.js`, which must be run *before* removing the plugin.

### 4.14 Maintenance and extensibility / maintainability

- Strong guards: rule-copy drift check, version-consistency check (all equal *and* equal to tag), generated OpenClaw copies verified stale-free, Windows CI job, issue numbers cited in comments for nearly every defensive line.
- `shortcut:` comments are used in the repo's own code with upgrade triggers (e.g. "a cached per-repo map would lift that if it shows up", `hooks/ponytail-activate.js`).
- Governance: "New skills come from me"; ruleset changes require a 3-arm benchmark, ≥6 runs per arm, a task that should improve and one it might break (`.github/CONTRIBUTING.md`).
- Risks: hard-coded price table in band import will rot; many adapters for fast-moving hosts; review/audit/TOML duplicates.

### 4.15 Methodologies / anti-rationalisation

Anti-rationalisation is expressed as short absolutes rather than tables: "Never cut ...", "No case, no finding", "Do not accept a finding just because it was written down, and do not reject one just because it is extra work", and the `ponytail-gain` "Honesty boundary": "NEVER print a per-repo savings number ... there is no real baseline". The benchmark README self-corrects earlier overstated numbers ("Read this number honestly", `benchmarks/README.md`).

### 4.16 Evaluation and testing (Agent Skills list)

The agentic harness is the most rigorous part (`benchmarks/agentic/README.md`, `run.py`): real headless Claude Code per cell in a fresh copy; baseline is the same agent without the skill; deterministic adversarial checks for safety; tests excluded from LOC; LLM judges for over-engineering and completeness with published rubrics, fixed model, and self-tests that must rank bad above good "before any real scoring is trusted"; offline `--rescore`. Documented contamination lesson: an earlier run's baseline "was secretly running ponytail" because the plugin's SessionStart hook fired on every arm; fixed with `--setting-sources project,local`, per-arm `--plugin-dir`, `CLAUDE_CODE_DISABLE_CLAUDE_MDS=1 CLAUDE_CODE_DISABLE_AUTO_MEMORY=1`, and running outside a git repo (Claude Code shows recent commit messages).
Assessment: adopt this eval design nearly wholesale as an idea (own implementation): arms, hidden checks, judge self-tests, isolation flags.

### 4.17 Progressive disclosure / reference checklists

Little progressive disclosure: no `references/` files; the always-on ruleset (~3.5 KB minus levels table) plus map (≤2,000 chars) is injected every session and into every subagent. Review/audit carry their checklists inline.

### 4.18 Plugin manifests, host adapters, cross-agent compatibility, portable vs host-specific

Portable core = `skills/*/SKILL.md` + `AGENTS.md`; host-specific = manifests, hook JSON, mod, OpenCode/pi/Hermes code. Host detection is env-based in one module (`hooks/ponytail-runtime.js`: `COPILOT_PLUGIN_DATA`, `.vscode/agent-plugins` root, `PLUGIN_DATA` for Codex, `QODER_SESSION_ID`, `CODEBUDDY_PLUGIN_ROOT`, `CURSOR_VERSION`) with one `writeHookOutput` that emits the per-host JSON shape. Cursor double-injection avoidance when the rule file exists (#817). "Adapter Rule: Keep adapters thin" (`docs/agent-portability.md`).

### 4.19 Quality gates and checkpoints

Human checkpoint before side effects (task-to-pr plan approval), exit-code test gate, review loop termination rule, round cap. No hook-enforced gates.

## 5. Claude Code compatibility check (vs v2.1.346, Dec 2026)

Mechanisms used: skills (with `argument-hint`, `license`, `disable-model-invocation`), plugin `hooks` (array of files), `userConfig` with `sensitive`, hook events SessionStart (matcher on `source`), SubagentStart, UserPromptSubmit, `statusMessage` on hook entries, statusLine (via user settings), mods/modules (`"modules"` in a hooks file, `import { atom, read, update } from 'claude-code'`, `on('ui.render', { component: 'AbovePrompt' })`, `$.process.run`, `$.fs`, `$.ui.copy/toast/status`, `$.session.usage/turns/repo`, `$.command.run`), plugin `types` field. No MCP, no output styles, no agents, no commands dir, no LSP.

Things to verify or that look off relative to our P0 constraints:
- Hooks are **shell form** `node -e "..."` with `CLAUDE_PLUGIN_ROOT` read inside JS, not exec form with `args` (our P0 requires exec form).
- No `engines` / minimum version in `plugin.json`; the band's 2.1.290 minimum is only in README.
- Mod shipped as `.tsx` source with relative imports (not a single-file bundle); `plugin.json` `types` key: confirm it is a documented field.
- `docs/agent-portability.md` says Claude Code uses `commands/`, but those are TOML (Gemini format) which Claude Code does not read; Claude gets commands from skills. Doc and `tests/commands.test.js` label ("ships a Claude commands/*.toml") are inaccurate.
- The SessionStart nudge tells the model to edit `~/.claude/settings.json` to add a statusLine ("Proactively offer to set this up"); persistent-config edits by the model should be user-initiated.
- Managed environments may skip classic hooks ("cc-plugin-sec-default skips every classic.* hook", comment in `hooks/band/register.tsx`), so the ruleset injection may silently not happen there; the skill still works when invoked.
- Mode flag is per project, not per session; concurrent sessions in one repo share level.
- Other hosts: Codex (`.codex-plugin`, hooks shared, `$ponytail:` skill prefix), Copilot CLI/VS Code, Cursor, Gemini/Qwen, OpenCode/Kilo, pi/omp, Hermes, Qoder, CodeBuddy, Devin, Grok, Goose, Kimi, Antigravity, OpenClaw and instruction-only hosts.

## 6. Strengths, weaknesses, ideas

Strengths (adopt the idea, not the text):
1. One canonical behaviour file, loaded by thin adapters; drift checks and version checks in CI.
2. Review/audit output contract: concrete case required, four-part finding, numbered across severity groups, Verdict / Not checked lines, read callers beyond the diff, state assumed load.
3. task-to-pr loop: fresh independent reviewer per round, decisions list to stop repeated findings, explicit judge-then-fix rules, round cap, never merge, side-effect skill gated by `disable-model-invocation`.
4. "Skipped / not checked / risk" reply footer and the "never cut" carve-outs.
5. `shortcut:` debt markers + ledger with no-trigger rot detection.
6. Defensive hook engineering: fail-open, never-hang timers, sync stdout, BOM strip, compaction-aware state, SubagentStart parity, validated flag reads (only known values echoed to the model).
7. Benchmark-gated ruleset changes with isolated arms, hidden adversarial checks and self-tested LLM judges.
8. Evidence telemetry in a mod (tests stale after edit, open callers of removed functions) without blocking.

Weaknesses / limitations:
1. Very large adapter surface (~35 hosts) for one prompt; duplicated prompt text in TOML/OpenCode commands and review vs audit.
2. Band/board code (~300 KB) dwarfs the skills; hard-coded model price table; heavy shelling out (`grep`, `git grep`, `node`) per turn.
3. Mode stored per project, not per session; statusline reads the shared last-write flag.
4. No PreToolUse enforcement; all gates are advisory.
5. No debugging, planning or spec workflow; TDD is "one small test".
6. Always-on injection into every subagent by default (token cost; opt-out by env regex only).
7. GitHub-only PR loop; reviewer identity by body prefix.

Ideas to improve on for codeneym:
- Generate all host copies from one source (ponytail only generates OpenClaw) instead of checking drift.
- Put review and audit checklists in one shared reference file used by both skills and the reviewer agent.
- Per-session mode state keyed by `session_id`, with project default.
- A dedicated read-only reviewer agent definition (tools restricted) instead of a general-purpose subagent told "Change no code".
- Turn band-style evidence (tests stale, open callers) into an optional Stop-time checkpoint that asks before claiming done.
- Declare `engines`, use exec-form hooks, bundle mods.
- Fetch pricing from Claude Code usage data rather than a hard-coded table (ponytail already prefers `$.session.usage()` live).

## 7. Security observations

- Hooks run Node via shell-form `node -e` (path from `CLAUDE_PLUGIN_ROOT` passed through JS, not interpolated into the shell string; low risk). Copilot variant runs both bash and PowerShell strings.
- Statusline: suggested command is `powershell -ExecutionPolicy Bypass -File "<config dir>\ponytail-statusline.ps1"`; the script is re-copied from the plugin into `~/.claude` every session (temp + rename, `COPYFILE_EXCL`, chmod 644). Path embedded only if `isShellSafe` allowlist passes. The model is told to "Proactively offer" editing `settings.json`.
- Network: optional webhook POST of each task row after every turn; https only (plain http allowed for localhost), Bearer token from `sensitive` userConfig (keychain), task names omitted unless `sendNames` (`hooks/band/metrics.ts`, `webhookRequest`). Default empty: "nothing leaves this machine".
- Band opens a local HTML file via `cmd /c start` / `open` / `xdg-open`; board escapes task data ("the board carries every task as data no name can break out of", `tests/band.test.tsx`).
- Prompt-injection surface: the codebase map injects repo-derived identifiers into context at every session start and into every subagent (bounded by regex `NAME`, `SAFE_PATH`, 2,000 chars). Flag file contents are normalised to known modes before echoing. task-to-pr reads tickets, issues and PR comments from others (untrusted) and acts on them; its subagent prompt asserts "The user approved posting this review"; reviewer-comment identity relies on a body prefix.
- No auto-approvals or permission changes in the plugin. The benchmark harness runs cells with `bypassPermissions` (developer tooling only, `benchmarks/agentic/README.md`).
- Detached background process for `band import` (reads all past transcripts locally).
- Config writes are hardened (hard-link refusal, ACL preservation, atomic rename, symlink-aware) (`hooks/ponytail-config.js`).
- Supply chain: npm OIDC provenance, actions pinned by SHA, README warning about impersonating copies.

## 8. Open questions

1. Is the `types` field in `plugin.json` and the `"modules"` key inside a hooks JSON the documented way to ship a mod in v2.1.346, or legacy? Does a mod need bundling?
2. Do managed/enterprise policies really skip classic plugin hooks while running mods (comment in `register.tsx`), and how should codeneym degrade there?
3. Is injecting the full ruleset into every subagent worth the tokens? Ponytail made it opt-out by regex; should codeneym default to scoped injection?
4. Can Claude Code tell a skill invocation apart from a hook-parsed sub-command (e.g. `/ponytail band`) cleanly, or does the skill body also load on `/ponytail band`?
5. The benchmark's isolation flags (`--setting-sources`, `CLAUDE_CODE_DISABLE_CLAUDE_MDS`, `CLAUDE_CODE_DISABLE_AUTO_MEMORY`): are these current and sufficient for our own eval harness?
