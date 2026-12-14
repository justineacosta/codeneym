import { readFileSync } from "node:fs";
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

if (import.meta.main) {
  const dirs = process.argv.slice(2);
  let failed = false;
  for (const dir of dirs) {
    for (const v of checkPlugin(dir)) {
      failed = true;
      console.log(`${v.rule} ${join(dir, v.file)}: ${v.message}`);
    }
  }
  process.exit(failed ? 1 : 0);
}
