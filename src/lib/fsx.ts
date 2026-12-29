// Small file-system helpers: atomic JSON writes and a lock file with stale-lock recovery
// (HOOKS_AUTOMATION_AND_MCP_DESIGN §4.3). Synchronous on purpose: hooks are short-lived.

import {
  closeSync,
  mkdirSync,
  openSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname } from "node:path";

function sleepSync(ms: number): void {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

export function readJson<T = unknown>(path: string): T | undefined {
  try {
    return JSON.parse(readFileSync(path, "utf8")) as T;
  } catch {
    return undefined;
  }
}

export type Stored<T> = { state: "missing" } | { state: "ok"; value: T } | { state: "broken" };

/** Like readJson, but tells a file that isn't there from one that can't be read or isn't what it should be. */
export function readStored<T>(path: string, valid: (v: unknown) => v is T): Stored<T> {
  // On Windows, reading a file while another process replaces it fails for a moment; retry briefly.
  for (let attempt = 0; ; attempt++) {
    try {
      const value: unknown = JSON.parse(readFileSync(path, "utf8"));
      return valid(value) ? { state: "ok", value } : { state: "broken" };
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code;
      if (code === "ENOENT" || code === "ENOTDIR") return { state: "missing" };
      if (attempt >= 20 || (code !== "EPERM" && code !== "EACCES" && code !== "EBUSY"))
        return { state: "broken" };
      sleepSync(10);
    }
  }
}

export function writeFileAtomic(path: string, data: string): void {
  mkdirSync(dirname(path), { recursive: true });
  const tmp = `${path}.${process.pid}.${Math.floor(Math.random() * 1e9)}.tmp`;
  writeFileSync(tmp, data, "utf8");
  // On Windows, rename over a file another process has open (a concurrent reader) fails with
  // EPERM/EACCES/EBUSY for a moment; retry briefly.
  for (let attempt = 0; ; attempt++) {
    try {
      renameSync(tmp, path);
      return;
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code;
      if (attempt < 20 && (code === "EPERM" || code === "EACCES" || code === "EBUSY")) {
        sleepSync(10);
        continue;
      }
      rmSync(tmp, { force: true });
      throw err;
    }
  }
}

export function writeJsonAtomic(path: string, value: unknown): void {
  writeFileAtomic(path, `${JSON.stringify(value, null, 2)}\n`);
}

const STALE_LOCK_MS = 30_000;

/**
 * Run `fn` while holding `<path>.lock`. Hooks for one event run in parallel, so ledger
 * read-modify-write cycles take this lock. A lock older than 30 s is treated as stale.
 * Throws after `timeoutMs` without the lock.
 */
export function withLock<T>(path: string, fn: () => T, timeoutMs = 4000): T {
  const lock = `${path}.lock`;
  mkdirSync(dirname(lock), { recursive: true });
  const start = Date.now();
  for (;;) {
    try {
      const fd = openSync(lock, "wx");
      closeSync(fd);
      break;
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code;
      // On Windows, creating the lock while another process is deleting it fails with EPERM/EACCES
      // (delete pending), not EEXIST. That is contention: retry, and report the real error if it persists.
      if (code === "EPERM" || code === "EACCES") {
        if (Date.now() - start > timeoutMs) throw err;
        sleepSync(15);
        continue;
      }
      if (code !== "EEXIST") throw err;
      try {
        if (Date.now() - statSync(lock).mtimeMs > STALE_LOCK_MS) {
          rmSync(lock, { force: true });
          continue;
        }
      } catch {
        continue; // lock vanished between open and stat
      }
      if (Date.now() - start > timeoutMs) throw new Error("CN_LEDGER_LOCKED");
      sleepSync(15);
    }
  }
  try {
    return fn();
  } finally {
    rmSync(lock, { force: true });
  }
}
