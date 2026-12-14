// S3 recipe: stateless Streamable HTTP MCP on Hono 5 with the SDK's web-standard transport.
import { serve } from "@hono/node-server";
import { localhostHostValidation } from "@modelcontextprotocol/hono";
import { McpServer, WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/server";
import { Hono } from "hono";
import { z } from "zod";

function createServer(): McpServer {
  const server = new McpServer({ name: "codeneym-s3", version: "0.0.0" });
  server.registerTool(
    "ping",
    {
      description: "Echo text back.",
      inputSchema: z.object({ text: z.string().max(200) }),
      outputSchema: z.object({ echo: z.string() }),
      annotations: { readOnlyHint: true, idempotentHint: true },
    },
    async ({ text }) => ({ content: [{ type: "text", text }], structuredContent: { echo: text } }),
  );
  return server;
}

export function createApp(): Hono {
  const app = new Hono();
  app.use("*", localhostHostValidation());
  app.all("/mcp", async (c) => {
    const server = createServer();
    const transport = new WebStandardStreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
    });
    await server.connect(transport);
    return transport.handleRequest(c.req.raw);
  });
  return app;
}

export function startServer(port: number): Promise<{ port: number; close: () => Promise<void> }> {
  return new Promise((resolve) => {
    const s = serve({ fetch: createApp().fetch, port, hostname: "127.0.0.1" }, (info) =>
      resolve({ port: info.port, close: () => new Promise((r) => s.close(() => r())) }),
    );
  });
}

if (import.meta.main) {
  const { port } = await startServer(Number(process.argv[2] ?? 8765));
  console.log(`listening http://127.0.0.1:${port}/mcp`);
}
