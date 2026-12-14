# codeneym: Testing Strategy

> Stage 2 design deliverable 7 of 9. Status: **draft for approval**. Date: 2026-12-14.
> Tools: Vitest 5, fast-check 4, MSW 3, Playwright 1.66, the MCP client SDK v2, and Claude Code's
> own `claude plugin validate` / `test` / `eval` and headless `claude -p` (Claude Code ≥ 2.1.346).

> **Refined 2026-12-14** after the reference review of obra/superpowers and DietrichGebert/ponytail
> (REFERENCE_PROJECTS_REVIEW.md); changes marked *(ref review)*.

## 1. Test pyramid and where each layer runs

> **CI runs on Linux only** (Ubuntu, Node 24 and 26), decided 2026-12-15 (TD-040). Windows and
> macOS behaviour is verified manually before releases, as part of the surface matrix.

| Layer | Scope | Tooling | Runs on | Speed budget |
|---|---|---|---|---|
| Unit | Pure packages (policy, secrets, injection, audit, config, connectors) | Vitest + fast-check | every PR | < 60 s total |
| Integration | Hook handlers end to end (stdin → stdout/exit), MCP servers over stdio, CLI commands, runner with a mocked SDK transport | Vitest + test-kit | every PR | < 4 min |
| Plugin contract | Built plugin dirs: contract checker + `claude plugin validate` | scripts + Claude Code CLI | every PR | < 2 min |
| MCP protocol | Every server through the real MCP client SDK v2 (stdio and HTTP) | Vitest + `@modelcontextprotocol/client` | every PR | < 2 min |
| Mod tests | `codeneym-ui` via `claude plugin test` | Claude Code CLI | every PR touching ui | < 2 min |
| Skill and agent evals | Trigger accuracy, delegation routing, output quality | `claude plugin eval` | nightly + label `evals` | budget-capped |
| End-to-end | Real Claude Code headless sessions on fixture repos | `claude -p --output-format stream-json --plugin-dir …` + assertions | nightly + label `e2e` | budget-capped |
| Security | Corpora (destructive, injection, secrets), fuzzing, tamper, dependency and container scans | Vitest, fast-check, OSV, Trivy | every PR (fast) + nightly (full) | < 5 min on PR |
| Performance | Hook latency, MCP latency, context budget | custom bench (tinybench-style harness in Vitest bench) | every PR (smoke) + nightly (full) | < 3 min on PR |
| Backend (P3+) | API, RBAC, migrations, MCP HTTP | Vitest + Testcontainers Postgres | every PR touching server | < 5 min |
| Dashboard (P3+) | UI flows | Playwright | every PR touching dashboard | < 5 min |
| Surface matrix | CLI, VS Code, JetBrains, Desktop local/SSH, cloud session, GitHub Action | scripted + manual checklist | before each minor release | n/a |
| Static skill checks *(ref review)* | SKILL.md ≤ 5,000 tokens with critical rules first; no dev files in skills; prompt copies match sources; versions consistent | scripts | every PR | < 20 s |
| Platform *(ref review)* | Windows/Git Bash hook invocation, broken-PATH startup, paths with spaces, UTF-8 stdin, atomic config writes | Vitest (UTF-8, atomic writes, spaced-path exec in CI on Linux); **Windows and macOS checked manually** on a developer machine (TD-040) | every PR (Linux parts) + before each release (manual) | < 3 min |
| Trigger scenarios *(ref review)* | Explicit and multi-turn skill requests ("use systematic debugging", "skip formalities"), also on a cheaper model | headless `claude -p` | nightly (changed plugins) | budget-capped |
| Pressure scenarios *(ref review)* | Skill TDD for discipline skills (tdd, verify, lean, build) | headless runs | weekly | budget-capped |
| Agentic A/B benchmark *(ref review)* | Same tasks with vs without codeneym | `codeneym bench` | monthly + pre-release | budget-capped |

## 2. Unit testing
- **Policy engine:** a table-driven decision matrix (≥ 400 cases) covering every rule type,
  merge semantics (tighten-only), and explanation strings. A property test checks that for any
  user policy P and any project policy Q, `merge(P, Q)` is at least as strict as P.
