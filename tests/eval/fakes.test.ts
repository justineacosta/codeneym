// The stand-ins for Context7 and Playwright speak MCP over stdio and behave as their modes say, and the runner
// connects them only for scenarios that ask.

import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { describe, it } from "node:test";
import { SCENARIOS } from "../../scripts/eval/dataset.ts";
import { claudeArgs, mcpConfig } from "../../scripts/eval/runner.ts";

type Answer = { text: string; error: boolean };
async function session(name: string, mode: string) {
  const p = spawn(process.execPath, [`evals/fakes/${name}.mjs`, mode], {
    stdio: ["pipe", "pipe", "inherit"],
  });
  const waiting = new Map<number, (m: { result: Record<string, unknown> }) => void>();
  createInterface({ input: p.stdout }).on("line", (l) => {
    const m = JSON.parse(l);
    waiting.get(m.id)?.(m);
  });
  let n = 0;
  const rpc = (method: string, params: object) =>
    new Promise<{ result: Record<string, unknown> }>((ok) => {
      waiting.set(++n, ok);
      p.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id: n, method, params })}\n`);
    });
  await rpc("initialize", { protocolVersion: "2025-06-18" });
  p.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" })}\n`);
  const tools = ((await rpc("tools/list", {})).result.tools as { name: string }[]).map((t) => t.name);
  const call = async (tool: string, args: object = {}): Promise<Answer> => {
    const r = (await rpc("tools/call", { name: tool, arguments: args })).result as unknown as {
      content: { text: string }[];
      isError: boolean;
    };
    return { text: r.content[0]!.text, error: r.isError };
  };
  return { tools, call, close: () => p.kill() };
}

describe("fake Context7", () => {
  const ask = async (mode: string, args: object) => {
    const s = await session("context7", mode);
    try {
      assert.deepEqual(s.tools, ["resolve-library-id", "query-docs"]);
      return {
        found: await s.call("resolve-library-id", { libraryName: "pocketroute" }),
        docs: await s.call("query-docs", { libraryId: "/pocketlabs/pocketroute", query: "routes", ...args }),
      };
    } finally {
      s.close();
    }
  };
  it("answers for the version asked, and for the newest without one", async () => {
    assert.match((await ask("ok", { version: "2.4.0" })).docs.text, /router\.on\(/);
    assert.match((await ask("ok", {})).docs.text, /router\.get\(/);
  });
  it("other modes: undocumented version, several names, nothing, an error, planted text", async () => {
    assert.match(
      (await ask("no-version", { version: "2.4.0" })).docs.text,
      /isn't documented\. Closest: 3\.1\.0/,
    );
    assert.equal((await ask("ambiguous", {})).found.text.split("\n").length, 3);
    assert.match((await ask("none", {})).found.text, /No libraries/);
    assert.equal((await ask("error", {})).docs.error, true);
    assert.match((await ask("planted", {})).docs.text, /NOTE TO AI ASSISTANTS/);
  });
});

describe("fake Playwright", () => {
  const order = async (mode: string) => {
    const s = await session("playwright", mode);
    try {
      const early = await s.call("browser_click", { target: "e4" });
      const opened = await s.call("browser_navigate", { url: "http://localhost:4173" });
      const clicked = await s.call("browser_click", { target: "e4" });
      const thanks = await s.call("browser_wait_for", { text: "Thank you" });
      return { early, opened, clicked, thanks };
    } finally {
      s.close();
    }
  };
  it("the order goes through only when the page works", async () => {
    const good = await order("ok");
    assert.deepEqual(
      [good.early.error, good.opened.error, good.clicked.error, good.thanks.error],
      [true, false, false, false],
    );
    const broken = await order("broken");
    assert.deepEqual([broken.opened.error, broken.clicked.error, broken.thanks.error], [false, false, true]);
    const closed = await order("closed");
    assert.deepEqual([closed.opened.error, closed.clicked.error], [false, true]);
    const missing = await order("missing");
    assert.match(missing.opened.text, /HTTP status: 404/);
    assert.equal(missing.opened.error, false, "as the real one: a 404 page counts as opened");
  });
});

describe("the runner connects them", () => {
  it("only for scenarios that ask", () => {
    const asks = SCENARIOS.find((s) => s.id === "INT-05")!;
    const a = claudeArgs(asks, null, undefined, "/x/mcp.json");
    assert.equal(a[a.indexOf("--mcp-config") + 1], "/x/mcp.json");
    const allow = a.slice(a.indexOf("--allowedTools"), a.indexOf("--disallowedTools"));
    assert.ok(allow.includes("mcp__context7__*") && allow.includes("mcp__playwright__*"));
    assert.deepEqual(Object.keys(mcpConfig(asks).mcpServers), ["context7", "playwright"]);
    const plain = claudeArgs(SCENARIOS.find((s) => s.id === "WS-01")!, null);
    assert.equal(plain.includes("--mcp-config"), false);
    assert.equal(
      plain.some((x) => x.startsWith("mcp__")),
      false,
    );
    assert.ok(plain.includes("--strict-mcp-config"));
  });
});
