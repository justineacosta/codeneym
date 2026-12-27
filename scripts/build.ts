// Bundle hooks and the CLI into plugins/*/dist with esbuild (unminified, auditable, zero runtime deps).
// Usage: node scripts/build.ts [--outdir <dir>]   (--outdir is used by check-dist-fresh)

import { statSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { build } from "esbuild";
import { BANNER, BUNDLES, MAX_BUNDLE_BYTES } from "./build-config.ts";

const i = process.argv.indexOf("--outdir");
const outRoot = i > 0 ? process.argv[i + 1]! : ".";

let failed = false;
for (const b of BUNDLES) {
  const outfile = join(outRoot, b.out);
  await build({
    entryPoints: [{ in: b.entry, out: basename(b.out, ".mjs") }],
    outdir: dirname(outfile),
    outExtension: { ".js": ".mjs" },
    // Names without a hash, so that a change shows as a change; two files of one name are an error.
    splitting: b.chunks !== undefined,
    chunkNames: `${basename(b.out, ".mjs")}/[name]`,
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
  for (const file of [b.out, ...(b.chunks ?? [])]) {
    const size = statSync(join(outRoot, file)).size;
    const over = size > MAX_BUNDLE_BYTES;
    if (over) failed = true;
    if (outRoot === ".")
      console.log(
        `${over ? `OVER BUDGET (${MAX_BUNDLE_BYTES / 1024} KB) ` : ""}${file}  ${(size / 1024).toFixed(1)} KB`,
      );
  }
}
if (failed) {
  console.error(`CN_BUILD_BUDGET: a bundle exceeds its size budget`);
  process.exitCode = 1;
}