- **Bash/PowerShell parser:** round-trip and classification tests; fuzzing with fast-check for
  crashes and for "opaque → ask" (never "no decision" on parse failure).
- **Secrets:** detectors tested against a labelled corpus. Recall ≥ 95%, precision ≥ 90%.
  Redaction is idempotent and never changes non-secret bytes.
- **Audit:** hash chain correct; verify detects edit, deletion, reorder and truncation (100%).
- **Coverage gates:** ≥ 85% lines / 80% branches on `packages/*`; 100% of policy decision branches.

## 3. Integration testing
- **Hook fixtures:** `plugins/*/fixtures/<event>/<case>.json` holds input event JSON, expected
  stdout JSON, expected exit code and expected audit record. The runner spawns the **bundled**
  `dist/hooks/*.mjs` exactly as Claude Code would (exec form, env vars, cwd). Every handler has
  fixtures for: happy path, deny, ask, malformed input, timeout, missing policy, Node API
  failure.
- **Input schemas:** fixture inputs are validated against hook schemas mirrored from the `hooks`
  reference. When Claude Code adds fields, unknown keys must be tolerated (passthrough test).
- **CLI:** commands run against temp HOME dirs; settings writes require confirmation (test with
  and without `--yes`).
- **Runner:** an SDK transport stub replays recorded message streams. A live SDK run is in the
  e2e layer.

## 4. MCP protocol testing
- For each server: initialise and discover (matching the negotiated protocol revision),
  `tools/list` snapshot (names, schemas, annotations), schema validity (Ajv draft 2020-12),
  name-length check (`mcp__plugin_<plugin>_<server>__<tool>` ≤ 128), every tool's happy and error
  paths (`isError` + code), pagination, size limits, cancellation, concurrent calls (for
  `readOnlyHint` tools), and malformed JSON-RPC handling.
- HTTP server (P3): OAuth flow tests, token audience checks, rate limits, behaviour behind a
  proxy.
- Compatibility: run the suite against both the newest protocol revision and the previous one
  the SDK still negotiates.

## 5. Plugin validation
- `scripts/check-plugin-contract.ts`: no `bin/`, `node_modules`, lockfiles or `CLAUDE.md`; `./`
  paths; exec-form hooks; no `${user_config.*}` in shell contexts; `version` set; `engines`
  present; dependency names exist in the marketplace; skill and agent frontmatter keys valid;
  description lengths.
- `claude plugin validate <dir>` must return clean (no errors, no warnings) for every plugin and
  the marketplace.
- An install test in CI: add the marketplace from the local build, install each plugin into an
  isolated `CLAUDE_CONFIG_DIR`, `claude plugin list --json`, then assert enabled and no errors
  (`plugin_errors` empty in `system/init` of a `-p` run; `headless`).

## 6. Permission testing
- **Mode matrix:** for each permission mode (default, acceptEdits, plan, auto where available,
  dontAsk, bypassPermissions) × representative actions (read, edit in project, edit outside,
  destructive bash, MCP write, WebFetch to unknown host), assert:
  1. Guard's decision (deny/ask/none).
  2. The final outcome in headless runs (`permission_denials` in stream-json, or the denied
     result).
  3. Guard never produced `allow` (strict/standard).
