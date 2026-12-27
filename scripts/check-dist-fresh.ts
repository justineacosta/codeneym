// Rebuild into a temp dir and compare with the committed plugins/*/dist (PROJECT_STRUCTURE §5).
import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { BUNDLES } from "./build-config.ts";

const tmp = mkdtempSync(join(tmpdir(), "codeneym-dist-"));
try {
  execFileSync(process.execPath, ["scripts/build.ts", "--outdir", tmp], { stdio: "inherit" });
  const stale: string[] = [];
  const known = BUNDLES.flatMap((b) => [b.out, ...(b.chunks ?? [])]);
  // A file the build made that isn't listed, or one that an earlier build left behind.
  const all = [tmp, "."].flatMap((root) =>
    ["plugins/codeneym/dist", "plugins/codeneym-guard/dist"].flatMap((dir) =>
      readdirSync(join(root, dir), { recursive: true, encoding: "utf8" })
        .filter((f) => f.endsWith(".mjs"))
        .map((f) => `${dir}/${f.replaceAll("\\", "/")}`),
    ),
  );
  for (const f of new Set(all)) if (!known.includes(f)) stale.push(`${f} (not in scripts/build-config.ts)`);
  for (const out of known) {
    let committed = "";
    try {
      committed = readFileSync(out, "utf8");
    } catch {
      stale.push(`${out} (missing)`);
      continue;
    }
    const fresh = readFileSync(join(tmp, out), "utf8");
    if (committed.replace(/\r\n/g, "\n") !== fresh.replace(/\r\n/g, "\n")) stale.push(out);
  }
  if (stale.length) {
    console.error(`CN_DIST_STALE: run \`pnpm build\` and commit:\n  ${stale.join("\n  ")}`);
    process.exitCode = 1;
  } else console.log(`dist is fresh (${known.length} files)`);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
