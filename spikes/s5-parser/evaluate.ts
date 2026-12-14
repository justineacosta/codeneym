import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { build } from "esbuild";
import { bashParser } from "./candidates/bash-parser.ts";
import { shSyntax } from "./candidates/sh-syntax.ts";
import { shellQuote } from "./candidates/shell-quote.ts";
import { treeSitter } from "./candidates/tree-sitter.ts";
import type { Adapter, ParseResult } from "./types.ts";

const here = import.meta.dirname;
const destructive = readFileSync(join(here, "corpus/destructive.txt"), "utf8")
  .trim()
  .split("\n")
  .map((l) => {
    const [expect, ...rest] = l.split("\t");
    return { expect: expect!, src: rest.join("\t") };
  });
const benign = readFileSync(join(here, "corpus/benign.txt"), "utf8").trim().split("\n");
const WRAPPERS = new Set([
  "bash",
  "sh",
  "zsh",
  "eval",
  "xargs",
  "sudo",
  "env",
  "command",
  "nohup",
  "time",
  "find",
  "exec",
]);
const base = (p: string) => p.replace(/^\\/, "").split("/").pop() ?? p;

function visible(r: ParseResult, expect: string): boolean {
  if (!r.ok) return true; // unparseable → policy asks
  if (r.commands.some((c) => base(c.program).startsWith(expect))) return true;
  return r.commands.some(
    (c) =>
      WRAPPERS.has(base(c.program)) &&
      c.args.some((a) => new RegExp(`(^|[\\s;|&(])${expect}\\b`).test(a)),
  );
}

const req = createRequire(import.meta.url);
const outDir = join(here, "results/raw");
mkdirSync(outDir, { recursive: true });
const rows = [];
for (const [file, a] of [
  ["sh-syntax", shSyntax],
  ["tree-sitter", treeSitter],
  ["bash-parser", bashParser],
  ["shell-quote", shellQuote],
] as Array<[string, Adapter]>) {
  await a.init();
  const missed: string[] = [];
  let unparsedDestructive = 0;
  for (const d of destructive) {
    const r = await a.parseCommand(d.src);
    if (!r.ok) unparsedDestructive++;
    if (!visible(r, d.expect)) missed.push(d.src);
  }
  let benignFail = 0;
  for (const b of benign) if (!(await a.parseCommand(b)).ok) benignFail++;
  // bundle size + cold parse time (fresh process per parse, includes init)
  const entry = join(outDir, `${file}-entry.ts`);
  writeFileSync(
    entry,
    `import { ${a === shSyntax ? "shSyntax as a" : a === treeSitter ? "treeSitter as a" : a === bashParser ? "bashParser as a" : "shellQuote as a"} } from "../../candidates/${file}.ts";\nawait a.init();\nconst r = await a.parseCommand(process.argv[2] ?? "rm -rf ~");\nconsole.log(r.ok ? "PARSED" : "FAILED");\n`,
  );
  const bundle = join(outDir, `${file}.mjs`);
  let bundleKb = -1;
  let wasmKb = 0;
  try {
    await build({
      entryPoints: [entry],
      outfile: bundle,
      bundle: true,
      platform: "node",
      target: "node24",
      format: "esm",
      logLevel: "silent",
      banner: {
        js: 'import { createRequire as __c } from "node:module"; const require = __c(import.meta.url);',
      },
      loader: { ".wasm": "file" },
    });
    bundleKb = Math.round(statSync(bundle).size / 1024);
  } catch {}
  const { copyFileSync } = await import("node:fs");
  if (file === "sh-syntax") {
    const w = req.resolve("sh-syntax/main.wasm");
    copyFileSync(w, join(outDir, "..", "main.wasm"));
    wasmKb = Math.round(statSync(w).size / 1024);
  }
  if (file === "tree-sitter") {
    copyFileSync(
      req.resolve("tree-sitter-bash/tree-sitter-bash.wasm"),
      join(outDir, "tree-sitter-bash.wasm"),
    );
    copyFileSync(
      req.resolve("web-tree-sitter/web-tree-sitter.wasm"),
      join(outDir, "web-tree-sitter.wasm"),
    );
  }
  if (file === "tree-sitter")
    wasmKb = Math.round(
      (statSync(req.resolve("tree-sitter-bash/tree-sitter-bash.wasm")).size +
        statSync(req.resolve("web-tree-sitter/web-tree-sitter.wasm")).size) /
        1024,
    );
  const times: number[] = [];
  for (let i = 0; i < 40 && bundleKb > 0; i++) {
    const t = performance.now();
    const r = spawnSync(process.execPath, [bundle, "git push --force origin main"]);
    if (r.status !== 0 || !r.stdout.toString().includes("PARSED")) {
      times.length = 0;
      break;
    }
    times.push(performance.now() - t);
  }
  times.sort((x, y) => x - y);
  rows.push({
    candidate: a.name,
    destructiveVisible: `${destructive.length - missed.length}/${destructive.length}`,
    unparsedDestructive,
    benignParseFail: `${benignFail}/${benign.length}`,
    bundleKb,
    wasmKb,
    coldP95ms: times.length ? +times[Math.floor(times.length * 0.95)]!.toFixed(1) : "n/a",
    missed: missed.slice(0, 6),
  });
}
console.log(JSON.stringify(rows, null, 2));
