# codeneym: Stage 3 Documentation Deltas

> **Archived record, kept as written.** Claude Code 2.1.346 is still the only version tested. Current: [Compatibility](../../TROUBLESHOOTING_AND_RELEASE.md#compatibility).

> Stage 3 entry checklist item 2 (DEVELOPMENT_ROADMAP §2). Date: 2026-12-15.
> Method: re-downloaded the official pages listed below from `https://code.claude.com/docs/en/<page>.md`
> and diffed them line by line against the 2026-12-14 cache that Stage 2 was verified against.

## 1. Pages re-checked

| Page | Changed lines | Design impact |
|---|---|---|
| `hooks` | 0 | none |
| `skills` | 10 | Wording only: the "features that don't apply to MCP skills" list was rephrased. Same content (`${CLAUDE_SESSION_ID}` still not substituted for MCP skills; plugin skills unaffected). |
| `sub-agents` | 0 | none |
| `workflows` | 17 | Resume semantics reworded ("Resume a run"; failed runs, including usage-limit failures, rerun later agents). No API change. `review-lenses.js` fallback design unchanged. |
| `plugin-evals` | 0 | none |
| `headless` | 0 | none |
| `plugins/manifest-reference` | 0 | none. Re-read for implementation: `userConfig` option fields are strict, and `title` **and `description` are required** for every option. |
| `plugins/marketplace-reference` | 0 | none |
| `plugins/components` | 0 | none |
| `plugins/loading` | 0 | none |
| `plugins/dependencies` | 0 | none |

## 2. Release check (entry checklist item 3)

- Latest release in the changelog: **2.1.347**. Installed locally: **2.1.346**.
- Relevant 2.1.347 notes:
  - `$N` argument placeholders: `$N` is now one digit, and `$N` right after capitals stays literal.
    **Implementation rule:** codeneym skills use `$ARGUMENTS` only, never `$1`-style placeholders,
    and never write prices or literal `$<digit>` text in skill bodies. Enforced by `check-skills`.
  - Fixed: subagents couldn't write `.md` files whose names start with `report`, `summary`,
    `findings` or `analysis`. On 2.1.346 this bug is present. **Implementation rule:** run-workspace
    files written by agents use names that don't start with those words (`task-<n>-report.md`,
    `review-<n>.md`, `research-<slug>.md`). Enforced by naming in the CLI and skills.
- **`engines` floor stays `>=2.1.346`**: it's the version installed here and the version every
  live test in Stage 3 runs against. Raising it to 2.1.347 would make the plugin refuse to load on
  the only version we can test.

## 3. Entry spikes (DEVELOPMENT_ROADMAP §2 item 4)

Run on 2026-12-15, Windows 11, Claude Code 2.1.346, Node 26.7.0, against throwaway spike plugins in
the session scratchpad (loaded with `--plugin-dir`, never installed into the user's config) and,
for (d), the real `plugins/codeneym` build. Linux and macOS were not available.

| Spike | Question | Result | Evidence |
|---|---|---|---|
| (a) | Exec-form `node` hook latency | **Verified on Windows only.** p95 54–103 ms per bundle over 25 runs (median 46–62 ms), under the 150 ms target. Decision (R-03): keep one small bundle per hook. | `tests/process/hooks-process.test.ts` latency test output |
| (b) | `${CLAUDE_PLUGIN_ROOT}`, `${CLAUDE_PLUGIN_DATA}`, `${CLAUDE_SESSION_ID}` substituted in a plugin skill | **Verified.** All three substituted; on Windows the paths use forward slashes. `CLAUDE_PLUGIN_DATA` for a `--plugin-dir` plugin is `~/.claude/plugins/data/<name>-inline`. | headless run of `/cnspike:echo-vars` |
| (c) | `disable-model-invocation: true` skills absent from the model's listing | **Verified (model-reported, with a positive control).** The model saw the normal skill's description and not the command-only one. Both still appear in the init event's `skills`/`slash_commands` (that's the command registry, not the listing). | headless run, answers `A: NO` / `B: YES` |
| (d) | Stop hook `decision: "block"` + `reason` round trip | **Verified with the real core plugin.** In enforce mode (project floor), the gate blocked the first stop; Claude read the reason, fixed a real defect it had introduced, ran `npm test` (PowerShell tool); the evidence recorder logged the pass at the current generation and the next stop was silent. The block appears in the UI as a "stop hook problem" notification, which is how Claude Code surfaces stop-hook feedback. | stream-json transcript + ledger file |
| (e) | `PostToolUseFailure` payload for failing commands on Windows | **Verified.** Bash tool: `error` = `"Exit code 3\n\n\n(Bash returned no output)"`; PowerShell tool: `"Exit code 4"`; `is_interrupt: false`. The `Exit code N` first-line parser works for both. | dump-hook capture |
| (f) | Workflow script loads from a plugin | **Verified (loading only).** `plugins/codeneym/workflows/review-lenses.js` registers as `codeneym:review-lenses` in the init event (`slash_commands`, `skills`) with no `plugin_errors`. Running it end to end (4 lens agents) was not done in Stage 3. Finding: the documented `agent()` options (`label`, `schema`, `stallMs`, model) don't select a named subagent type, so lens agents receive the reviewer contract by path and are not tool-restricted (deviation D-04 in the Stage 3 report). `claude plugin details` doesn't list workflows. | headless init event |
| (g) | Does `engines` block loading on older versions? | **Partly verified.** A plugin with `engines: ">=9.0.0"` installed from a *local-folder* marketplace on 2.1.346 printed `needs Claude Code >=9.0.0 ... but loads anyway because it's read from a local folder`; via `--plugin-dir` it loaded with no `plugin_errors`. Enforcement for remote (GitHub) marketplace installs couldn't be tested without publishing. Recorded as a known issue; the README states the minimum version explicitly. | install output in an isolated `CLAUDE_CONFIG_DIR` |

## 4. Result

No design change required. Two implementation rules added above. Stage 2 documents stay the source
of truth.
