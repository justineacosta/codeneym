// Bundle hooks and the CLI into plugins/*/dist with esbuild (unminified, auditable, zero runtime deps).
// Usage: node scripts/build.ts [--outdir <dir>]   (--outdir is used by check-dist-fresh)

import { mkdirSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { type BuildResult, build } from "esbuild";
import { BANNER, BUNDLES, MAX_BUNDLE_BYTES } from "./build-config.ts";

const i = process.argv.indexOf("--outdir");
const outRoot = i > 0 ? process.argv[i + 1]! : ".";

/**
 * Write the files of a bundle that has several, under names without a hash, so that a change shows as a change. esbuild
 * calls every file with shared code "chunk": the one that the entry imports keeps that name, the other is "shared".
 */
function writeSplit(outdir: string, r: BuildResult<{ write: false; metafile: true }>): void {
  const outputs = Object.entries(r.metafile.outputs);
  const [, main] = outputs.find(([, o]) => o.entryPoint && !o.exports.length) ?? outputs[0]!;
  const direct = new Set(
    main.imports.filter((i) => i.kind === "import-statement").map((i) => basename(i.path)),
  );
  const names = new Map<string, string>();
  for (const [path] of outputs) {
    const old = basename(path);
    const name = old.replace(/-[A-Z0-9]{8}(?=\.mjs$)/, "");
    const now = name === "chunk.mjs" && !direct.has(old) ? "shared.mjs" : name;
    if ([...names.values()].includes(now))
      throw new Error(`CN_BUILD_NAMES: two files would be called ${now}`);
    names.set(old, now);
  }
  for (const f of r.outputFiles) {
    let text = f.text;
    for (const [old, now] of names) if (old !== now) text = text.replaceAll(old, now);
    const inside = /[\\/]([^\\/]+)[\\/][^\\/]+$/.exec(f.path)![1]!;
    const dir = inside === basename(outdir) ? outdir : join(outdir, inside);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, names.get(basename(f.path))!), text);
  }
}

let failed = false;
for (const b of BUNDLES) {
  const outfile = join(outRoot, b.out);
  const options = {
    entryPoints: [{ in: b.entry, out: basename(b.out, ".mjs") }],
    outdir: dirname(outfile),
    outExtension: { ".js": ".mjs" },
    bundle: true,
    platform: "node" as const,
    format: "esm" as const,
    target: "node22",
    minify: false,
    sourcemap: false,
    legalComments: "none" as const,
    charset: "utf8" as const,
    banner: { js: BANNER },
    logLevel: "warning" as const,
  };
  if (b.chunks) {
    const chunkNames = `${basename(b.out, ".mjs")}/[name]-[hash]`;
    const split = { splitting: true, chunkNames, write: false as const, metafile: true as const };
    writeSplit(dirname(outfile), await build({ ...options, ...split }));
  } else await build(options);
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
