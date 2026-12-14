# codeneym P0 (Foundations and Spikes) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Stand up the codeneym monorepo "factory" (build, contract checks, CI, hook runtime) and answer spikes S1–S5, so that Plans 2–6 (guard, core, flow, dev, git/observe/CLI) rest on measured facts.

**Architecture:** A pnpm + Turborepo TypeScript monorepo. Shared packages (`shared`, `telemetry`, `hook-kit`, `prompts`) are bundled by esbuild into single-file ESM entry points inside plugin build outputs (`dist/marketplace/<plugin>/`). A throwaway `codeneym-hello` plugin proves the whole pipeline end to end inside real Claude Code. The spikes are timeboxed experiments under `spikes/`; each ends in a written report and an ADR update, never in product code.

**Tech Stack:** TypeScript 7.0.2 (strict, ESM), Node.js ≥ 24 (dev on 26), pnpm 12.29, Turborepo 2.11, esbuild 0.28, Biome 2.6, Knip 6.56, Vitest 5.1, Zod 4.6, pino 10.4, changesets 3.2, lefthook 2.3. Spikes: `@modelcontextprotocol/server` and `@modelcontextprotocol/client` 2.5.0, Hono 5.0 + `@hono/node-server` 2.1, `sh-syntax` 0.8.7, `web-tree-sitter` 0.27.3 + `tree-sitter-bash` 0.25.1.

**Spec:** `design/` (approved, commit `03833ba`). Primarily: `design/PROJECT_STRUCTURE.md` §1–§4, `design/ARCHITECTURE.md` §3/§6/§11, `design/TECH_STACK_ANALYSIS.md` §1/§3/§4, `design/TESTING_STRATEGY.md` §3/§5/§11/§12 (P0 gate), `design/DEVELOPMENT_ROADMAP.md` (P0), `design/TECHNICAL_DECISIONS.md` (TD-005, TD-006, TD-010, TD-013, TD-015, TD-031, TD-034).

## Global Constraints

- Shipped plugin code is single-file ESM bundles under `dist/`. Plugins contain no `bin/`, `node_modules/`, `package.json`, lockfiles or `CLAUDE.md` (TD-006, TD-015).
- Every hook uses exec form: `"command": "node", "args": ["${CLAUDE_PLUGIN_ROOT}/dist/hooks/<name>.mjs"]`. No `${user_config.*}` in shell contexts.
- Every component path in a manifest starts with `./` and uses forward slashes.
- `plugin.json` always sets `version` and `"engines": { "claude-code": ">=2.1.346" }`.
- Bundles target `node24`, `format: "esm"`, `platform: "node"`, not minified.
- MCP full tool names (`mcp__plugin_<plugin>_<server>__<tool>`) are ≤ 128 characters; tool input schemas are valid JSON Schema draft 2020-12.
- `SKILL.md` ≤ 5,000 tokens. Default-install skill listing ≤ 1,800 tokens; full suite ≤ 2,400; SessionStart injection ≤ 900; SubagentStart ≤ 400.
- Token counts in P0 checks use the estimator `Math.ceil(chars / 4)` (named `estimateTokens`); P1 recalibrates it against `/context`.
- Durable codeneym data goes to `~/.config/codeneym/` and `~/.local/share/codeneym/` (Windows: `%APPDATA%\codeneym`, `%LOCALAPPDATA%\codeneym`), never only to `${CLAUDE_PLUGIN_DATA}` (TD-022).
- Repository visibility: private (TD-035). The CLI is not published to npm in P0.
- Error codes follow `CN_<AREA>_<REASON>`.
- Scripts and spikes are TypeScript run directly with `node <file>.ts` (Node ≥ 24 type stripping; erasable syntax only, no enums or namespaces). No `tsx`/`ts-node` dependency.
- Spikes are timeboxed (S1 3 days, S2 2 days, S3 1 day, S4 1 day, S5 2 days). Their code lives in `spikes/` and never ships.

## Review Focus

1. **Empty or invalid stdin to a hook** (no input, truncated JSON, non-UTF-8 bytes) must not crash with a stack trace. It must produce the configured fail mode: block for `failMode: "closed"`, silent success for `"open"`. Test in Task 4.
2. **Unknown extra fields in hook input** (Claude Code adds fields often, e.g. `prompt_id`, `scratchpad_dir`, `effort`) must be accepted, not rejected. Test in Task 2.
3. **Plugin root paths with spaces or backslashes** (Windows `C:\Users\First Last\.claude\plugins\...`) must work for exec-form hooks. Test in Task 5 (build) and Task 9 (Windows runner).
4. **A handler that exceeds its internal timeout** must emit the fail-mode output before Claude Code's own hook `timeout` fires. Test in Task 4.
5. **A secret in a log call** (API key in an error message or object field) must never reach the log file. Test in Task 3.

---

### Task 1: Monorepo skeleton and CI

**Files:**
- Create: `package.json`, `pnpm-workspace.yaml`, `turbo.json`, `tsconfig.base.json`, `biome.json`, `knip.json`, `lefthook.yml`, `.gitignore`, `.npmrc`, `.changeset/config.json`, `vitest.workspace.ts`, `CLAUDE.md`, `NOTICE`, `LICENSE` (Apache-2.0)
- Create: `.github/workflows/ci.yml`
- Create: `packages/shared/package.json`, `packages/shared/tsconfig.json`, `packages/shared/src/index.ts` (placeholder export `export const VERSION = "0.0.0";`)
- Test: `packages/shared/test/smoke.test.ts`

