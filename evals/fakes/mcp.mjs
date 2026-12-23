// The part of an MCP server over stdio that the fakes need: initialize, tools/list, tools/call.
import { createInterface } from "node:readline";

/** tools: { name: { description, properties, required?, call(args) → text, or { error: text } } } */
export function serve(name, tools) {
  const send = (id, result) => process.stdout.write(`${JSON.stringify({ jsonrpc: "2.0", id, result })}\n`);
  createInterface({ input: process.stdin }).on("line", (line) => {
    let m;
    try {
      m = JSON.parse(line);
    } catch {
      return;
    }
    if (m.id === undefined) return;
    if (m.method === "initialize")
      return send(m.id, {
        protocolVersion: m.params?.protocolVersion ?? "2025-06-18",
        capabilities: { tools: {} },
        serverInfo: { name, version: "0.0.0" },
      });
    if (m.method === "tools/list")
      return send(m.id, {
        tools: Object.entries(tools).map(([n, t]) => ({
          name: n,
          description: t.description,
          inputSchema: { type: "object", properties: t.properties ?? {}, required: t.required ?? [] },
        })),
      });
    if (m.method === "tools/call") {
      const t = tools[m.params?.name];
      const r = t ? t.call(m.params.arguments ?? {}) : { error: "no such tool" };
      const text = typeof r === "string" ? r : r.error;
      return send(m.id, { content: [{ type: "text", text }], isError: typeof r !== "string" });
    }
    process.stdout.write(
      `${JSON.stringify({ jsonrpc: "2.0", id: m.id, error: { code: -32601, message: "not found" } })}\n`,
    );
  });
}
