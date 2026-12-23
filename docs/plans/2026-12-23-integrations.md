# Integrations: implementation plan

> **For agentic workers:** use superpowers:executing-plans (this plan is executed in one session, task by task).

**Goal:** codeneym uses Context7 and Playwright when they are there and useful, and records what the browser really did.

**Architecture:** a registry of Markdown files read by the CLI; one new agent; one hook in each plugin; fakes for tests.

**Tech stack:** TypeScript run by Node, `node:test`. No new dependencies, no network calls by codeneym.

**Spec:** [2026-12-23-integrations](../specs/2026-12-23-integrations.md)

## Global constraints

- Hooks never throw, print only documented JSON, and the guard never answers `allow`.
- Names from other plugins and settings are data: one line, no control characters, shortened. No addresses, arguments or values.
- Budgets: skill descriptions 2,400 characters, digest 2,400 characters, index 2,000 tokens, agent text 1,200 tokens.
- Git runs before the ledger's lock is taken.

## Review focus

- A settings file that is missing, broken or has another shape: the entry is "not found", nothing fails.
- The same server from a plugin and from `.mcp.json`: reported once as "twice", with both names.
- A page answer in another form (text, list of parts, object): the step is still recorded.
- Text typed into a password field, or a token in an address: never in the ledger.
- `localhost.evil.example`, `127.0.0.1.nip.io`, `http://localhost@evil.example`: the guard asks.

## Tasks

### Task 1: Registry and `cli integrations`

- Files: `plugins/codeneym/integrations/*.md`, `src/lib/integrations.ts`, `src/lib/capabilities.ts`, `src/cli/integrations.ts`,
  `scripts/check-capabilities.ts`
- Produces: `readRegistry(root): Integration[]`, `findServers(project, env): Server[]`,
  `status(entry, servers): { state: "configured" | "off" | "missing"; sources: Server[] }`, `otherPlugins(...)`
- [x] Tests: configured, off, twice, missing; settings of project over user; broken files; no values printed; similar skills.
- [x] Implement; the index lists integrations and stays within its budget.

### Task 2: Agents and instructions

- Files: `agents/browser-tester.md`, `agents/researcher.md`, `orchestration/integrations.md`, skills `research`, `verify`,
  `debug`, `build`, `plan`, `references/evidence.md`, `scripts/check-agents.ts`, `scripts/lib/catalog.ts`
- [x] Checks: both spellings of each server in the tool lists; the refused browser tools are in `disallowedTools`.
- [x] `task dispatch` refuses a second `browser-tester`.

### Task 3: Browser evidence

- Files: `src/lib/browser.ts`, `src/hooks/outside-recorder.ts`, `src/hooks/entry/outside-recorder.ts`, `hooks.json`, `src/lib/ledger.ts`,
  `src/cli/commands.ts`, `ledger.schema.json`
- Produces: `browserStep(tool, input, response, failed): BrowserStep | null`, `browserSummary(l: Ledger): string | null`
- [x] Tests with answers recorded from the real server: 404 isn't opened; a missing text is a failed check; typed text isn't
  stored; steps from before an edit are named as older; the evidence state stays the same.
- [x] `.playwright-mcp/` output isn't an edit, a scope violation or part of a review.

### Task 4: Guard

- Files: `src/guard/browser-rules.ts`, `src/guard/entry/browser-guard.ts`, guard `hooks.json` and `plugin.json`, `src/lib/config.ts`
- Produces: `evaluateBrowser(tool, input, hosts): Verdict | null`; option `browserHosts`
- [x] Tests: loopback in every spelling passes; look-alikes, files, data addresses and private networks ask; named hosts pass.

### Task 5: Fakes and evals

- Files: `evals/fakes/context7.mjs`, `evals/fakes/playwright.mjs`, `scripts/eval/scenario.ts`, `scripts/eval/runner.ts`,
  `evals/dataset/integrations.ts`
- [x] Tests: each mode answers as described; the runner passes the servers only to scenarios that ask for them.
- [x] Scenarios pass `pnpm eval selftest`; a new dataset version is recorded.

### Task 6: Documents

- Files: `docs/USER_GUIDE.md`, `docs/ARCHITECTURE.md`, `docs/SECURITY.md`, `docs/TROUBLESHOOTING_AND_RELEASE.md`,
  `docs/GETTING_STARTED.md`, `docs/DEVELOPMENT_AND_TESTING.md`, both changelogs, both plugin READMEs, `helpText()`
- [x] `pnpm build`, then `pnpm check` passes.