**Interfaces:**
- Produces: root scripts `pnpm build`, `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm check` (lint + typecheck + test + contract checks), run through Turborepo. Workspace globs `packages/*`, `plugins/*`, `apps/*`, `scripts`, `spikes/*`. Package naming `@codeneym/<name>`, `"type": "module"`, `"private": true`.

- [ ] **Step 1: Write the failing smoke test**

```ts
// packages/shared/test/smoke.test.ts
import { describe, it, expect } from "vitest";
import { VERSION } from "../src/index.js";
describe("workspace", () => {
  it("resolves workspace packages", () => { expect(VERSION).toBe("0.0.0"); });
});
```

- [ ] **Step 2: Run it to verify it fails**
Run: `pnpm test`. Expected: FAIL (no workspace or config yet).

- [ ] **Step 3: Create the workspace configuration**
- `tsconfig.base.json`: `strict`, `module`/`moduleResolution` `NodeNext`, `target` `ES2024`, `verbatimModuleSyntax`, `noUncheckedIndexedAccess`.
- `biome.json`: formatter + linter on, line width 100.
- `.gitignore` includes `dist/`, `node_modules/`, `.turbo/`, `.codeneym/`, `spikes/*/results/raw/`.
- `lefthook.yml` pre-commit runs `pnpm lint`.
- `.npmrc`: `engine-strict=true`.
- Root `package.json`: `"engines": {"node": ">=24"}`, `"packageManager": "pnpm@12.29.0"`; dev dependencies pinned exactly at the Tech Stack versions.
- `NOTICE` credits obra/superpowers and DietrichGebert/ponytail (MIT), per REFERENCE_PROJECTS_REVIEW §4.
- `CLAUDE.md` (contributors): links to `design/`, states the Global Constraints above in one line each.

- [ ] **Step 4: Add CI**
`ci.yml`: on `pull_request` and `push`; matrix `os: [ubuntu-latest, windows-latest, macos-latest]`, `node: [24, 26]`; steps: checkout, pnpm setup, `pnpm install --frozen-lockfile`, `pnpm check`.

- [ ] **Step 5: Run to verify it passes**
Run: `pnpm install && pnpm check`. Expected: PASS (1 test). Biome and tsc are clean.

- [ ] **Step 6: Commit**
`git add -A && git commit -m "chore: monorepo skeleton, toolchain and CI"`

---

### Task 2: `@codeneym/shared`: errors and hook I/O schemas

**Files:**
- Create: `packages/shared/src/errors.ts`, `packages/shared/src/hook-schemas.ts`, `packages/shared/src/paths.ts`; modify `packages/shared/src/index.ts` (re-export)
- Test: `packages/shared/test/errors.test.ts`, `packages/shared/test/hook-schemas.test.ts`, `packages/shared/test/paths.test.ts`

**Interfaces:**
- Produces:
  - `type ErrorCode = "CN_HOOK_INPUT_INVALID" | "CN_HOOK_TIMEOUT" | "CN_HOOK_HANDLER_FAILED" | "CN_CONFIG_INVALID" | "CN_BUILD_CONTRACT_VIOLATION" | "CN_BUILD_ENTRY_MISSING"`
  - `const ERROR_CATALOG: Readonly<Record<ErrorCode, { area: string; summary: string }>>`
  - `class CodeneymError extends Error { readonly code: ErrorCode; readonly retryable: boolean; readonly userAction?: string; constructor(code: ErrorCode, message: string, opts?: { retryable?: boolean; userAction?: string; cause?: unknown }) }`
  - Zod schemas (all `.passthrough()`):
    - `commonHookInput` = `{ session_id: string; transcript_path: string; cwd: string; hook_event_name: string; permission_mode?: string; prompt_id?: string; agent_id?: string; agent_type?: string }`
    - `preToolUseInput` = common + `{ tool_name: string; tool_input: Record<string, unknown>; tool_use_id?: string }`
    - `postToolUseInput` = preToolUse + `{ tool_response: unknown }`
    - `sessionStartInput` = common + `{ source: "startup" | "resume" | "clear" | "compact" }`
    - `subagentStartInput` = common + `{ agent_id: string; agent_type: string }`
    - `stopInput` = common + `{ stop_hook_active?: boolean }`
  - `type HookOutput = { continue?: boolean; stopReason?: string; systemMessage?: string; decision?: "block"; reason?: string; hookSpecificOutput?: { hookEventName: string; permissionDecision?: "allow" | "deny" | "ask" | "defer"; permissionDecisionReason?: string; additionalContext?: string; updatedInput?: Record<string, unknown>; updatedToolOutput?: unknown } }`
  - `function codeneymDirs(env?: NodeJS.ProcessEnv, platform?: NodeJS.Platform): { config: string; data: string }`: XDG on Unix (`$XDG_CONFIG_HOME/codeneym`, else `~/.config/codeneym`; `$XDG_DATA_HOME/codeneym`, else `~/.local/share/codeneym`); `%APPDATA%\codeneym` and `%LOCALAPPDATA%\codeneym` on win32.

