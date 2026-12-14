// S2 recipe: MCP SDK v2 stdio server with Zod 4 input + output schemas, annotations, _meta,
// structured output and a domain error returned as isError.
import { McpServer } from "@modelcontextprotocol/server";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { z } from "zod";

function createServer(): McpServer {
  const server = new McpServer({ name: "codeneym-s2", version: "0.0.0" });
  server.registerTool(
    "ping",
    {
      description: "Echo text back.",
      inputSchema: z.object({ text: z.string().max(200) }),
      outputSchema: z.object({ echo: z.string() }),
      annotations: { readOnlyHint: true, idempotentHint: true, destructiveHint: false },
      _meta: { "anthropic/maxResultSizeChars": 50_000 },
    },
    async ({ text }) => {
      if (text === "") {
        return {
          isError: true,
          content: [{ type: "text", text: "CN_INPUT_EMPTY: text must not be empty" }],
        };
      }
      const output = { echo: text };
      return {
        content: [{ type: "text", text: JSON.stringify(output) }],
        structuredContent: output,
      };
    },
  );
  return server;
}

serveStdio(createServer);
