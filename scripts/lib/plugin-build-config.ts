import { readFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";

export const DEFAULT_STATIC = [
  ".claude-plugin",
  "skills",
  "hooks",
  ".mcp.json",
  ".lsp.json",
  "agents",
  "workflows",
  "output-styles",
  "monitors",
  "themes",
  "policies",
  "commands",
  "LICENSE",
  "README.md",
] as const;

export const buildConfigSchema = z.strictObject({
  entries: z.record(z.string(), z.string()),
  static: z.array(z.string()).optional(),
});

export type BuildConfig = z.infer<typeof buildConfigSchema>;

export function readBuildConfig(pluginDir: string): BuildConfig {
  return buildConfigSchema.parse(JSON.parse(readFileSync(join(pluginDir, "build.json"), "utf8")));
}
