// Bundle hooks and the CLI into plugins/*/dist with esbuild (unminified, auditable, zero runtime deps).
// Usage: node scripts/build.ts [--outdir <dir>]   (--outdir is used by check-dist-fresh)

import { statSync } from "node:fs";
import { join } from "node:path";
import { build } from "esbuild";
import { BANNER, BUNDLES, MAX_BUNDLE_BYTES } from "./build-config.ts";

const i = process.argv.indexOf("--outdir");
const outRoot = i > 0 ? process.argv[i + 1]! : ".";

let failed = false;
for (const b of BUNDLES) {
  const outfile = join(outRoot, b.out);
  await build({
    entryPoints: [b.entry],
    outfile,
    bundle: true,
    platform: "node",
    format: "esm",
    target: "node22",
    minify: false,
    sourcemap: false,
    legalComments: "none",
    charset: "utf8",
    banner: { js: BANNER },
    logLevel: "warning",
  });
  const size = statSync(outfile).size;
  const max = b.maxBytes ?? MAX_BUNDLE_BYTES;
  const over = size > max;
  if (over) failed = true;
  if (outRoot === ".")
    console.log(`${over ? `OVER BUDGET (${max / 1024} KB) ` : ""}${b.out}  ${(size / 1024).toFixed(1)} KB`);
}
if (failed) {
  console.error(`CN_BUILD_BUDGET: a bundle exceeds its size budget`);
  process.exitCode = 1;
}
