# Spike S2: MCP TypeScript SDK v2 (stdio)

Date: 2026-12-15. `@modelcontextprotocol/server` and `@modelcontextprotocol/client` 2.5.0,
`zod` 4.6.7, Claude Code 2.1.346, Node 26.7.0.

## Confirmed recipe (used by `@codeneym/mcp-kit` in Plan 3)

```ts
import { McpServer } from "@modelcontextprotocol/server";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { z } from "zod";

function createServer(): McpServer {
  const server = new McpServer({ name: "<server>", version: "<semver>" });
  server.registerTool(
    "<tool>",
    {
      description: "…",
      inputSchema: z.object({ … }),             // Zod 4 object (raw-shape form is deprecated)
      outputSchema: z.object({ … }),            // enables structuredContent
      annotations: { readOnlyHint, idempotentHint, destructiveHint },
      _meta: { "anthropic/maxResultSizeChars": 50_000 },
    },
    async (args) => ({ content: [{ type: "text", text: JSON.stringify(out) }], structuredContent: out }),
  );
  return server;
}
serveStdio(createServer);                        // factory, not an instance
```

The client is `new Client(info)` + `StdioClientTransport({ command, args })` from
`@modelcontextprotocol/client` and `/stdio`; then `connect`, `listTools`, `callTool`.

## Acceptance (`spikes/s2-mcp-v2/client-test.ts`): PASS
- `tools/list` exposes `annotations` (`readOnlyHint`, `idempotentHint`, `destructiveHint`) and
  `_meta["anthropic/maxResultSizeChars"]`.
- The input schema compiles with Ajv 2020 (draft 2020-12), and `outputSchema` is advertised.
- `callTool` returns `structuredContent` that matches the output schema.
- A domain error returns as `isError: true`, with text prefixed by a `CN_` code (not a protocol
  error).

## Inside Claude Code 2.1.346: PASS
- The hello server (same recipe) connected as `plugin:codeneym-hello:hello`. Tool name
  `mcp__plugin_codeneym-hello_hello__ping`, matching the documented scheme.
- `claude -p` called it, after discovering it through **ToolSearch**: our tools are deferred by
  default, as TD-014 assumed. Cost $0.18.

## Observations and open detail
- The SDK exports `LATEST_PROTOCOL_VERSION = "2025-11-25"`, while the package README says v2
  implements the **2026-07-28** spec. `serveStdio` defaults to *serving* 2025-era openings (an
  `initialize` request) through the same factory. **Plan 3 confirms** which revision Claude Code
  negotiates, by logging the opening request in a debug build of the server. No design decision
  depends on it today.
- The v2 typings reference `Buffer`, so `"types": ["node"]` is required (already set).
- The SDK depends on `@opentelemetry/api ~1.9.0`. Our stack pins `@opentelemetry/api` 1.10.0 for
  the runner and server, so watch for duplicate copies in bundles (Plan 3 checks bundle size;
  MCP servers aren't on the hook hot path).

## Decision
**TD-010 stands**: build on MCP SDK v2 through `@codeneym/mcp-kit`, using the recipe above.
