# P0 plugin platform checks (Task 8)

Date: 2026-12-15. Claude Code **2.1.346**, Windows 11, Node v26.7.0. The isolated config was
`CLAUDE_CONFIG_DIR=.superpowers/tmp/cc-config`; the plugin was the built `codeneym-hello`.

| # | Question | Result | Evidence |
|---|---|---|---|
| a | Does `engines: {"claude-code": ">=2.1.346"}` load? | **Yes** | `claude plugin validate` passed. Install succeeded and `claude plugin list --json` shows the plugin, `version 0.0.1` |
| b | Is `optionalDependencies` accepted (documented only in the changelog)? | **Yes**: validate passes; install succeeds with an absent optional plugin (`codeneym-absent`) | Changelog: "plugins that install with the plugin listing them and can be disabled or uninstalled on their own". TD-036 / ARCHITECTURE §1 note can be relaxed |
| c | Does uninstall delete `${CLAUDE_PLUGIN_DATA}`? | **Yes** without `--keep-data`; **kept** with `--keep-data` | Marker dir `plugins/data/codeneym-hello-codeneym-dev-local/` deleted, then kept. Confirms TD-022 |
| d | Does SessionStart context reach the model, and do the MCP server and tool load? | **Yes** | One headless session (`--plugin-dir`, signed-in user): init shows `plugin_errors: []`, `mcp_server_errors: []`, server `plugin:codeneym-hello:hello` **connected**, tool `mcp__plugin_codeneym-hello_hello__ping`; hook events `hook_started` / `hook_response` for SessionStart; the model quoted "codeneym-hello loaded". Cost $0.10 |

## Additional findings
1. **`defaultEnabled: false` also applies to `--plugin-dir` sideloads.** The first sideload run
   did not load the plugin at all (cost $0.36 of context for nothing). Smoke tests must enable
   the plugin (`claude plugin enable`) or use a copy with `defaultEnabled: true`.
2. **`claude plugin validate` checks more than our contract:**
   - warns about a missing `author` and an undeclared `network.hosts`;
   - its directory profile (`--profile directory`) **refuses submissions without a README.md**
     (≥ 40 words) and warns about a missing icon (512–2048 px PNG).
   These go into the P4 directory checklist. Our build now copies `README.md`. Every plugin sets
   `author` and `network.hosts` (empty when it reaches no host).
3. **`claude plugin` management commands need no sign-in** with an isolated `CLAUDE_CONFIG_DIR`.
   Only `-p` sessions need credentials, so CI install checks are free and only the session step
   uses the eval key.
4. The headless `system/init` message carries `plugins[].source` (`codeneym-hello@inline` for
   `--plugin-dir`), `mcp_servers[].status` and `tools[]`. These are useful assertions for P1 e2e
   tests.
5. The MCP SDK v2 server (`McpServer` + `registerTool(z.object)` + `serveStdio`) works in Claude
   Code 2.1.346 unchanged. That settles part of S2 early.
