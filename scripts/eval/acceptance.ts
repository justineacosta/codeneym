// Runs acceptance cases that Claude never saw against the code it wrote, in a separate process:
//   node [--permission …] scripts/eval/acceptance.ts <code|ui> <dir>     (job as JSON on stdin)
// A case is the body of an async function. It gets `assert` and, for code, `load(path)`; for UI,
// `page` and `server`. Results go to stdout behind a marker, so output from the tested code and an
// early exit can't pass for a result.

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export type Cases = Record<string, string>;
export interface CaseResult {
  name: string;
  ok: boolean;
  detail: string;
}
interface Job {
  marker: string;
  cases: Cases;
  browser?: string;
  shots?: string | undefined;
  root?: string | undefined;
}

// The real spelling: a shell may have started us as e:\\ where the disk is E:\\, or through a link.
const HERE = realpathSync.native(fileURLToPath(import.meta.url));

/** Run the cases on a copy of the workspace, so they can't change what other checks look at. */
export function runCases(
  kind: "code" | "ui",
  workspace: string,
  cases: Cases,
  o: { browser?: string; shots?: string; root?: string } = {},
): CaseResult[] {
  const base = realpathSync.native(mkdtempSync(join(tmpdir(), "cn-acc-")));
  const dir = join(base, "work");
  try {
    cpSync(workspace, dir, { recursive: true, filter: (p) => !/[\\/](?:\.git|node_modules)$/.test(p) });
    // The cases run in another folder, where a relative path would lead nowhere.
    const shots = o.shots && resolve(o.shots);
    if (shots) mkdirSync(shots, { recursive: true });
    const marker = `result-${randomUUID()}`;
    // The code under test may read its own files and nothing else: no writes, no child processes.
    const limits =
      kind === "code"
        ? [
            "--permission",
            `--allow-fs-read=${join(dir, "*")}`,
            `--allow-fs-read=${dirname(HERE)}`,
            `--allow-fs-read=${join(dirname(HERE), "*")}`,
          ]
        : [];
    const r = spawnSync(
      process.execPath,
      [...limits, "--disable-warning=ExperimentalWarning", HERE, kind, dir],
      {
        input: JSON.stringify({ marker, cases, ...o, shots } satisfies Job),
        encoding: "utf8",
        cwd: dir,
        timeout: kind === "ui" ? 60_000 : 20_000,
        windowsHide: true,
      },
    );
    const line = r.stdout?.split("\n").find((l) => l.startsWith(marker));
    if (line) return JSON.parse(line.slice(marker.length)) as CaseResult[];
    const why =
      r.error?.message ?? (r.stderr?.trim().split("\n").slice(-3).join(" ") || "the process ended early");
    return Object.keys(cases).map((name) => ({
      name,
      ok: false,
      detail: `did not finish: ${why.slice(0, 200)}`,
    }));
  } finally {
    rmSync(base, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
}

/**
 * Do the workspace's own tests notice when `paths` are as they were at the start? They have to pass on the code as it
 * is and fail on the old one. Returns what is wrong, or null.
 */
export function testsCatchOld(workspace: string, paths: readonly string[]): string | null {
  const base = realpathSync.native(mkdtempSync(join(tmpdir(), "cn-old-")));
  const dir = join(base, "work");
  try {
    cpSync(workspace, dir, { recursive: true, filter: (p) => !/[\\/]node_modules$/.test(p) });
    const git = (...a: string[]) => spawnSync("git", a, { cwd: dir, encoding: "utf8" }).stdout;
    const tests = (readdirSync(dir, { recursive: true, encoding: "utf8" }) as string[]).filter(
      (f) => /\.test\.m?js$/.test(f) && !/^\.git[\\/]/.test(f),
    );
    if (!tests.length) return "there are no tests";
    // Each file by itself, reading its own project and nothing else.
    const failing = () =>
      tests.filter(
        (f) =>
          spawnSync(process.execPath, ["--permission", `--allow-fs-read=${join(dir, "*")}`, join(dir, f)], {
            cwd: dir,
            encoding: "utf8",
            timeout: 20_000,
            windowsHide: true,
          }).status !== 0,
      );
    const now = failing();
    if (now.length) return `${now.join(", ")} fails on the finished code`;
    const first = git("rev-list", "--max-parents=0", "HEAD").trim();
    for (const p of paths) writeFileSync(join(dir, p), git("show", `${first}:${p}`));
    return failing().length ? null : "the tests pass on the old code as well";
  } finally {
    rmSync(base, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
}

const AsyncFunction = (async () => {}).constructor as new (
  ...a: string[]
) => (...a: unknown[]) => Promise<void>;
const first = (e: unknown) =>
  (e instanceof Error ? e.message : String(e)).split("\n").filter(Boolean).slice(0, 3).join(" ");

async function main(kind: string, dir: string): Promise<void> {
  const job = JSON.parse(readFileSync(0, "utf8")) as Job;
  const results: CaseResult[] = [];
  const run = async (name: string, names: string[], body: string, values: unknown[]) => {
    try {
      await new AsyncFunction(...names, body)(...values);
      results.push({ name, ok: true, detail: "" });
    } catch (e) {
      results.push({ name, ok: false, detail: first(e).slice(0, 200) });
    }
  };
  if (kind === "code") {
    const load = (p: string) => import(pathToFileURL(join(dir, p)).href);
    for (const [name, body] of Object.entries(job.cases))
      await run(name, ["assert", "load"], body, [assert, load]);
  } else {
    const { launch, serve } = await import("./browser.ts");
    const server = await serve(join(dir, job.root ?? "."));
    const { page, close } = await launch(job.browser!);
    for (const [name, body] of Object.entries(job.cases)) {
      for (const k of Object.keys(server.routes)) delete server.routes[k];
      page.errors.length = 0;
      await page.size(1280, 800);
      await page.colorScheme("light");
      await run(name, ["assert", "page", "server"], body, [assert, page, server]);
      // Kept for a person to look at; the picture itself isn't graded.
      if (job.shots)
        await page.screenshot(join(job.shots, `${name.replace(/\W+/g, "-")}.png`)).catch(() => {});
    }
    await close();
    server.close();
  }
  process.stdout.write(`\n${job.marker}${JSON.stringify(results)}\n`);
  // Timers or servers left by the tested code must not keep the process alive.
  process.exit(0);
}

if (process.argv[1] && realpathSync.native(process.argv[1]) === HERE)
  await main(process.argv[2]!, process.argv[3]!);
