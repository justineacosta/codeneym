# codeneym: Hooks, Automation and MCP Design

> **Archived record, kept as written.** Since then: edits through the shell count, a failed check stays open until it passes, the evidence hook shows the route, and the guard has more rules. Current: [Hooks](../../ARCHITECTURE.md#hooks) · [The guard plugin](../../USER_GUIDE.md#the-guard-plugin).

> Stage 2 deliverable 11 of 19 · 2026-12-15 · Status: for review
> Labels: [V] verified · [A] assumption · [R] recommendation · [U] unresolved. Doc paths are
> relative to `https://code.claude.com/docs/en/`. Configuration snippets are **design
> illustrations**, not implementation files.

## 1. Principles

1. **Hooks check facts; skills make judgments** (ADR-004).
2. **Documented inputs only.** Never parse the transcript JSONL (F-26).
3. **Exec form, bundled Node, no shell** (F-19): `"command": "node", "args":
   ["${CLAUDE_PLUGIN_ROOT}/dist/hooks/<name>.mjs"]`.
4. **Fail open by default** (F-20). Guard hooks may fail closed only when the user opts in.
5. **Never `allow`** (F-18, F-23). Hooks add context, warn, ask or deny.
6. **Fast and quiet:** p95 ≤ 150 ms, no network, no output when there is nothing to say.
7. **Never modify user files** from hooks. Hooks write only to `${CLAUDE_PLUGIN_DATA}`.

## 2. Core plugin hooks (`codeneym`)

| ID | Event | Matcher | Purpose | Effect | Blocking? |
|---|---|---|---|---|---|
| HK-1 `session-digest` | `SessionStart` | `startup\|resume\|clear\|compact` | Inject a ≤ 600-token digest: tracks, commands, active work, enforcement level, verify commands, health warnings; initialise or keep the session ledger | `hookSpecificOutput.additionalContext` | No |
| HK-2 `change-tracker` | `PostToolUse` | `Edit\|Write\|NotebookEdit` | Increment the change generation for in-scope paths; record the last edit | none (silent) | No |
| HK-3 `evidence-recorder` (pass) | `PostToolUse` | `Bash\|PowerShell` | If the command matches a verification pattern, record `pass` at the current generation | none | No |
| HK-4 `evidence-recorder` (fail) | `PostToolUseFailure` | `Bash\|PowerShell` | If the command matches, record `fail` with the exit code parsed from `error`'s first line `Exit code N` ([V-today] hooks#posttoolusefailure) | none | No |
| HK-5 `stop-gate` | `Stop` | (none) | Compare the generation to the last pass; advise or enforce | `systemMessage` (advise) or `decision: "block"` + `reason` (enforce) | Only in enforce |

All five run one bundled entry (`dist/hooks/core.mjs <event>`) or five small bundles (decided in
Stage 3 after latency measurement, R-03). [R]

### 2.1 Illustrative `hooks/hooks.json` (design only)

```json
{
  "hooks": {
    "SessionStart": [{ "matcher": "startup|resume|clear|compact",
      "hooks": [{ "type": "command", "command": "node",
        "args": ["${CLAUDE_PLUGIN_ROOT}/dist/hooks/session-digest.mjs"], "timeout": 5 }] }],
    "PostToolUse": [
      { "matcher": "Edit|Write|NotebookEdit",
        "hooks": [{ "type": "command", "command": "node",
          "args": ["${CLAUDE_PLUGIN_ROOT}/dist/hooks/change-tracker.mjs"], "timeout": 5 }] },
      { "matcher": "Bash|PowerShell",
        "hooks": [{ "type": "command", "command": "node",
          "args": ["${CLAUDE_PLUGIN_ROOT}/dist/hooks/evidence-recorder.mjs", "pass"], "timeout": 5 }] }],
    "PostToolUseFailure": [{ "matcher": "Bash|PowerShell",
      "hooks": [{ "type": "command", "command": "node",
        "args": ["${CLAUDE_PLUGIN_ROOT}/dist/hooks/evidence-recorder.mjs", "fail"], "timeout": 5 }] }],
    "Stop": [{ "hooks": [{ "type": "command", "command": "node",
      "args": ["${CLAUDE_PLUGIN_ROOT}/dist/hooks/stop-gate.mjs"], "timeout": 5 }] }]
  }
}
```

Matcher syntax note: matchers are **strings**. Using an array under PreToolUse,
PermissionRequest or PreSkillShellCommand invalidates all hooks in that file ([V] Stage 1 Part C,
group 08). The contract checker rejects array matchers everywhere.

### 2.2 Hook behaviour details

**HK-1 session-digest**
- Reads `.codeneym/config.json` (validated against the schema; invalid → defaults + warning
  line), `.codeneym/run/*/state.json` (active work item), the ledger for `session_id`, and user
  options from `CLAUDE_PLUGIN_OPTION_*` env vars ([V] plugins/components: hook processes receive
  them).
- Writes a heartbeat (`lastHookAt`) into the ledger for `doctor`.
- Text is factual ("Project verify commands: pnpm test, pnpm lint. Enforcement: advise."), as hooks
  guidance recommends ([V] hooks#add-context-for-claude).
- On `compact`/`resume`: keeps the existing ledger. On `startup`/`clear`: starts or keeps the
  ledger by `session_id`.

**HK-2 change-tracker**
- Path from `tool_input.file_path` (Edit/Write) or `notebook_path` (NotebookEdit). It is
  normalised relative to `cwd`; out-of-repo or ignored paths (`evidence.ignore`, defaults
  `**/*.md`, `docs/**`) don't increment the generation.
- Edits made by Bash (e.g. `sed -i`, code generators): when Claude Code records
  `tool_response.bashEditDiff` on a Bash PostToolUse (auto and `bypassPermissions` modes, or
  anywhere with `bashEditDiffEnabled`; v2.1.269+; public beta), the evidence-recorder also
  increments the generation for in-scope files listed there ([V-today] hooks, Bash tool input
  section). The docs call this list best effort and "not to enforce a policy". codeneym therefore
  uses it only to mark evidence *stale* (making the gate more cautious), never to prove that
  nothing changed. Since 0.4.0 the ledger also compares file hashes
  in git repositories, so Bash edits are seen without it (O-D21).

**HK-3/4 evidence-recorder**
- Classification: exact/prefix match against `verify.commands` from project config. Without
  config, a built-in runner list is matched on the first simple command of the pipeline
  (`npm|pnpm|yarn|bun run? test`, `pytest`, `python -m pytest|unittest`, `go test`, `cargo
  test|clippy`, `dotnet test`, `mvn|gradle(w)? test|check`, `make test|check`, `deno test`,
  `tsc --noEmit`, `eslint`, `ruff`, `mypy`, `phpunit`, `rspec`, `mix test`).
- Records `{kind:"verify", gen, cmd (redacted), outcome, exit, durationMs, agentType}`.
- Ignores commands with `interrupted: true`.

**HK-5 stop-gate**
- Inputs: `stop_hook_active`, `last_assistant_message` ([V-today] hooks#stop-input).
- Unverified = `gen > 0` and no `pass` record with `gen == current`, and no waiver for the current
  generation.
- `advise`: `{"systemMessage": "codeneym: 3 code edits since the last passing check (pnpm test).
  Run /codeneym:verify or ask Claude to verify."}`. It is user-visible and doesn't steer Claude.
- `enforce`: `{"decision":"block","reason":"codeneym: code changed since the last passing
  verification. Run the project's checks (pnpm test), or if verification isn't possible, record a
  waiver: node \"<root>/dist/cli.mjs\" ledger waive --data-dir \"<data>\" --session <id> --reason
  \"...\""}`. The paths are filled in from the hook's environment.
- Cap: ≤ `maxBlocks` (default 2) per generation. Stays below Claude Code's 8-continuation cap
  ([V-today] hooks).
- **Not** a completion-claim detector. It doesn't try to judge whether `last_assistant_message`
  claims "done", because that would be a brittle heuristic. It checks only the mechanical fact.
  [R]

## 3. Guard plugin hooks (`codeneym-guard`)

| ID | Event | Matcher | Purpose | Decision |
|---|---|---|---|---|
| GD-1 `bash-guard` | `PreToolUse` | `Bash\|PowerShell` | Detect destructive or irreversible commands | `ask` (default) or `deny` per rule severity and config |
| GD-2 `write-guard` | `PreToolUse` | `Edit\|Write\|NotebookEdit` | Detect secrets in new content; protected-file writes | `deny` for high-confidence secrets outside test fixtures; `ask` otherwise |

### 3.1 Rule set v1 [R]

| Rule | Examples | Default |
|---|---|---|
| Recursive delete outside the project or of broad targets | `rm -rf /`, `rm -rf ~`, `rm -rf ..`, `rm -rf *` at repo root, `Remove-Item -Recurse -Force C:\` | deny |
| Recursive delete inside the project | `rm -rf build/` | none (normal permissions) |
| History rewrite / forced update | `git push --force`, `--force-with-lease` to protected branches, `git reset --hard` with uncommitted changes, `git clean -fdx`, `git branch -D` of protected branches, `git filter-branch`, `git rebase` of protected branches | ask |
| Remote script execution | `curl … \| sh`, `iwr … \| iex` | ask |
| Permission or ownership blasts | `chmod -R 777`, `chown -R` outside the project | ask |
| Credential stores | writes to `~/.ssh`, `~/.aws/credentials`, `.npmrc` with tokens | ask |
| Database destruction | `DROP DATABASE`, `DROP TABLE`, `TRUNCATE` in CLI clients | ask |
| Package publish | `npm publish`, `cargo publish`, `twine upload`, `gh release create` | ask |
| Secrets in written content | AWS `AKIA…`, GitHub `ghp_`/`github_pat_`, Slack `xox[abposr]-`, Stripe `sk_live_`, Google `AIza…`, private key headers, Anthropic-style `sk-ant-` | deny (ask in `**/test*/**`, `**/fixtures/**`) |
| Protected files | `.env*`, `*.pem`, `id_*` | ask |

- **Parsing:** a small bundled tokenizer splits on `;`, `&&`, `||`, `|` and subshells, and
  normalises flags (`-rf` = `-r -f`, `--force`). If parsing fails, only high-confidence substring
  rules apply (fewer false positives).
- **Output:** `hookSpecificOutput.permissionDecision` = `ask` | `deny` with a
  `permissionDecisionReason` in plain language ("Force-pushing to `main` rewrites shared history.
  codeneym-guard asks before doing this.").
- **Configuration:** user options (`destructive`: `ask|deny`; `secrets`: `deny|ask`;
  `failClosed`: boolean). The project can tighten (`guard.destructive: "deny"`, extra protected
  branches) but never loosen.
- **Fail closed (opt-in):** with `failClosed: true`, the guard returns `deny` when its own
  analysis errors out. `hooks.json` doesn't set `onFailure: "block"`, because that field is static
  (it can't follow a user option). It would also block every shell command on machines where
  `node` can't be spawned. Organisations that need hard fail-closed behaviour can define managed
  hooks with `onFailure: "block"` ([V] hooks, v2.1.295+). Default is fail-open (R-09).

## 4. Scripts and local automation

### 4.1 What is a script vs what stays in skills

| Belongs in code (CLI/hooks) | Belongs in skills |
|---|---|
| Deterministic, repeatable transformations: extracting a task brief from a plan, building a review package from git, ledger reads and writes, config validation, health checks | Judgment: what to test, whether a finding is real, how to decompose a feature, when to stop |
| Anything that must be identical on all OSes | Anything that depends on the project's domain |
| Anything parsing structured data (JSON, git output) | Communication with the user |

### 4.2 CLI helper `dist/cli.mjs` (single bundled ESM file, no runtime deps)

Invocation from skills: `node "${CLAUDE_PLUGIN_ROOT}/dist/cli.mjs" <command> [options]` (the path is
substituted in skill text, [V-today] skills).

| Command | Purpose | Input | Output | Exit codes |
|---|---|---|---|---|
| `workspace init --work <slug>` | Create `.codeneym/run/<id>/` and `.codeneym/.gitignore` (ignores `run/`) | slug | path (JSON with `--json`) | 0 ok · 2 not a git repo |
| `brief --plan <path> --task <n> --work <id>` | Extract global constraints, interfaces and task N into `task-<n>-brief.md` | plan markdown | brief path | 0 · 1 task not found · 2 malformed plan |
| `review-package --base <ref> [--head HEAD] --work <id> [--paths ...]` | Write log, stat, `diff -U10` and contract excerpt into `review-<n>.md` | git refs | package path, size | 0 · 1 empty diff · 3 invalid range |
| `decisions add --work <id> --finding <id> --decision <rejected\|intended\|deferred> --reason <text>` | Append to `decisions.md` | args | — | 0 |
| `ledger show --data-dir <d> --session <id> [--json]` | Show generation, records, verified state | ledger | text/JSON | 0 · 4 no ledger (hooks inactive) |
| `ledger waive --data-dir <d> --session <id> --reason <text>` | Record a waiver for the current generation | reason (≥ 15 chars) | — | 0 · 4 |
| `status [--json]` | Summarise work items, plan progress, evidence | workspace + ledger | text/JSON | 0 |
| `doctor [--json]` | Health checks | env, files | report | 0 healthy · 5 problems found |
| `config validate [--json]` | Validate `.codeneym/config.json` | file | errors | 0 · 6 invalid |

**Session id for CLI calls:** skills pass `--session "${CLAUDE_SESSION_ID}"`.
`${CLAUDE_SESSION_ID}` is substituted in local and plugin skill content ([V-today] skills,
"Available string substitutions"). It isn't substituted for skills served over MCP, and synced
skills may receive it as literal text ([V-today] skills). codeneym's skills are plugin skills, so
substitution applies. As a fallback (for example, if the literal placeholder arrives), the
session-digest hook writes the current session id to `.codeneym/run/.session` (git-ignored), and
the CLI uses it when `--session` is missing or still contains `${`. The ledger is keyed by session
id, so concurrent sessions in one repository don't collide.

**Contracts:**
- stdout: human text by default, JSON with `--json` (schema-versioned `{ "schema":
  "codeneym.<cmd>/1", ... }`).
- stderr: diagnostics. Error lines start with `CN_<AREA>_<REASON>` codes (e.g.
  `CN_PLAN_TASK_NOT_FOUND`, `CN_GIT_INVALID_RANGE`, `CN_LEDGER_UNAVAILABLE`).
- No network access. No writes outside `.codeneym/` and `--data-dir`.
- Portability: pure Node APIs. Git is invoked with `execFile` (no shell) and argument arrays. Paths
  are normalised with `path.posix` for output, native for I/O.

### 4.3 Error handling (hooks and CLI)
- Hooks: wrap everything in try/catch, log (opt-in) and exit 0 silently. Stdin is read with a
  timeout (defensive pattern from PT `hooks/ponytail-runtime.js`: Windows stdin edge cases). Output
  is written synchronously before exit.
- CLI: validate arguments first; atomic writes (temp + rename); lock files with stale-lock
  recovery (age > 30 s).

### 4.4 Testing requirements
- Unit tests for classifiers (verification patterns, guard rules, tokenizer), ledger operations,
  config merge (tighten-only), brief extraction and review-package range guards.
- Contract tests: hook stdin fixtures per event (taken from documented examples) → expected
  stdout/exit code.
- Process tests: spawn the bundled hook with fixture stdin on Windows, macOS and Linux runners;
  measure latency.

## 5. Workflow script (`workflows/review-lenses.js`)

- **Purpose:** run review lenses in parallel (correctness, security, tests, maintainability),
  then merge.
- **API:** dynamic workflow script with `meta`, `agent()`, `parallel()` (F-16). No imports, no
  `Date.now()`/`Math.random()` ([V] workflows).
- **Agents:** `codeneym:reviewer` (per lens) and `codeneym:security-auditor` (security lens).
- **Permissions:** in `-p`/SDK, needs a `Workflow(codeneym:review-lenses)`-style permission rule or
  a hook approval ([V] workflows). In interactive use, normal prompting applies. codeneym doesn't
  auto-approve it.
- **Fallback:** if the Workflow tool is unavailable or denied, `review` runs the lenses
  sequentially in the main thread.
- **Testing:** dry runs in eval cases; static check that the script uses only the documented API.

## 6. MCP integrations

### 6.1 Decision: ship **no** MCP server in v1 (ADR-011)

| Reason | Evidence |
|---|---|
| Everything codeneym needs locally is achievable with hooks + CLI + files | §2–§4 |
| Admin policy (`managed-mcp.json`) can disable plugin MCP servers, so a dependency would break under policy | F-25 |
| MCP tool definitions can affect prompt caching when tool search is off | F-33 |
| Extra attack surface (a server process with the user's privileges) | F-24 |
| Protocol churn (2026-07-28 breaking revision) | F-27 |

### 6.2 Candidate integrations evaluated

| Candidate | Problem it solves | Necessary? | Optional/required | External dependency | Auth & permissions | Security risks | Alternative chosen |
|---|---|---|---|---|---|---|---|
| codeneym state server (ledger/workspace as MCP tools) | Structured access to state | No | — | none | none | process surface | **CLI via Bash** (rejected MCP) |
| GitHub (PRs, reviews, comments) | `review pr <n>`, `respond`, `release` | Helpful | Optional | GitHub account; the user's existing GitHub MCP server or `gh` CLI | User's own OAuth/token, never handled by codeneym | Token scope, injection via PR text | **Use the host `gh` CLI if installed, or the user's own GitHub MCP**; skills detect availability |
| Issue trackers (Linear, Jira) | Pull requirements into `define` | Helpful | Optional | the user's tracker connector | user's | Injection via ticket text | **User's own connectors**; untrusted-content rules |
| Documentation lookup | `research` accuracy | Helpful | Optional | user-configured docs server | user's | Injection via fetched docs | WebFetch/WebSearch, or the user's docs MCP if present |
| Browser automation (Chrome DevTools / Claude in Chrome) | UI verification | Helpful for UI work | Optional | the user's browser integration (host capability) | host | Page content injection | Referenced as a host capability in `verify` for UI changes |
| CI status (GitHub Actions etc.) | Evidence from CI | Future | Optional | CI provider | user's | low | Future enhancement via `gh run` |

**Rule:** codeneym never assumes access to an external service. Skills check availability (for
example `gh --version` or the presence of tools) and degrade with a clear message.

## 7. Hook interruption budget

| Situation | Max interruptions |
|---|---|
| Normal session, advise mode | 0 blocks; ≤ 1 user-visible note per Stop with unverified changes |
| Enforce mode | ≤ 2 blocks per change generation |
| Guard | 1 prompt per risky command (the host remembers "always allow" choices made by the user) |
| SessionStart | 1 digest per start/resume/clear/compact |

## 8. Security and performance summary

| Concern | Mitigation |
|---|---|
| Hooks run unsandboxed with user privileges (F-24) | Tiny audited code; no network; no `eval`; no shell; writes only to the data dir |
| Malicious repo config | Schema-validated; tighten-only; never executed; strings never interpolated into commands |
| Secrets in logs or ledger | Redaction of known secret patterns and `KEY=value` assignments before writing |
| Prompt injection via digest | Digest contains only codeneym-generated facts; repository strings are length-limited and quoted as data |
| Latency | Single-file bundles, lazy work, no I/O beyond small JSON files; benchmarked in CI |
| Hook failures | Fail-open + opt-in logging; `doctor` reports missing heartbeats |
