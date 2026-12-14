// S3 acceptance: v2 Streamable HTTP client against the Hono server; 20 concurrent calls; host check.
import { strict as assert } from "node:assert";
import { request } from "node:http";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { startServer } from "./server.ts";

const { port, close } = await startServer(0);
const url = new URL(`http://127.0.0.1:${port}/mcp`);

async function connect(): Promise<Client> {
  const client = new Client({ name: "s3-client", version: "0.0.0" });
  await client.connect(new StreamableHTTPClientTransport(url));
  return client;
}

try {
  const client = await connect();
  const { tools } = await client.listTools();
  assert.ok(
    tools.some((t) => t.name === "ping"),
    "ping listed",
  );
  const one = await client.callTool({ name: "ping", arguments: { text: "a" } });
  assert.deepEqual(one.structuredContent, { echo: "a" });
  const many = await Promise.all(
    Array.from({ length: 20 }, (_, i) =>
      client.callTool({ name: "ping", arguments: { text: `t${i}` } }),
    ),
  );
  for (const [i, r] of many.entries()) {
    assert.deepEqual(r.structuredContent, { echo: `t${i}` }, `concurrent ${i}`);
  }
  await client.close();

  // fetch() drops a custom Host header (forbidden header), so use node:http for this check.
  const evilStatus = await new Promise<number>((resolve, reject) => {
    const req = request(
      {
        host: "127.0.0.1",
        port,
        path: "/mcp",
        method: "POST",
        headers: { host: "evil.example", "content-type": "application/json" },
      },
      (res) => {
        res.resume();
        resolve(res.statusCode ?? 0);
      },
    );
    req.on("error", reject);
    req.end("{}");
  });
  assert.equal(evilStatus, 403, "non-localhost Host header rejected (DNS rebinding protection)");
  console.log("PASS");
} finally {
  await close();
}
