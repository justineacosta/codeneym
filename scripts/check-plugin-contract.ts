import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  fileRules,
  hookRules,
  type McpToolInfo,
  manifestRules,
  mcpToolRules,
  shellConfigRules,
  type Violation,
} from "./lib/contract-rules.ts";
import { listPluginMcpTools } from "./lib/mcp-probe.ts";

export type { Violation };

export function checkPlugin(dir: string, opts: { mcpTools?: McpToolInfo[] } = {}): Violation[] {
  const manifest = JSON.parse(readFileSync(join(dir, ".claude-plugin/plugin.json"), "utf8")) as {
    name: string;
  };
  return [
    ...fileRules(dir),
    ...manifestRules(dir),
    ...hookRules(dir),
    ...shellConfigRules(dir),
    ...mcpToolRules(manifest.name, opts.mcpTools ?? []),
  ];
}

export async function checkMarketplace(
  root: string,
  opts: { probeMcp?: boolean } = {},
): Promise<Array<Violation & { plugin: string }>> {
  const out: Array<Violation & { plugin: string }> = [];
  for (const e of readdirSync(root, { withFileTypes: true })) {
    const dir = join(root, e.name);
    if (!e.isDirectory() || !existsSync(join(dir, ".claude-plugin", "plugin.json"))) continue;
    const mcpTools = opts.probeMcp === false ? [] : await listPluginMcpTools(dir);
    for (const v of checkPlugin(dir, { mcpTools })) out.push({ ...v, plugin: e.name });
  }
  return out;
}

if (import.meta.main) {
  const violations = await checkMarketplace(process.argv[2] ?? "dist/marketplace");
  for (const v of violations) console.log(`${v.rule} ${join(v.plugin, v.file)}: ${v.message}`);
  process.exit(violations.length ? 1 : 0);
}
