# Spike S3: Streamable HTTP MCP on Hono

Date: 2026-12-15. `hono` 5.0.3, `@hono/node-server` 2.1.11, `@modelcontextprotocol/server` and
`/client` 2.5.0, `@modelcontextprotocol/hono` 2.0.2, Claude Code 2.1.346. OAuth is out of scope:
it moves to the start of P3.

## Recipe (stateless; one server + transport per request)

```ts
import { serve } from "@hono/node-server";
import { localhostHostValidation } from "@modelcontextprotocol/hono";
import { McpServer, WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/server";
import { Hono } from "hono";

const app = new Hono();
app.use("*", localhostHostValidation());            // DNS-rebinding protection for local servers
app.all("/mcp", async (c) => {
  const server = createServer();                     // same registerTool recipe as S2
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined });
  await server.connect(transport);
  return transport.handleRequest(c.req.raw);         // Hono's raw Request is already web-standard
});
serve({ fetch: app.fetch, port, hostname: "127.0.0.1" });
```

No request or response bridging is needed: the SDK ships a **web-standard** transport, and Hono
hands over the standard `Request`.

## Results: PASS
- The v2 `StreamableHTTPClientTransport` lists tools, calls `ping`, and **20 concurrent calls**
  all return the right `structuredContent`.
- A request with `Host: evil.example` is **rejected with 403** by `localhostHostValidation()`.
  Testing note: `fetch()` silently drops custom `Host` headers, so the check uses `node:http`.
- **Claude Code:** `--mcp-config '{"mcpServers":{"s3":{"type":"http","url":"http://127.0.0.1:8765/mcp"}}}'`
  showed `s3` as **connected**, and `mcp__s3__ping` returned `{"echo":"http-ok"}`. Cost $0.18.

## Notes
- `@modelcontextprotocol/hono` 2.0.2 declares `peerDependencies.hono: ^4.11.4`. Its host
  validation middleware works at runtime with Hono 5.0.3, and the core recipe doesn't need the
  adapter at all. **Ruling:** use only `localhostHostValidation` (or copy its ~20 lines into
  `@codeneym/mcp-kit`) until the adapter declares Hono 5 support; track it with Renovate.
- Stateless per-request servers are right for our team endpoint (horizontal scaling, no sticky
  sessions). Revisit only if server-initiated streams (`subscriptions/listen`) become a P3 need.

## Decision
**TD-013's Hono choice stands** for the HTTP MCP endpoint and REST API. The OAuth 2.1
authorization-server spike (Better Auth) runs at the start of P3.
