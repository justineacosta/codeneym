import { spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openNdjsonStore } from "./ndjson-store.ts";
import { openSqliteStore } from "./sqlite-store.ts";
import type { MemoryStore } from "./types.ts";

const WORDS =
  "auth cache retry parser invoice tenant webhook migration queue token schema rollout billing export import index".split(
    " ",
  );
const rnd = (n: number) => Math.floor(Math.random() * n);
const sentence = () => Array.from({ length: 12 }, () => WORDS[rnd(WORDS.length)]).join(" ");
const pct = (xs: number[], p: number) =>
  xs.sort((a, b) => a - b)[Math.floor((p / 100) * (xs.length - 1))] ?? 0;

if (process.argv[2] === "--writer") {
  const [, , , kind, file, tag] = process.argv;
  const store = kind === "sqlite" ? openSqliteStore(file!) : openNdjsonStore(file!);
  const end = Date.now() + 5000;
  let i = 0;
  while (Date.now() < end)
    store.put({
      id: `${tag}-${i++}`,
      project: "p",
      kind: "fact",
      text: sentence(),
      ts: Date.now(),
    });
  store.close();
  console.log(i);
  process.exit(0);
}

async function concurrent(kind: string, file: string): Promise<{ written: number; found: number }> {
  const run = (tag: string) =>
    new Promise<number>((res) => {
      const c = spawn(process.execPath, [import.meta.filename, "--writer", kind, file, tag]);
      let out = "";
      c.stdout.on("data", (d) => (out += d));
      c.on("close", () => res(Number(out.trim())));
    });
  const [a, b] = await Promise.all([run("A"), run("B")]);
  const store = kind === "sqlite" ? openSqliteStore(file) : openNdjsonStore(file);
  const found = store.search("p", WORDS.join(" "), 1_000_000).length;
  store.close();
  return { written: a + b, found };
}

const dir = mkdtempSync(join(tmpdir(), "cn-s4-"));
const rows = [];
for (const [kind, open] of [
  ["sqlite", openSqliteStore],
  ["ndjson", openNdjsonStore],
] as const) {
  const store: MemoryStore = open(join(dir, `${kind}.db`));
  const t0 = performance.now();
  for (let i = 0; i < 10_000; i++)
    store.put({
      id: `e${i}`,
      project: i % 10 === 0 ? "q" : "p",
      kind: "fact",
      text: sentence(),
      ts: i,
    });
  const insertMs = performance.now() - t0;
  const times: number[] = [];
  for (let i = 0; i < 200; i++) {
    const t = performance.now();
    store.search("p", `${WORDS[rnd(WORDS.length)]} ${WORDS[rnd(WORDS.length)]}`, 10);
    times.push(performance.now() - t);
  }
  store.close();
  const conc = await concurrent(kind, join(dir, `${kind}-conc.db`));
  rows.push({
    kind,
    node: process.version,
    os: process.platform,
    insert10kMs: Math.round(insertMs),
    searchP95Ms: +pct(times, 95).toFixed(2),
    concurrentWritten: conc.written,
    concurrentFound: conc.found,
    lost: conc.written - conc.found,
  });
}
console.log(JSON.stringify(rows, null, 2));