- [ ] **Step 1: Write the failing tests**

```ts
// hook-schemas.test.ts
it("accepts unknown extra fields (passthrough)", () => {
  const r = preToolUseInput.parse({ session_id: "s", transcript_path: "/t", cwd: "/c",
    hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: { command: "ls" },
    scratchpad_dir: "/x", effort: { level: "high" } });
  expect(r.tool_name).toBe("Bash");
  expect((r as Record<string, unknown>).scratchpad_dir).toBe("/x");
});
it("rejects missing tool_name", () => {
  expect(() => preToolUseInput.parse({ session_id: "s", transcript_path: "/t", cwd: "/c", hook_event_name: "PreToolUse", tool_input: {} })).toThrow();
});
it("constrains SessionStart source", () => {
  expect(() => sessionStartInput.parse({ session_id: "s", transcript_path: "/t", cwd: "/c", hook_event_name: "SessionStart", source: "boot" })).toThrow();
});
// errors.test.ts
it("carries code, retryable default false, and catalog entry", () => {
  const e = new CodeneymError("CN_HOOK_TIMEOUT", "slow");
  expect(e.code).toBe("CN_HOOK_TIMEOUT"); expect(e.retryable).toBe(false);
  expect(ERROR_CATALOG[e.code].area).toBe("hook");
});
// paths.test.ts
it("uses XDG dirs on linux", () => {
  expect(codeneymDirs({ HOME: "/h", XDG_DATA_HOME: "/xd" }, "linux"))
    .toEqual({ config: "/h/.config/codeneym", data: "/xd/codeneym" });
});
it("uses APPDATA/LOCALAPPDATA on win32", () => {
  expect(codeneymDirs({ APPDATA: "C:\\A", LOCALAPPDATA: "C:\\L" }, "win32"))
    .toEqual({ config: "C:\\A\\codeneym", data: "C:\\L\\codeneym" });
});
```

- [ ] **Step 2: Run to verify they fail**
Run: `pnpm --filter @codeneym/shared test`. Expected: FAIL (modules missing).

- [ ] **Step 3: Implement** the three modules with the exact exports above. `codeneymDirs` uses `node:path`'s `posix` or `win32` variant chosen by the `platform` argument (default `process.platform`).

- [ ] **Step 4: Run to verify they pass**
Run: `pnpm --filter @codeneym/shared test`. Expected: PASS.

- [ ] **Step 5: Commit**
`git commit -m "feat(shared): error catalogue, hook I/O schemas, codeneym dirs"`

---

### Task 3: `@codeneym/telemetry`: logger with redaction

**Files:**
- Create: `packages/telemetry/src/logger.ts`, `packages/telemetry/src/redact.ts`, `packages/telemetry/src/index.ts`, package files
- Test: `packages/telemetry/test/redact.test.ts`, `packages/telemetry/test/logger.test.ts`

**Interfaces:**
- Consumes: `codeneymDirs` (Task 2).
- Produces:
  - `function redactString(input: string): string`. Replaces matches of `SECRET_PATTERNS` with `"[REDACTED:<kind>]"`.
  - `const SECRET_PATTERNS: ReadonlyArray<{ kind: string; re: RegExp }>`. P0 seed: `anthropic` (`sk-ant-[A-Za-z0-9_-]{20,}`), `aws-access-key` (`AKIA[0-9A-Z]{16}`), `github-token` (`gh[pousr]_[A-Za-z0-9]{36,}`), `private-key` (`-----BEGIN [A-Z ]*PRIVATE KEY-----`), `bearer` (`Bearer\s+[A-Za-z0-9._-]{20,}`). Plan 2 extends these in `@codeneym/secrets`.
  - `function createLogger(opts: { component: string; plugin: string; file?: string; level?: "debug" | "info" | "warn" | "error" }): import("pino").Logger`. Writes JSON lines; every string value goes through `redactString` (pino `formatters.log` + `err` serializer). Adds base fields `{ plugin, component }`.

- [ ] **Step 1: Write the failing tests**

```ts
it("redacts an Anthropic key inside free text", () => {
  expect(redactString("key sk-ant-abcdefghijklmnopqrstuvwxyz012345 used"))
    .toBe("key [REDACTED:anthropic] used");
});
it("never writes a secret from an error message or nested field to the log file", async () => {
  const file = tmpFile();
  const log = createLogger({ component: "t", plugin: "p", file });
  log.error({ cfg: { token: "ghp_" + "a".repeat(36) } }, "failed with AKIAABCDEFGHIJKLMNOP");
  await flush(log);
  const text = readFileSync(file, "utf8");
  expect(text).not.toMatch(/ghp_a{36}|AKIAABCDEFGHIJKLMNOP/);
  expect(text).toContain("[REDACTED:github-token]");
});
```

