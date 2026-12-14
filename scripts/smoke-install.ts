// Smoke test: install the local marketplace into an isolated CLAUDE_CONFIG_DIR and start one
// headless session. Needs ANTHROPIC_API_KEY (CI secret CODENEYM_EVAL_API_KEY) for the -p step.
import { spawnSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { LOCAL_MARKETPLACE, makeLocalMarketplace } from "./make-local-marketplace.ts";

type InitMessage = {
  type: string;
  subtype?: string;
  plugins?: Array<{ name: string }>;
  plugin_errors?: unknown[];
  mcp_server_errors?: unknown[];
};

function claude(args: string[], env: NodeJS.ProcessEnv): string {
  const r = spawnSync("claude", args, {
    env,
    encoding: "utf8",
    timeout: 180_000,
    shell: process.platform === "win32",
  });
  if (r.status !== 0) throw new Error(`claude ${args.join(" ")} failed: ${r.stderr || r.stdout}`);
  return r.stdout;
}

export async function smokeInstall(opts: {
  marketplaceDir: string;
  plugins: string[];
  configDir: string;
}) {
  const env = { ...process.env, CLAUDE_CONFIG_DIR: opts.configDir };
  makeLocalMarketplace(opts.marketplaceDir);
  for (const p of opts.plugins) claude(["plugin", "validate", join(opts.marketplaceDir, p)], env);
  claude(["plugin", "marketplace", "add", resolve(opts.marketplaceDir)], env);
  for (const p of opts.plugins) {
    claude(["plugin", "install", `${p}@${LOCAL_MARKETPLACE}`], env);
    claude(["plugin", "enable", `${p}@${LOCAL_MARKETPLACE}`], env);
  }
  const out = claude(
    ["-p", "Reply OK", "--output-format", "stream-json", "--verbose", "--max-turns", "1"],
    env,
  );
  const init = out
    .split("\n")
    .filter(Boolean)
    .map((l) => JSON.parse(l) as InitMessage)
    .find((m) => m.type === "system" && m.subtype === "init");
  return {
    loaded: (init?.plugins ?? []).map((p) => p.name),
    pluginErrors: init?.plugin_errors ?? [],
    mcpServerErrors: init?.mcp_server_errors ?? [],
  };
}

if (import.meta.main) {
  const plugins = process.argv.slice(2);
  const r = await smokeInstall({
    marketplaceDir: "dist/marketplace",
    plugins,
    configDir: mkdtempSync(join(tmpdir(), "cn-smoke-")),
  });
  const missing = plugins.filter((p) => !r.loaded.includes(p));
  console.log(
    `plugin_errors=${r.pluginErrors.length} mcp_server_errors=${r.mcpServerErrors.length} missing=${missing.join(",") || "none"}`,
  );
  process.exit(r.pluginErrors.length || r.mcpServerErrors.length || missing.length ? 1 : 0);
}
