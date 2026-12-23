// The registry of integrations and what Claude Code's own files say about them.

import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { buildIndex, renderIndex } from "../../src/lib/capabilities.ts";
import {
  describeIntegrations,
  findServers,
  otherPlugins,
  readRegistry,
  stateOf,
} from "../../src/lib/integrations.ts";

const ROOT = "plugins/codeneym";

function machine() {
  const base = mkdtempSync(join(tmpdir(), "cn-integ-"));
  const config = join(base, "config");
  const project = join(base, "project");
  const put = (p: string, v: unknown) => {
    mkdirSync(join(base, p, ".."), { recursive: true });
    writeFileSync(join(base, p), typeof v === "string" ? v : JSON.stringify(v));
  };
  mkdirSync(config);
  mkdirSync(project);
  const env = { CLAUDE_CONFIG_DIR: config };
  const plugin = (name: string, files: Record<string, unknown>, enabled?: boolean) => {
    for (const [f, v] of Object.entries(files)) put(`store/${name}/${f}`, v);
    installed[`${name}@market`] = [{ scope: "user", installPath: join(base, "store", name), version: "1" }];
    if (enabled !== undefined) on[`${name}@market`] = enabled;
    put("config/plugins/installed_plugins.json", { version: 2, plugins: installed });
    put("config/settings.json", { enabledPlugins: on });
  };
  const installed: Record<string, unknown> = {};
  const on: Record<string, boolean> = {};
  const state = (name: string) =>
    stateOf(readRegistry(ROOT).find((x) => x.name === name)!, findServers(project, env));
  return { put, env, project, plugin, state };
}
const HTTP = { type: "http", url: "https://user:s3cret-value@mcp.example/?key=s3cret-value" };

describe("registry", () => {
  it("each entry says what it's for, who uses it and what happens without it", () => {
    const all = readRegistry(ROOT);
    assert.deepEqual(all.map((x) => x.name).sort(), ["context7", "github", "playwright"]);
    for (const x of all) {
      assert.ok(x.purpose && x.fallback && x.servers.length && x.usedBy.length, x.name);
      assert.ok(["core", "conditional", "optional"].includes(x.class), x.name);
      assert.notEqual(x.class, "core", "codeneym works without any of them");
    }
  });
  it("the capability index names them, and shows rights instead of long tool lists", () => {
    const text = renderIndex(buildIndex(ROOT));
    assert.match(text, /## Integrations/);
    assert.match(text, /- context7 \(conditional\)/);
    assert.match(text, /- browser-tester \[read, browser\]/);
    assert.match(text, /- researcher \[read, web, docs\]/);
    assert.match(text, /- implementer \[edit, shell\]/);
    assert.doesNotMatch(text, /mcp__/);
    assert.match(text, /Model-invocable [^\n]*: audit, debug\n/);
    assert.match(text, /Ways of working [^\n]*: build, define, .*orchestrate, .*verify\n/);
    assert.deepEqual(buildIndex(ROOT).problems, []);
  });
});

describe("what is configured", () => {
  it("nothing there, or files that can't be read: missing", () => {
    const m = machine();
    assert.equal(m.state("context7").state, "missing");
    m.put("config/plugins/installed_plugins.json", "{ broken");
    m.put("config/settings.json", "[]");
    m.put("config/.claude.json", '{"mcpServers": 5, "projects": null}');
    m.put("project/.mcp.json", "null");
    assert.equal(m.state("context7").state, "missing");
    m.put("config/plugins/installed_plugins.json", { plugins: { "a@b": null, "c@d": [{ installPath: 5 }] } });
    assert.equal(m.state("playwright").state, "missing");
  });
  it("a plugin that is on, and one that is switched off", () => {
    const m = machine();
    m.plugin("context7", { ".mcp.json": { mcpServers: { context7: HTTP } } }, true);
    m.plugin("playwright", { ".mcp.json": { playwright: { command: "npx" } } }, false);
    const c = m.state("context7");
    assert.equal(c.state, "configured");
    assert.deepEqual(
      c.sources.map((s) => s.tools),
      ["mcp__plugin_context7_context7__*"],
    );
    assert.equal(m.state("playwright").state, "off");
  });
  it("the project's settings win over the user's, local ones over both", () => {
    const m = machine();
    m.plugin("playwright", { ".mcp.json": { playwright: { command: "npx" } } }, false);
    m.put("project/.claude/settings.json", { enabledPlugins: { "playwright@market": true } });
    assert.equal(m.state("playwright").state, "configured");
    m.put("project/.claude/settings.local.json", { enabledPlugins: { "playwright@market": false } });
    assert.equal(m.state("playwright").state, "off");
  });
  it("servers added by hand, for the user, the project and this folder", () => {
    const m = machine();
    m.put("project/.mcp.json", { mcpServers: { Playwright: { command: "npx" } } });
    assert.deepEqual(
      m.state("playwright").sources.map((s) => s.tools),
      ["mcp__Playwright__*"],
    );
    m.put("config/.claude.json", {
      mcpServers: { context7: HTTP },
      projects: {
        [m.project]: { mcpServers: { github: HTTP } },
        "/elsewhere": { mcpServers: { playwright: {} } },
      },
    });
    assert.equal(m.state("context7").state, "configured");
    assert.equal(m.state("github").state, "configured");
    assert.equal(m.state("playwright").sources.length, 1, "another project's server isn't ours");
  });
  it("a server that is there twice is named with both places, and no value is shown", () => {
    const m = machine();
    m.plugin("context7", { ".mcp.json": { mcpServers: { context7: HTTP } } }, true);
    m.put("config/.claude.json", { mcpServers: { context7: HTTP } });
    const text = describeIntegrations(ROOT, m.project, m.env).text;
    assert.match(text, /context7 \(conditional\): there 2 times/);
    assert.match(text, /mcp__plugin_context7_context7__\*/);
    assert.match(text, /mcp__context7__\*/);
    assert.doesNotMatch(text, /s3cret|mcp\.example/);
    assert.match(text, /isn't connected|doesn't mean connected/);
  });
});

describe("other plugins", () => {
  it("lists what active ones bring and which skills they resemble, cleaned", () => {
    const m = machine();
    m.plugin(
      "powers",
      {
        "skills/systematic-debugging/SKILL.md": "x",
        "skills/test-driven-development/SKILL.md": "x",
        "agents/code-reviewer.md": "x",
        "hooks/hooks.json": { hooks: { SessionStart: [], "bad\nname": [] } },
      },
      true,
    );
    m.plugin("quiet", { "skills/anything/SKILL.md": "x" }, false);
    m.plugin("codeneym", { "skills/debug/SKILL.md": "x" }, true);
    const all = otherPlugins(m.project, m.env);
    assert.deepEqual(
      all.map((p) => p.name),
      ["powers"],
    );
    assert.deepEqual(all[0]!.similar, ["debug", "review", "test-first"]);
    assert.deepEqual(all[0]!.hooks, ["SessionStart"]);
    assert.match(
      describeIntegrations(ROOT, m.project, m.env).text,
      /powers@market: 2 skills, 1 agent, hooks on SessionStart · similar to codeneym's debug, review, test-first/,
    );
  });
});
