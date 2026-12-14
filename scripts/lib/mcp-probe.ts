import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import type { McpToolInfo } from "./contract-rules.ts";

type ServerConfig = {
  type?: string;
  command?: string;
  args?: string[];
  env?: Record<string, string>;
};

// Starts each stdio MCP server of a built plugin (as Claude Code would) and lists its tools.
export async function listPluginMcpTools(pluginDir: string): Promise<McpToolInfo[]> {
  const file = join(pluginDir, ".mcp.json");
  if (!existsSync(file)) return [];
  const { mcpServers = {} } = JSON.parse(readFileSync(file, "utf8")) as {
    mcpServers?: Record<string, ServerConfig>;
  };
  const dataDir = mkdtempSync(join(tmpdir(), "cn-probe-data-"));
  const sub = (x: string) =>
    x.replaceAll("${CLAUDE_PLUGIN_ROOT}", pluginDir).replaceAll("${CLAUDE_PLUGIN_DATA}", dataDir);
  const tools: McpToolInfo[] = [];
  for (const [server, cfg] of Object.entries(mcpServers)) {
    if (!cfg.command || (cfg.type && cfg.type !== "stdio")) continue; // remote servers are probed elsewhere
    const transport = new StdioClientTransport({
      command: cfg.command === "node" ? process.execPath : sub(cfg.command),
      args: (cfg.args ?? []).map(sub),
      env: {
        ...process.env,
        ...cfg.env,
        CLAUDE_PLUGIN_ROOT: pluginDir,
        CLAUDE_PLUGIN_DATA: dataDir,
      } as Record<string, string>,
    });
    const client = new Client({ name: "codeneym-contract-probe", version: "0.0.0" });
    await client.connect(transport);
    try {
      for (const t of (await client.listTools()).tools)
        tools.push({ server, name: t.name, inputSchema: t.inputSchema });
    } finally {
      await client.close();
    }
  }
  return tools;
}