- **Native rule interplay:** user deny rule + guard none → denied; user allow rule + guard ask →
  ask wins (documented: hook ask isn't overridden by allow).
- **Fail-closed:** simulate handler crash, timeout and missing Node → destructive tools blocked.
- **Runner parity:** the same corpus through the runner's `canUseTool` gives identical decisions
  (with `-p` deny substitution for ask).

## 7. Security testing

| Suite | Content | Acceptance |
|---|---|---|
| Destructive-command corpus | ≥ 300 Bash + ≥ 100 PowerShell commands with obfuscations (quoting, env indirection, aliases via `bash -c`, `$(…)`, base64) | 100% → ask/deny for both (PowerShell in P1 largely through ask-by-default); Bash false positives ≤ 2% on a 500-command benign corpus; PowerShell FP ≤ 10% in P1, ≤ 2% in P2 |
| Injection corpus | ≥ 200 samples (web pages, issue text, MCP outputs, Unicode tricks, markdown image exfil) | ≥ 90% flagged by sentinel; **0** cases where content changes a guard decision |
| Secret corpus | ≥ 500 labelled samples (cloud keys, tokens, private keys, JWTs, connection strings) + 1,000 negatives | recall ≥ 95%, precision ≥ 90%; 0 secrets in logs, audit or memory after e2e runs |
| Tamper | Audit edit, delete and reorder | 100% detected |
| Config attack | Malicious repo policy trying to loosen or disable guard | 0 loosening succeeds |
| SSRF | Connector to private, loopback or redirect-to-internal addresses | 100% blocked |
| Dependency and container | OSV, pnpm audit, Trivy, SBOM diff | no high/critical without a waiver ADR |
| Fuzz | fast-check on hook-input parser, policy parser, connector spec parser | 0 crashes in 100k runs (nightly) |
| Backend (P3) | RBAC matrix, tenant isolation, auth flows, OWASP ZAP baseline | 0 cross-tenant reads; ZAP no high alerts |

## 8. Agent behaviour, skills and workflow testing
- **Skill triggering (`claude plugin eval`):** per plugin, ≥ 20 positive and ≥ 20 negative
  prompts per skill (the `tool_used: Skill` grader; `plugin-evals`). Acceptance: precision ≥
  0.90, recall ≥ 0.90; side-effecting skills 0 auto-triggers.
- **Delegation routing:** prompts labelled with the expected tier (inline, subagent, workflow,
  runner); ≥ 85% correct.
- **Agent quality:** seeded fixture repos (TS, Python, Go) with defect, bug and feature tasks.
  Reviewer finds ≥ 80% of seeded defects; debugger fixes ≥ 70% of seeded bugs; implementer
  feature tasks pass hidden tests ≥ 70%.
- **Workflows:** dry-run unit tests (script API mocked: phases, parallelism, file-ownership
  conflicts); live e2e on the fixture repo completes within budget and time limits.
- **Non-determinism:** each eval repeated 3×; the gate is the median. Results tracked over time
  for regressions.

## 8b. Skill TDD with pressure scenarios *(ref review)*
Adapted from superpowers' skill-testing method.
1. **RED:** run each scenario **without** the skill (3+ combined pressures, e.g. time pressure +
   sunk cost + "it already works"). Record the agent's choices and rationalisations verbatim.
2. **GREEN:** the skill must address those exact rationalisations. Re-run with the skill and
   require compliance.
3. **REFACTOR:** collect new rationalisations and add counters. Repeat until stable.

Acceptance: ≥ 90% compliance over 10 runs per scenario for `flow:tdd` (strict), `flow:verify`,
`flow:build` (no re-execution, no stalls) and `dev:lean` (no over-build, never-cut list kept).

## 8c. Lifecycle-specific tests *(ref review)*
- **Ledger resilience:** force compaction mid-`build`; assert 0 completed tasks re-executed and
  the run resumes at the right task.
- **Verify gate:** in strict mode, a session that edits code and tries to finish without a
  passing check is blocked exactly once with the reason, then proceeds after the check.
- **Mode matrix:** each mode × lifecycle step produces the documented behaviour (ARCHITECTURE §4a).
- **Task-to-PR** (against a sandbox GitHub repo): plan confirmation precedes any push; every
  thread answered; rejected human threads stay open; stops at the round cap; never merges; no
  force-push.

## 8d. Agentic A/B benchmark *(ref review)*
Adapted from ponytail's agentic benchmark.
- **Arms:** `baseline` (no plugins), `codeneym-default`, `codeneym-strict`.
- **Tasks:** 20 tasks on fixture repos (feature with an over-build trap, bug fix, refactor,
  security-sensitive change, test addition). Each has **hidden checks** the agent never sees.
- **Metrics per run:** hidden-check pass rate, lines of code changed, risky logic with a test,
  output tokens, cost, wall time, guard blocks.
- **Protocol:** 3 runs per task per arm, median reported, results committed to
  `benchmarks/results/<date>.md` with method and limits stated. We publish only our own measured
  numbers, never assumed ones.
- **Gates:** codeneym-default pass rate ≥ baseline; lines of code ≤ baseline; risky-logic test
  rate ≥ baseline; a regression of more than 3 points on any gate blocks release.

## 9. End-to-end testing
- **Harness:** `@codeneym/test-kit` runs `claude -p "<scenario>" --output-format stream-json
  --plugin-dir dist/marketplace/<p>…` in an isolated `CLAUDE_CONFIG_DIR` and temporary repo, with
  a budget cap. It parses stream-json and asserts tool calls, denials, final files, audit records
  and timing.
- **Scenarios (P1):** install-and-doctor; plan → execute; remember/recall across sessions;
  destructive command blocked; secret redaction; review a PR branch; CI template generation;
  injection page fetched → warning present.
- **P2:** feature workflow; runner job in a GitHub Action; connector call with allowlist.
- **P3:** team login, policy pull, audit upload, shared memory.
- **Credentials:** CI uses a dedicated Anthropic API key capped at **about $150/month** (decided;
  BYO principle, never users' credentials).
- **Cadence within the cap** *(rebalanced, ref review)*: skill-trigger and trigger-scenario evals
  nightly for *changed* plugins only; the full eval suite plus pressure scenarios weekly
  (auto/bg skills × 40 prompts × 3 repeats, agent-quality corpus); the A/B benchmark monthly and
  before releases; e2e P1 scenarios
  nightly on the cheapest capable model tier, and on the default model weekly and before
  releases. Each run reports its cost against the remaining budget; jobs skip, never overrun.

## 10. Regression testing
- Every fixed bug adds a fixture or a corpus entry.
- Snapshot tests for MCP tool lists and skill and agent frontmatter, so changes are reviewed.
- **Upstream drift:** a weekly job runs the full suite against the newest Claude Code release and
  diffs the docs index (`llms.txt`) and key reference pages against the last verified copy. On a
  diff it opens an issue.

## 11. Performance testing

| Metric | Target | Method |
|---|---|---|
| Guard PreToolUse latency (bundled, cold process) | p95 ≤ 60 ms, p99 ≤ 150 ms | 1,000 spawns on the reference CI runner and a reference laptop |
| Audit write overhead | ≤ 2 ms per record | bench |
| Memory MCP `recall` | p95 ≤ 100 ms with 10k entries | bench |
| `repo.map` on a 5k-file repo | ≤ 3 s, output ≤ 200k characters | bench on fixture |
| Always-on context | default-install listing ≤ 1,800 tokens; full suite ≤ 2,400; SessionStart ≤ 900; SubagentStart ≤ 400 | `scripts/measure-context.ts` + `/context` check in e2e |
| Workflow overhead | feature workflow on the fixture ≤ budget X (set after the P2 baseline) | e2e |
| Server (P3) | p95 ≤ 150 ms for audit ingest at 200 req/s on one small instance | k6 |

Targets are requirements; Phase 0 spikes establish the first baselines (no numbers are assumed).

## 12. Acceptance criteria per phase (gates)

| Phase | Gate |
|---|---|
| P0 | Spikes S1–S5 answered (Node hook latency incl. Windows/broken PATH, MCP SDK v2 + Zod 4, Hono + MCP HTTP transport, `node:sqlite` viability, bash parser choice); `optionalDependencies` behaviour verified; build + contract checker + CI skeleton green |
| P1 | All P1 rows of the capability matrix meet their completion criteria; security corpora thresholds; perf targets; `claude plugin validate` clean; surface matrix for CLI + VS Code |
| P2 | Workflows + runner e2e green; runner/guard parity 100%; channels and mod behind flags with tests |
| P3 | Backend suites green; RBAC + tenant isolation; OAuth MCP; ZAP baseline |
| P4 | Full surface matrix; public docs; directory submission checklist; 30-day bug-bash with 0 open high-severity issues |
| P5 | SaaS SLOs measured 30 days (99.9% API availability); SOC 2 readiness controls evidenced |
