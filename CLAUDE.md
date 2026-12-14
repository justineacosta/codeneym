# codeneym: contributor instructions

Read `design/` first (approved architecture). Plans live in `design/plans/`.

Global constraints (from the P0 plan):

- Shipped plugin code is single-file ESM bundles under `dist/`; no `bin/`, `node_modules/`, `package.json`, lockfiles or `CLAUDE.md` inside built plugins.
- Hooks use exec form: `"command": "node", "args": ["${CLAUDE_PLUGIN_ROOT}/dist/hooks/<name>.mjs"]`; never `${user_config.*}` in shell contexts.
- Manifest paths start with `./`; `plugin.json` sets `version` and `engines: { "claude-code": ">=2.1.346" }`.
- Bundles: `target node24`, ESM, not minified.
- MCP tool full names ≤ 128 chars; input schemas valid JSON Schema 2020-12.
- `SKILL.md` ≤ 5,000 tokens; listing budgets 1,800 (default) / 2,400 (full); SessionStart ≤ 900; SubagentStart ≤ 400.
- Durable data in `~/.config/codeneym` and `~/.local/share/codeneym`, not only `${CLAUDE_PLUGIN_DATA}`.
- Error codes `CN_<AREA>_<REASON>`. TypeScript runs with `node file.ts` (erasable syntax only).
- Commands: `pnpm check` (lint + typecheck + test).
