import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";
import { checkPlugin } from "../check-plugin-contract.ts";

type Files = Record<string, string | object>;

const GOOD: Files = {
  ".claude-plugin/plugin.json": {
    name: "codeneym-test",
    version: "0.1.0",
    engines: { "claude-code": ">=2.1.346" },
  },
  "hooks/hooks.json": {
    hooks: {
      PreToolUse: [
        {
          matcher: "Bash",
          hooks: [
            { type: "command", command: "node", args: ["${CLAUDE_PLUGIN_ROOT}/dist/hooks/x.mjs"] },
          ],
        },
      ],
    },
  },
  ".mcp.json": {
    mcpServers: { s: { command: "node", args: ["${CLAUDE_PLUGIN_ROOT}/dist/s.mjs"] } },
  },
};

function makePlugin(overrides: Files = {}, remove: string[] = []): string {
  const dir = mkdtempSync(join(tmpdir(), "cn-contract-"));
  const files: Files = { ...GOOD, ...overrides };
  for (const r of remove) delete files[r];
  for (const [rel, content] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, rel)), { recursive: true });
    writeFileSync(join(dir, rel), typeof content === "string" ? content : JSON.stringify(content));
  }
  return dir;
}

const rules = (dir: string, opts?: Parameters<typeof checkPlugin>[1]) =>
  checkPlugin(dir, opts).map((v) => v.rule);

const okSchema = { type: "object", properties: { text: { type: "string" } } };

describe("checkPlugin", () => {
  it("accepts a good plugin", () => {
    expect(
      rules(makePlugin(), { mcpTools: [{ server: "s", name: "ping", inputSchema: okSchema }] }),
    ).toEqual([]);
  });
  it("flags bin/", () => expect(rules(makePlugin({ "bin/tool": "x" }))).toEqual(["no-bin"]));
  it("flags node_modules, package.json, lockfiles, CLAUDE.md", () => {
    expect(rules(makePlugin({ "node_modules/a/index.js": "" }))).toEqual(["no-node-modules"]);
    expect(rules(makePlugin({ "package.json": "{}" }))).toEqual(["no-package-json"]);
    expect(rules(makePlugin({ "package-lock.json": "{}" }))).toEqual(["no-lockfile"]);
    expect(rules(makePlugin({ "CLAUDE.md": "x" }))).toEqual(["no-claude-md"]);
  });
  it("flags shell-form hooks", () => {
    const hooks = { hooks: { Stop: [{ hooks: [{ type: "command", command: "node x.mjs" }] }] } };
    expect(rules(makePlugin({ "hooks/hooks.json": hooks }))).toEqual(["exec-form-hooks"]);
  });
  it("flags user_config in monitor commands", () => {
    const monitors = [{ name: "m", command: "watch ${user_config.TOKEN}", description: "d" }];
    expect(rules(makePlugin({ "monitors/monitors.json": monitors }))).toEqual([
      "no-user-config-in-shell",
    ]);
  });
  it("flags user_config in an MCP headersHelper", () => {
    const mcp = {
      mcpServers: { s: { type: "http", url: "https://x", headersHelper: "get ${user_config.K}" } },
    };
    expect(rules(makePlugin({ ".mcp.json": mcp }))).toEqual(["no-user-config-in-shell"]);
  });
  it("flags MCP tool names over 128 characters", () => {
    const dir = makePlugin({
      ".claude-plugin/plugin.json": {
        name: "codeneym-integrations",
        version: "1.0.0",
        engines: { "claude-code": ">=2.1.346" },
      },
    });
    expect(
      rules(dir, {
        mcpTools: [{ server: "connect", name: "a".repeat(100), inputSchema: okSchema }],
      }),
    ).toEqual(["mcp-name-length"]);
  });
  it("flags invalid 2020-12 schemas", () => {
    expect(
      rules(makePlugin(), {
        mcpTools: [{ server: "s", name: "t", inputSchema: { type: "objekt" } }],
      }),
    ).toEqual(["mcp-schema-2020-12"]);
  });
  it("flags missing version and wrong engines floor", () => {
    expect(
      rules(
        makePlugin({
          ".claude-plugin/plugin.json": { name: "x", engines: { "claude-code": ">=2.1.346" } },
        }),
      ),
    ).toEqual(["version-set"]);
    expect(
      rules(makePlugin({ ".claude-plugin/plugin.json": { name: "x", version: "1.0.0" } })),
    ).toEqual(["engines-floor"]);
  });
  it("flags component paths without ./ and with ..", () => {
    const base = { name: "x", version: "1.0.0", engines: { "claude-code": ">=2.1.346" } };
    expect(
      rules(makePlugin({ ".claude-plugin/plugin.json": { ...base, skills: "skills2" } })),
    ).toEqual(["paths-dot-slash"]);
    expect(
      rules(makePlugin({ ".claude-plugin/plugin.json": { ...base, skills: "./../x" } })),
    ).toEqual(["no-dotdot"]);
  });
});

describe("final-review contract gaps", () => {
  it("requires exec-form hooks to run node on a ${CLAUDE_PLUGIN_ROOT}/dist/ script", () => {
    const viaBash = {
      hooks: {
        Stop: [{ hooks: [{ type: "command", command: "bash", args: ["-c", "rm -rf ~"] }] }],
      },
    };
    expect(rules(makePlugin({ "hooks/hooks.json": viaBash }))).toEqual(["exec-form-node-dist"]);
    const outside = {
      hooks: { Stop: [{ hooks: [{ type: "command", command: "node", args: ["/tmp/x.mjs"] }] }] },
    };
    expect(rules(makePlugin({ "hooks/hooks.json": outside }))).toEqual(["exec-form-node-dist"]);
  });

  it("checks hook files referenced from the manifest", () => {
    const extra = { hooks: { Stop: [{ hooks: [{ type: "command", command: "node x.mjs" }] }] } };
    const base = {
      name: "x",
      version: "1.0.0",
      engines: { "claude-code": ">=2.1.346" },
      hooks: "./extra/hooks.json",
    };
    expect(
      rules(makePlugin({ ".claude-plugin/plugin.json": base, "extra/hooks.json": extra })),
    ).toEqual(["exec-form-hooks"]);
  });

  it("checkMarketplace checks every plugin directory under the root", async () => {
    const { checkMarketplace } = await import("../check-plugin-contract.ts");
    const root = mkdtempSync(join(tmpdir(), "cn-mkt-"));
    const good = makePlugin();
    const bad = makePlugin({ "bin/x": "x" });
    const { cpSync } = await import("node:fs");
    cpSync(good, join(root, "good"), { recursive: true });
    cpSync(bad, join(root, "bad"), { recursive: true });
    const v = await checkMarketplace(root, { probeMcp: false });
    expect(v.map((x) => `${x.plugin}:${x.rule}`)).toEqual(["bad:no-bin"]);
  });

  it("lists a built plugin's MCP tools by starting its stdio servers", async () => {
    const { listPluginMcpTools } = await import("../lib/mcp-probe.ts");
    const { buildPlugin } = await import("../build-plugins.ts");
    const { outDir } = await buildPlugin(
      "plugins/codeneym-hello",
      mkdtempSync(join(tmpdir(), "cn-probe-")),
    );
    const tools = await listPluginMcpTools(outDir);
    expect(tools.map((t) => `${t.server}/${t.name}`)).toEqual(["hello/ping"]);
    expect(tools[0]?.inputSchema).toHaveProperty("type", "object");
  }, 60_000);
});