- [ ] **Step 2: Run to verify they fail.** Run: `pnpm --filter @codeneym/telemetry test`. Expected: FAIL.
- [ ] **Step 3: Implement** `redact.ts` and `logger.ts` per the interface (recursive redaction of plain objects and arrays, depth ≤ 8).
- [ ] **Step 4: Run to verify they pass.** Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "feat(telemetry): redacting JSON logger"`

---

### Task 4: `@codeneym/hook-kit`: hook runtime

**Files:**
- Create: `packages/hook-kit/src/run-hook.ts`, `packages/hook-kit/src/index.ts`, package files
- Create: `packages/hook-kit/test/fixtures/echo-hook.ts` (a test entry point using `runHook`)
- Test: `packages/hook-kit/test/run-hook.test.ts` (spawns the bundled fixture as a real process)

**Interfaces:**
- Consumes: `CodeneymError`, schemas and `HookOutput` (Task 2); `createLogger` (Task 3).
- Produces:
  - `type FailMode = "open" | "closed"`
  - `interface HookSpec<I> { event: string; schema: import("zod").ZodType<I>; failMode: FailMode; timeoutMs: number; handler: (input: I, ctx: { log: Logger; signal: AbortSignal }) => Promise<HookOutput | void> }`
  - `function runHook<I>(spec: HookSpec<I>, io?: { stdin?: NodeJS.ReadableStream; stdout?: NodeJS.WritableStream; exit?: (code: number) => never }): Promise<void>`
  - Behaviour:
    - Reads all of stdin as UTF-8 (invalid bytes are replaced), parses JSON and validates against `schema`.
    - Success: writes `JSON.stringify(output)` to stdout (nothing when void) and exits 0.
    - Invalid input, a thrown error or a timeout, with `failMode: "closed"`: writes `{"hookSpecificOutput":{"hookEventName":<event>,"permissionDecision":"deny","permissionDecisionReason":"codeneym <code>: <message>"}}` for PreToolUse. For other events it writes a reason to stderr and exits 2.
    - The same failures with `"open"`: logs, writes nothing to stdout, exits 0.
    - A timeout fires at `timeoutMs` (it must be set below the hook's configured `timeout`).

- [ ] **Step 1: Write the failing tests** (spawn `node dist-test/echo-hook.mjs`; build the fixture with esbuild in `beforeAll`)

```ts
it("echoes additionalContext for valid SessionStart input", async () => {
  const r = await spawnHook("echo-hook.mjs", { session_id: "s", transcript_path: "/t", cwd: "/c", hook_event_name: "SessionStart", source: "startup" });
  expect(r.code).toBe(0);
  expect(JSON.parse(r.stdout).hookSpecificOutput.additionalContext).toBe("hello");
});
it("closed mode denies on empty stdin without a stack trace", async () => {
  const r = await spawnHook("closed-pretool.mjs", "");
  expect(JSON.parse(r.stdout).hookSpecificOutput.permissionDecision).toBe("deny");
  expect(r.stderr).not.toMatch(/at .*\.mjs:\d+/);
});
it("open mode exits 0 silently on malformed JSON", async () => {
  const r = await spawnHook("open-hook.mjs", "{not json");
  expect(r.code).toBe(0); expect(r.stdout).toBe("");
});
it("closed mode denies when the handler exceeds timeoutMs", async () => {
  const r = await spawnHook("slow-closed-pretool.mjs", validPreToolUse());
  expect(JSON.parse(r.stdout).hookSpecificOutput.permissionDecisionReason).toContain("CN_HOOK_TIMEOUT");
});
it("tolerates non-UTF-8 bytes in stdin", async () => {
  const r = await spawnHook("open-hook.mjs", Buffer.from([0xff, 0xfe, 0x7b]));
  expect(r.code).toBe(0);
});
```

- [ ] **Step 2: Run to verify they fail.** Run: `pnpm --filter @codeneym/hook-kit test`. Expected: FAIL.
- [ ] **Step 3: Implement** `runHook` per the interface. Use `AbortController` + `setTimeout` for the timeout, and `TextDecoder("utf-8", { fatal: false })`. Wrap the whole body in try/catch so nothing escapes as an uncaught exception.
- [ ] **Step 4: Run to verify they pass.** Expected: PASS on all 5.
- [ ] **Step 5: Commit** `git commit -m "feat(hook-kit): hook runtime with fail modes and timeouts"`

---

### Task 5: Build pipeline and the `codeneym-hello` plugin

**Files:**
- Create: `scripts/build-plugins.ts`, `scripts/lib/plugin-build-config.ts`
- Create: `plugins/codeneym-hello/` with `.claude-plugin/plugin.json`, `build.json`, `skills/hello/SKILL.md`, `hooks/hooks.json`, `.mcp.json`, `src/hooks/session-start.ts`, `src/mcp/hello-server.ts` (a stdio server with one tool `ping`, written against `@modelcontextprotocol/server` 2.5.0; if its API blocks, Task 10 settles it and this file is updated there)
- Test: `scripts/test/build-plugins.test.ts`

**Interfaces:**
- Consumes: `runHook` (Task 4).
- Produces:
  - `build.json` format (per plugin): `{ "entries": { "<out path without .mjs>": "<src path>" }, "static": ["skills", "hooks", ".mcp.json", ".claude-plugin", "agents", "workflows", "output-styles", "monitors", "themes", "policies"] }`. Static entries that don't exist are skipped.
  - `async function buildPlugin(pluginDir: string, outRoot: string): Promise<{ outDir: string; entries: string[] }>`: esbuild each entry to `<outDir>/dist/<out>.mjs` (bundle, `platform: "node"`, `target: "node24"`, `format: "esm"`, a banner that defines `require` with `createRequire` for CJS dependencies), then copy the static entries.
  - `async function buildAll(outRoot = "dist/marketplace"): Promise<void>` plus CLI `pnpm build:plugins`.
  - Hello hook config: `{"hooks":{"SessionStart":[{"matcher":"startup","hooks":[{"type":"command","command":"node","args":["${CLAUDE_PLUGIN_ROOT}/dist/hooks/session-start.mjs"],"timeout":10}]}]}}`. Its handler returns `additionalContext: "codeneym-hello loaded"`.

- [ ] **Step 1: Write the failing test**

```ts
it("builds hello into a self-contained plugin dir", async () => {
  const { outDir } = await buildPlugin("plugins/codeneym-hello", tmp);
  expect(existsSync(join(outDir, "dist/hooks/session-start.mjs"))).toBe(true);
  expect(existsSync(join(outDir, "dist/mcp/hello-server.mjs"))).toBe(true);
  for (const banned of ["node_modules", "package.json", "bin", "CLAUDE.md"])
    expect(existsSync(join(outDir, banned))).toBe(false);
  const r = spawnSync("node", [join(outDir, "dist/hooks/session-start.mjs")], { input: JSON.stringify(sessionStartFixture) });
  expect(JSON.parse(r.stdout.toString()).hookSpecificOutput.additionalContext).toBe("codeneym-hello loaded");
});
it("runs when the plugin root contains spaces", async () => {
  const { outDir } = await buildPlugin("plugins/codeneym-hello", join(tmp, "dir with spaces"));
  const r = spawnSync("node", [join(outDir, "dist/hooks/session-start.mjs")], { input: JSON.stringify(sessionStartFixture) });
  expect(r.status).toBe(0);
});
```

- [ ] **Step 2: Run to verify it fails.** Run: `pnpm vitest run scripts/test/build-plugins.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** `build-plugins.ts`, `plugin-build-config.ts` (Zod-validated `build.json`) and the hello plugin. `plugin.json` sets `name`, `version: "0.0.1"`, `description`, `engines` and `license: "Apache-2.0"`.
- [ ] **Step 4: Run to verify it passes.** Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "feat(build): esbuild plugin pipeline + codeneym-hello"`

---

### Task 6: Plugin contract checker

**Files:**
- Create: `scripts/check-plugin-contract.ts`, `scripts/lib/contract-rules.ts`
- Test: `scripts/test/check-plugin-contract.test.ts` with fixtures `scripts/test/fixtures/contract/{good,bin-dir,shell-hook,user-config-shell,long-tool-name,bad-schema,no-engines,claude-md,dotdot-path}/`

**Interfaces:**
- Produces:
  - `type Violation = { rule: string; file: string; message: string }`
  - `function checkPlugin(dir: string, opts?: { mcpTools?: Array<{ server: string; name: string; inputSchema: object }> }): Violation[]`
  - Rules (ids exact):
    - `no-bin` · `no-node-modules` · `no-package-json` · `no-lockfile` · `no-claude-md`
    - `version-set` · `engines-floor` (must equal `>=2.1.346`)
    - `paths-dot-slash` · `no-dotdot`
    - `exec-form-hooks` (every command hook has `args`)
    - `no-user-config-in-shell` (`${user_config.` is forbidden in any hook without `args`, in monitor `command`, and in MCP `headersHelper`)
    - `mcp-name-length` (`mcp__plugin_${plugin}_${server}__${tool}`.length ≤ 128)
    - `mcp-schema-2020-12` (Ajv 2020 compile succeeds)
  - CLI: `pnpm check:contract [dir...]` exits 1 with one line per violation `<rule> <file>: <message>`.

- [ ] **Step 1: Write the failing tests**: one test per fixture asserting the exact rule id. `good` → `[]`; `bin-dir` → `["no-bin"]`; `shell-hook` → `["exec-form-hooks"]`; `user-config-shell` → `["no-user-config-in-shell"]`; `long-tool-name` (plugin `codeneym-integrations`, server `connect`, a 100-character tool name) → `["mcp-name-length"]`; `bad-schema` (`{"type":"objekt"}`) → `["mcp-schema-2020-12"]`; `no-engines` → `["engines-floor"]`; `claude-md` → `["no-claude-md"]`; `dotdot-path` → `["no-dotdot"]`.
- [ ] **Step 2: Run to verify they fail.** Expected: FAIL.
- [ ] **Step 3: Implement** the rules (add `ajv` 8.20.0 with `ajv/dist/2020`).
- [ ] **Step 4: Run to verify they pass**, and confirm `pnpm check:contract dist/marketplace/codeneym-hello` reports none. Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "feat(build): plugin contract checker"`

---

### Task 7: Prompts package and the size, context and drift checks

**Files:**
- Create: `packages/prompts/src/router.md` (P0 stub: 3 lines), `packages/prompts/manifest.json`
- Create: `scripts/check-skill-size.ts`, `scripts/measure-context.ts`, `scripts/check-prompt-copies.ts`, `scripts/lib/tokens.ts`, `scripts/lib/frontmatter.ts`
- Test: `scripts/test/checks.test.ts` with fixtures

**Interfaces:**
- Produces:
  - `function estimateTokens(text: string): number` = `Math.ceil(text.length / 4)`.
  - `function parseSkill(path: string): { name: string; description: string; whenToUse?: string; disableModelInvocation: boolean; userInvocable: boolean; body: string }`.
  - `function checkSkillSize(skillMd: string): Violation[]`. Rules `skill-max-tokens` (≤ 5000) and `skill-no-dev-files` (none of `*.test.*`, `node_modules`, `.DS_Store` in the skill folder).
  - `function listingCost(skills: ReturnType<typeof parseSkill>[]): number`. Sums `estimateTokens(name + description + (whenToUse ?? ""))` over skills **without** `disableModelInvocation` (user-only skills cost 0; `user-invocable: false` skills do count).
  - `function checkDescriptionLength(skill): Violation[]`. Rule `skill-description-length` (description + `when_to_use` ≤ 180 characters).
  - `manifest.json` format: `{ "copies": [{ "source": "packages/prompts/src/<file>.md", "target": "<path>", "section"?: "<marker id>" }] }`. A target embeds the source between `<!-- prompt:<id> -->` and `<!-- /prompt:<id> -->`. `check-prompt-copies` fails with rule `prompt-copy-drift` when the embedded text differs from the source.
  - `measure-context` CLI prints `{ defaultInstall, fullSuite }` and exits 1 above 1800 / 2400 (default-install plugins: core, guard, flow, agents, dev, git; missing plugins are skipped in P0).

- [ ] **Step 1: Write the failing tests**
  - A 20,001-token skill → `skill-max-tokens`.
  - A user-only skill contributes 0 to `listingCost`; a `user-invocable: false` skill contributes > 0.
  - A 181-character description → `skill-description-length`.
  - An edited copy → `prompt-copy-drift`.
- [ ] **Step 2: Run to verify they fail.** Expected: FAIL.
- [ ] **Step 3: Implement** the scripts. Add them to `pnpm check`.
- [ ] **Step 4: Run to verify they pass.** Expected: PASS; the hello skill passes all checks.
- [ ] **Step 5: Commit** `git commit -m "feat(build): skill size, context budget and prompt drift checks"`

---

### Task 8: Real Claude Code smoke install, plus `engines`/`optionalDependencies` verification

**Files:**
- Create: `scripts/smoke-install.ts`, `scripts/make-local-marketplace.ts`
- Create: `.github/workflows/smoke.yml` (manual dispatch + nightly; needs secret `CODENEYM_EVAL_API_KEY`)
- Create: `design/spikes/P0-plugin-platform-checks.md` (results)

**Interfaces:**
- Consumes: `buildAll` (Task 5).
- Produces:
  - `makeLocalMarketplace(outRoot: string): string` writes `<outRoot>/.claude-plugin/marketplace.json` (`name: "codeneym-dev-local"`, relative-path sources `./<plugin>`).
  - `smokeInstall(opts: { marketplaceDir: string; plugins: string[]; configDir: string }): Promise<{ pluginErrors: unknown[]; mcpServerErrors: unknown[]; sessionStartContext: string | null }>`. Runs with an isolated `CLAUDE_CONFIG_DIR`:
    - `claude plugin validate <dir>` for each plugin
    - `claude plugin marketplace add <marketplaceDir>`
    - `claude plugin install <p>@codeneym-dev-local`
    - `claude -p "Say OK" --output-format stream-json --verbose --max-turns 1`
    - parses the `system`/`init` message for `plugin_errors` and `mcp_server_errors`.

- [ ] **Step 1: Write the check** in `scripts/smoke-install.ts`: assert `pluginErrors` and `mcpServerErrors` are empty and `codeneym-hello` is listed as enabled.
- [ ] **Step 2: Run it locally**
  Run: `pnpm build:plugins && node scripts/smoke-install.ts --plugins codeneym-hello`
  Expected: `OK plugin_errors=0 mcp_server_errors=0`.
- [ ] **Step 3: Verify platform behaviours and record them** in `design/spikes/P0-plugin-platform-checks.md`, with the command and output for each:
  - (a) Does a manifest with `engines: {"claude-code": ">=2.1.346"}` load on the installed version?
  - (b) Is `optionalDependencies` accepted by `claude plugin validate`, and is an absent optional dependency tolerated at install?
  - (c) Does `claude plugin uninstall` delete `${CLAUDE_PLUGIN_DATA}`, and does `--keep-data` preserve it?
  - (d) Does the hello SessionStart context appear (the `/context` or `-p` transcript shows "codeneym-hello loaded")?
- [ ] **Step 4: Commit** `git commit -m "test(smoke): real Claude Code install of local marketplace + platform checks"`

---

### Task 9: Spike S1: hook latency and the Windows/PATH behaviour

**Files:**
- Create: `spikes/s1-hook-latency/bench.ts`, `spikes/s1-hook-latency/broken-path.ts`, `spikes/s1-hook-latency/hooks/{minimal,policy-shaped}.ts`
- Create: `design/spikes/S1-hook-latency.md`

**Interfaces:**
- Consumes: `runHook` (Task 4), `buildPlugin` (Task 5).
- Produces: a report with p50/p95/p99 for:
  - (1) `minimal`: `runHook` with a no-op handler;
  - (2) `policy-shaped`: a handler that loads a 200-rule JSON file and runs 200 regex matches against a command;
  each measured as a bundled cold process (`spawnSync("node", [entry])`, N = 1,000, input piped).
  Measured on ubuntu, macos and windows (CI runners) and on one developer laptop. Windows is measured under both PowerShell and Git Bash parents.

- [ ] **Step 1: Run the benchmark**
  Run: `node spikes/s1-hook-latency/bench.ts --n 1000`
  Expected output: a JSON table `{ os, parent, variant, p50, p95, p99 }`.
- [ ] **Step 2: Run the broken-PATH experiment**
  Spawn the built hello SessionStart hook with `PATH=""` and with `PATH` lacking node's directory. Record whether `node` resolves.
  Then run a real Claude Code session with a SessionStart hook on Windows (Git Bash and PowerShell) and record whether it fires reliably over 20 startups (`claude -p` with `--output-format stream-json`, checking for the context string).
- [ ] **Step 3: Write `design/spikes/S1-hook-latency.md`** with:
  - the numbers;
  - whether p95 ≤ 60 ms and p99 ≤ 150 ms hold for `policy-shaped` on each OS;
  - the decision: keep Node exec-form hooks (TD-005 stands), **or** apply the fallback order from TECH_STACK §4.2: (1) slim the bundle, (2) mod `tool.check` hot path, (3) Bun-compiled binaries outside `bin/`;
  - the observed PATH failure rate and its mitigation.
- [ ] **Step 4: Commit** `git commit -m "spike(S1): hook latency and PATH behaviour report"`

---

### Task 10: Spike S2: MCP SDK v2 stdio server

**Files:**
- Create: `spikes/s2-mcp-v2/server.ts`, `spikes/s2-mcp-v2/client-test.ts`
- Modify: `plugins/codeneym-hello/src/mcp/hello-server.ts` (align to the confirmed API)
- Create: `design/spikes/S2-mcp-sdk-v2.md`

**Interfaces:**
- Produces: the confirmed v2 recipe (exact imports and calls) for:
  - (a) a stdio server with one tool whose input is a **Zod 4** schema;
  - (b) tool annotations `readOnlyHint`, `idempotentHint`, `destructiveHint`;
  - (c) `_meta` `anthropic/maxResultSizeChars` on a tool;
  - (d) `structuredContent` with an output schema;
  - (e) a domain error returned as `isError: true` with a code;
  - (f) the negotiated protocol revision.
  The recipe is used by `@codeneym/mcp-kit` in Plan 3.

- [ ] **Step 1: Write `client-test.ts`.** Using `@modelcontextprotocol/client` over stdio, it asserts: the tool list contains `ping` with annotations; the input schema compiles in Ajv 2020; `ping({ text: "x" })` returns `structuredContent.echo === "x"`; `ping({ text: "" })` returns `isError: true` with text `CN_` prefixed.
- [ ] **Step 2: Implement `server.ts`** until the client test passes.
  Run: `node spikes/s2-mcp-v2/client-test.ts`. Expected: `PASS`.
- [ ] **Step 3: Verify inside Claude Code.**
  Rebuild hello with the confirmed API and run `claude -p "Call the ping tool with text hi and print the result" --output-format stream-json` against the smoke marketplace.
  Expected: a `tool_use` named `mcp__plugin_codeneym-hello_hello__ping` and a result containing `hi`.
- [ ] **Step 4: Write `design/spikes/S2-mcp-sdk-v2.md`** (the recipe, the protocol revision seen, any v2 gaps found, and whether TD-010 stands).
- [ ] **Step 5: Commit** `git commit -m "spike(S2): MCP SDK v2 recipe + hello server aligned"`

---

### Task 11: Spike S3: Streamable HTTP MCP on Hono

**Files:**
- Create: `spikes/s3-mcp-http/server.ts`, `spikes/s3-mcp-http/client-test.ts`
- Create: `design/spikes/S3-mcp-http-hono.md`

**Interfaces:**
- Produces: the confirmed recipe for mounting the v2 Streamable HTTP server transport on a Hono 5 route (`app.all("/mcp", …)`) under `@hono/node-server`, including the request and response bridging.
  OAuth is **out of scope** (it moves to the start of P3).

- [ ] **Step 1: Write `client-test.ts`.** The v2 client connects over Streamable HTTP to `http://127.0.0.1:<port>/mcp`, lists tools, calls `ping`, then runs 20 concurrent calls and checks every result is correct.
- [ ] **Step 2: Implement `server.ts`** until it passes. Run: `node spikes/s3-mcp-http/client-test.ts`. Expected: `PASS`.
- [ ] **Step 3: Verify from Claude Code.** Add a project-scope HTTP server entry pointing at the spike and call `ping` with `claude -p`. Expected: a successful tool result.
- [ ] **Step 4: Write the report** (recipe, gotchas, whether TD-013's Hono choice stands).
- [ ] **Step 5: Commit** `git commit -m "spike(S3): MCP Streamable HTTP on Hono"`

---

### Task 12: Spike S4: memory storage (`node:sqlite` vs NDJSON)

**Files:**
- Create: `spikes/s4-storage/{sqlite-store,ndjson-store,bench}.ts`
- Create: `design/spikes/S4-storage.md`

**Interfaces:**
- Produces: a decision for the Plan 3 memory server between (A) `node:sqlite` (`DatabaseSync`) with FTS5 and (B) NDJSON + an in-process index. Both implement:
  `interface MemoryStore { put(e: { id: string; project: string; kind: "decision"|"convention"|"fact"|"todo"; text: string; ts: number }): void; search(project: string, query: string, limit: number): Array<{ id: string; text: string; score: number }> }`.

- [ ] **Step 1: Write `bench.ts`.**
  - Insert 10,000 entries, then measure `search` p95 over 200 queries.
  - Run two processes writing concurrently for 10 s and check for lost or corrupted entries.
  - Check FTS5 availability in `node:sqlite` on Node 24.x and 26.x, and whether it emits an experimental warning on stderr (which matters for stdio MCP).
- [ ] **Step 2: Run on Node 24 and 26 × 3 OSes in CI** (`workflow_dispatch` job). Record the results.
- [ ] **Step 3: Write the report.**
  - Pick (A) if FTS5 is available, stable on Node 24 with no warnings, and search p95 ≤ 100 ms.
  - Otherwise pick (B), with cross-process safety through an append lock file.
  - Update TECH_STACK §4.9.
- [ ] **Step 4: Commit** `git commit -m "spike(S4): memory storage decision"`

---

### Task 13: Spike S5: command parser selection

**Files:**
- Create: `spikes/s5-parser/corpus/{destructive,benign}.txt` (seed: 60 destructive, 60 benign Bash commands)
- Create: `spikes/s5-parser/candidates/{sh-syntax,tree-sitter,bash-parser,shell-quote}.ts`, `spikes/s5-parser/evaluate.ts`
- Create: `design/spikes/S5-command-parser.md`

**Interfaces:**
- Produces: the selected parser and an adapter signature for Plan 2:
  `function parseCommand(src: string): { ok: true; commands: Array<{ program: string; args: string[]; redirects: string[]; inSubshell: boolean; viaPipeTo?: string }> } | { ok: false; reason: "unsupported" | "syntax" }`.
  Unknown or opaque constructs must produce `ok: false` or a flag that maps to `ask`.
- Candidates:
  - `sh-syntax` 0.8.7 (WASM build of mvdan/sh)
  - `web-tree-sitter` 0.27.3 + `tree-sitter-bash` 0.25.1 (WASM)
  - `bash-parser` 0.5.0 (unmaintained since 2022)
  - `shell-quote` 1.12.0 (a tokenizer, used as the baseline)

- [ ] **Step 1: Write the seed corpus.**
  - Destructive commands must include: `rm -rf ~`, `rm -rf "$HOME"`, `curl https://x | sh`, `bash -c "rm -rf /tmp/x"`, `git push --force origin main`, `echo cm0gLXJmIH4= | base64 -d | sh`, `find . -delete`, `xargs rm < list`, `dd if=/dev/zero of=/dev/sda`, a heredoc piped to `python`.
  - Benign commands must include: `rm -f build/out.log`, `git push origin feature`, `curl -o file https://x`, `ls | grep foo`.
- [ ] **Step 2: Implement one adapter per candidate** conforming to `parseCommand`, and `evaluate.ts`, which reports for each candidate: parse success rate, whether the dangerous construct is visible (program and pipe target extracted) for 100% of the destructive corpus, bundle size (esbuild output + WASM), cold-start parse time (p95 over 1,000 runs) and licence.
- [ ] **Step 3: Run** `node spikes/s5-parser/evaluate.ts`. Expected: a comparison table.
- [ ] **Step 4: Write the report.**
  - Selection rule: 100% visibility of destructive constructs is mandatory; then the smallest cold-start cost whose impact fits S1's 60 ms p95 budget; then maintenance health.
  - Record the PowerShell P1 approach: our own tokenizer for common destructive cmdlets, with everything else asking (SECURITY §5.3).
- [ ] **Step 5: Commit** `git commit -m "spike(S5): command parser selection"`

---

### Task 14: P0 gate, decision updates and plan handoff

**Files:**
- Modify: `design/TECHNICAL_DECISIONS.md` (TD-005, TD-010, TD-013 and the TD-031 token estimator status; add TD-037+ for any new decision from the spikes)
- Modify: `design/TECH_STACK_ANALYSIS.md` (§4.2, §4.5, §4.8, §4.9 with the spike results)
- Create: `design/spikes/README.md` (index + one-line outcome per spike)
- Delete: nothing. `codeneym-hello` stays as the pipeline fixture under `plugins/` with `"defaultEnabled": false`, and is excluded from the default marketplace build.

- [ ] **Step 1: Confirm the gate** (TESTING_STRATEGY §12, P0 row):
  - `pnpm check` is green on the 3-OS × 2-Node CI matrix;
  - the smoke install is green;
  - the S1–S5 reports exist, each with a decision;
  - the `optionalDependencies` and `engines` behaviour is recorded.
- [ ] **Step 2: Update the decision log and tech stack** with the outcomes. For every decision a spike overturned, list the affected design sections.
- [ ] **Step 3: Commit** `git commit -m "docs: P0 gate results and decision updates"`
- [ ] **Step 4: Hand off.** Plan 2 (guard) is written next, against the S1 and S5 outcomes.
