// S2 acceptance: drives the spike server over stdio with the v2 client and checks the recipe.
import { strict as assert } from "node:assert";
import { Client, LATEST_PROTOCOL_VERSION } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { Ajv2020 } from "ajv/dist/2020.js";

const transport = new StdioClientTransport({
  command: process.execPath,
  args: ["spikes/s2-mcp-v2/server.ts"],
});
const client = new Client({ name: "s2-client", version: "0.0.0" });
await client.connect(transport);

const { tools } = await client.listTools();
const ping = tools.find((t) => t.name === "ping");
assert.ok(ping, "ping listed");
assert.equal(ping.annotations?.readOnlyHint, true, "readOnlyHint");
assert.equal(ping.annotations?.idempotentHint, true, "idempotentHint");
assert.equal(ping.annotations?.destructiveHint, false, "destructiveHint");
assert.equal(ping._meta?.["anthropic/maxResultSizeChars"], 50_000, "_meta hint");
new Ajv2020({ strict: false }).compile(ping.inputSchema); // throws if not valid 2020-12
assert.ok(ping.outputSchema, "outputSchema advertised");

const ok = await client.callTool({ name: "ping", arguments: { text: "x" } });
assert.deepEqual(ok.structuredContent, { echo: "x" }, "structuredContent");

const bad = await client.callTool({ name: "ping", arguments: { text: "" } });
assert.equal(bad.isError, true, "domain error is isError");
const text = (bad.content as Array<{ type: string; text?: string }>)
  .map((c) => c.text ?? "")
  .join("");
assert.match(text, /^CN_/, "error text carries a CN_ code");

console.log(
  `PASS latestProtocol=${LATEST_PROTOCOL_VERSION} server=${JSON.stringify(client.getServerVersion())}`,
);
await client.close();
