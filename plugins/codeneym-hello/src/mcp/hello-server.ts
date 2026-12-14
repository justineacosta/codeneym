import { McpServer } from "@modelcontextprotocol/server";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { z } from "zod";

function createServer(): McpServer {
  const server = new McpServer({ name: "codeneym-hello", version: "0.0.1" });
  server.registerTool(
    "ping",
    {
      description: "Echo the given text (pipeline fixture).",
      inputSchema: z.object({ text: z.string().max(200) }),
      annotations: { readOnlyHint: true, idempotentHint: true },
    },
    async ({ text }) => ({ content: [{ type: "text", text: `pong: ${text}` }] }),
  );
  return server;
}

serveStdio(createServer);
