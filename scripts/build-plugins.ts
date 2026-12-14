import { cpSync, existsSync, readdirSync, rmSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { CodeneymError } from "@codeneym/shared";
import { build } from "esbuild";
import { DEFAULT_STATIC, readBuildConfig } from "./lib/plugin-build-config.ts";

// pino and other CJS deps call require() on node builtins; ESM bundles need a real require.
export const REQUIRE_BANNER =
  'import { createRequire as __cnCreateRequire } from "node:module"; const require = __cnCreateRequire(import.meta.url);';

export async function buildPlugin(
  pluginDir: string,
  outRoot: string,
): Promise<{ outDir: string; entries: string[] }> {
  const src = resolve(pluginDir);
  const config = readBuildConfig(src);
  const outDir = join(resolve(outRoot), basename(src));
  rmSync(outDir, { recursive: true, force: true });

  const entries = Object.entries(config.entries);
  for (const [, entrySrc] of entries) {
    if (!existsSync(join(src, entrySrc))) {
      throw new CodeneymError("CN_BUILD_ENTRY_MISSING", `CN_BUILD_ENTRY_MISSING: ${entrySrc}`);
    }
  }
  for (const [out, entrySrc] of entries) {
    await build({
      entryPoints: [join(src, entrySrc)],
      outfile: join(outDir, "dist", `${out}.mjs`),
      bundle: true,
      platform: "node",
      target: "node24",
      format: "esm",
      minify: false,
      legalComments: "none",
      banner: { js: REQUIRE_BANNER },
      logLevel: "warning",
    });
  }
  for (const item of config.static ?? DEFAULT_STATIC) {
    if (existsSync(join(src, item)))
      cpSync(join(src, item), join(outDir, item), { recursive: true });
  }
  return { outDir, entries: entries.map(([out]) => out) };
}

export async function buildAll(outRoot = "dist/marketplace"): Promise<void> {
  for (const name of readdirSync("plugins")) {
    if (existsSync(join("plugins", name, "build.json")))
      await buildPlugin(join("plugins", name), outRoot);
  }
}

if (import.meta.main) {
  await buildAll(process.argv[2]);
}
