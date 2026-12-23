// What the project's files looked like at one moment, to notice edits that no edit tool made
// (cat > file, sed -i, scripts). Only hashes are kept, never content. Read-only: git's index and
// object store stay as they are.

import { lstatSync } from "node:fs";
import { join } from "node:path";
import { git } from "./git.ts";
import { isBrowserOutput } from "./paths.ts";

export interface TreeState {
  head: string | null;
  /** Files that differ from HEAD: blob hash, or "-" when deleted. */
  dirty: Record<string, string>;
}

const MAX_FILES = 1000;
const MAX_HASHED = 20 * 1024 * 1024;
export const GONE = "-";
const list = (out: string) => out.split("\0").filter(Boolean);

/** Commit and changed paths from `git status --porcelain=v2 --branch -z`. */
function readStatus(cwd: string): { head: string | null; files: string[] } {
  const flags = ["--porcelain=v2", "--branch", "-z", "--no-renames", "--untracked-files=all"];
  let head: string | null = null;
  const files: string[] = [];
  for (const e of list(git(cwd, ["--no-optional-locks", "status", ...flags]))) {
    const oid = /^# branch\.oid ([0-9a-f]+)$/.exec(e)?.[1];
    if (oid) head = oid;
    // `? path`, `1 <7 fields> path` or, in a merge conflict, `u <9 fields> path`.
    const path = /^(?:\? |1 (?:\S+ ){7}|u (?:\S+ ){9})([\s\S]+)$/.exec(e)?.[1];
    if (path) files.push(path);
  }
  return { head, files };
}

/** The current state of the repository whose root is `cwd`, or null when it can't be known (no repository, git missing, too many files). */
export function treeState(cwd: string, keep: (file: string) => boolean): TreeState | null {
  try {
    const { head, files: all } = readStatus(cwd);
    const files = all.filter((f) => !f.endsWith("/") && !/[\r\n]/.test(f) && !isBrowserOutput(f) && keep(f));
    if (files.length > MAX_FILES) return null;
    const dirty: Record<string, string> = {};
    const toHash: string[] = [];
    for (const f of files) {
      const st = lstatSync(join(cwd, f), { throwIfNoEntry: false });
      if (!st) dirty[f] = GONE;
      else if (st.isFile() && st.size <= MAX_HASHED) toHash.push(f);
      else if (!st.isDirectory()) dirty[f] = `${st.size}:${st.mtimeMs}`;
    }
    if (toHash.length) {
      const input = `${toHash.join("\n")}\n`;
      const hashes = git(cwd, ["hash-object", "--stdin-paths"], { input }).trim().split("\n");
      if (hashes.length !== toHash.length) return null;
      toHash.forEach((f, i) => {
        dirty[f] = hashes[i]!;
      });
    }
    return { head, dirty };
  } catch {
    return null;
  }
}

/** Blob hashes of files as committed in `head`; "-" for files it doesn't have. */
export function committed(cwd: string, head: string | null, files: readonly string[]): Map<string, string> {
  const out = new Map(files.map((f) => [f, GONE]));
  if (!head || files.length === 0) return out;
  const input = `${files.map((f) => `${head}:${f}`).join("\n")}\n`;
  const lines = git(cwd, ["cat-file", "--batch-check"], { input }).trim().split("\n");
  files.forEach((f, i) => {
    const m = /^([0-9a-f]{40,64}) blob /.exec(lines[i] ?? "");
    if (m) out.set(f, m[1]!);
  });
  return out;
}

/** Files whose content differs between two states. Committing or staging a file isn't a change. */
export function changedBetween(
  cwd: string,
  a: TreeState,
  b: TreeState,
  keep: (file: string) => boolean,
): string[] {
  const moved =
    a.head && b.head && a.head !== b.head
      ? list(git(cwd, ["diff", "--name-only", "--no-renames", "-z", a.head, b.head])).filter(
          (f) => !/[\r\n]/.test(f) && keep(f),
        )
      : [];
  const files = [...new Set([...Object.keys(a.dirty), ...Object.keys(b.dirty), ...moved])].filter(
    (f) => a.head !== b.head || a.dirty[f] !== b.dirty[f],
  );
  const missing = (s: TreeState) =>
    committed(
      cwd,
      s.head,
      files.filter((f) => !(f in s.dirty)),
    );
  const [ca, cb] = [missing(a), missing(b)];
  return files.filter((f) => (a.dirty[f] ?? ca.get(f)) !== (b.dirty[f] ?? cb.get(f))).sort();
}
