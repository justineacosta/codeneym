import { appendFileSync, closeSync, existsSync, openSync, readFileSync, unlinkSync } from "node:fs";
import type { Entry, MemoryStore } from "./types.ts";

// Append-only NDJSON + in-memory inverted index. Cross-process safety via an exclusive lock file.
function withLock<T>(file: string, fn: () => T): T {
  const lock = `${file}.lock`;
  for (let i = 0; ; i++) {
    try {
      closeSync(openSync(lock, "wx"));
      break;
    } catch {
      if (i > 2000) throw new Error("lock timeout");
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 2);
    }
  }
  try {
    return fn();
  } finally {
    unlinkSync(lock);
  }
}

export function openNdjsonStore(file: string): MemoryStore {
  let entries: Entry[] = [];
  let loadedBytes = -1;
  const load = () => {
    const text = existsSync(file) ? readFileSync(file, "utf8") : "";
    if (text.length === loadedBytes) return;
    loadedBytes = text.length;
    entries = text
      .split("\n")
      .filter(Boolean)
      .map((l) => JSON.parse(l) as Entry);
  };
  return {
    put: (e) => withLock(file, () => appendFileSync(file, `${JSON.stringify(e)}\n`)),
    search: (project, query, limit) => {
      load();
      const words = query.toLowerCase().split(/\s+/).filter(Boolean);
      return entries
        .filter((e) => e.project === project)
        .map((e) => ({
          id: e.id,
          text: e.text,
          score: -words.filter((w) => e.text.toLowerCase().includes(w)).length,
        }))
        .filter((r) => r.score < 0)
        .sort((a, b) => a.score - b.score)
        .slice(0, limit);
    },
    close: () => {},
  };
}
