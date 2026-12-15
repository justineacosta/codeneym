// Rebuild into a temp dir and compare with the committed plugins/*/dist (PROJECT_STRUCTURE §5).
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { BUNDLES } from "./build-config.ts";

const tmp = mkdtempSync(join(tmpdir(), "codeneym-dist-"));
try {
  execFileSync(process.execPath, ["scripts/build.ts", "--outdir", tmp], { stdio: "inherit" });
  const stale: string[] = [];
  for (const b of BUNDLES) {
    let committed = "";
    try {
      committed = readFileSync(b.out, "utf8");
    } catch {
      stale.push(`${b.out} (missing)`);
      continue;
    }
    const fresh = readFileSync(join(tmp, b.out), "utf8");
    if (committed.replace(/\r\n/g, "\n") !== fresh.replace(/\r\n/g, "\n")) stale.push(b.out);
  }
  if (stale.length) {
    console.error(`CN_DIST_STALE: run \`pnpm build\` and commit:\n  ${stale.join("\n  ")}`);
    process.exitCode = 1;
  } else console.log(`dist is fresh (${BUNDLES.length} bundles)`);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
