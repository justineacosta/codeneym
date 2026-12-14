import { spawnSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { build } from "esbuild";
import { REQUIRE_BANNER } from "../../scripts/build-plugins.ts";

const n = Number(process.argv[process.argv.indexOf("--n") + 1] || 200);
const out = join("spikes/s1-hook-latency/results/raw");
mkdirSync(out, { recursive: true });
const input = JSON.stringify({
  session_id: "s",
  transcript_path: "/t",
  cwd: "/c",
  hook_event_name: "PreToolUse",
  tool_name: "Bash",
  tool_input: { command: "git status --short" },
});
const pct = (xs: number[], p: number) =>
  xs[Math.min(xs.length - 1, Math.floor((p / 100) * xs.length))] ?? 0;
const rows = [];
for (const variant of ["minimal", "policy-shaped", "mini"]) {
  const file = join(out, `${variant}.mjs`);
  await build({
    entryPoints: [`spikes/s1-hook-latency/hooks/${variant}.ts`],
    outfile: file,
    bundle: true,
    platform: "node",
    target: "node24",
    format: "esm",
    banner: { js: REQUIRE_BANNER },
    logLevel: "error",
  });
  spawnSync(process.execPath, [file], { input }); // warm the OS file cache once
  const times: number[] = [];
  for (let i = 0; i < n; i++) {
    const t = performance.now();
    const r = spawnSync(process.execPath, [file], { input });
    times.push(performance.now() - t);
    if (r.status !== 0) throw new Error(`${variant} exited ${r.status}: ${r.stderr}`);
  }
  times.sort((a, b) => a - b);
  rows.push({
    os: process.platform,
    node: process.version,
    parent: process.env.SHELL ? "bash-ish" : "native",
    variant,
    n,
    p50: +pct(times, 50).toFixed(1),
    p95: +pct(times, 95).toFixed(1),
    p99: +pct(times, 99).toFixed(1),
  });
}
console.log(JSON.stringify(rows, null, 2));
