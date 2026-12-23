// What a worker really changed, and bringing its files from a worktree into the main tree.

import { copyFileSync, lstatSync, mkdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { git } from "./git.ts";
import { relativeInside } from "./paths.ts";
import { changedBetween, committed, GONE, type TreeState, treeState } from "./tree.ts";

/** Everything but codeneym's own run files and Claude Code's worktrees. */
const keep = (f: string) => !f.startsWith(".codeneym/run/") && !f.startsWith(".claude/worktrees/");

/** The files as they are now (hashes only), or null when that can't be known. */
export function snapshot(cwd: string): TreeState | null {
  return treeState(cwd, keep);
}

/** Files that differ from an earlier state, committed or not; null when that can't be known. */
export function changedSince(cwd: string, from: TreeState): string[] | null {
  const now = snapshot(cwd);
  if (!now) return null;
  try {
    return changedBetween(cwd, from, now, keep);
  } catch {
    return null; // the old commit is gone
  }
}

function isAncestor(cwd: string, a: string, b: string): boolean {
  try {
    git(cwd, ["merge-base", "--is-ancestor", a, b]);
    return true;
  } catch {
    return false;
  }
}

/**
 * The commit a worker's own changes start from: where its worktree was created or, if it has taken in newer
 * commits of the main tree since, the last one of those.
 */
export function worktreeBase(root: string, wt: string): string {
  const head = git(wt, ["rev-parse", "HEAD"]).trim();
  const candidates: string[] = [];
  try {
    const created = git(wt, ["log", "--walk-reflogs", "--format=%H", "HEAD"]).trim().split("\n").at(-1);
    if (created && isAncestor(wt, created, head)) candidates.push(created);
  } catch {
    // no reflog
  }
  try {
    candidates.push(git(wt, ["merge-base", head, git(root, ["rev-parse", "HEAD"]).trim()]).trim());
  } catch {
    // unrelated histories
  }
  const [a, b] = candidates;
  if (!a) return head;
  return b && isAncestor(wt, a, b) ? b : a;
}

const OTHER = "?";

/** Blob hash per file; GONE when it doesn't exist, OTHER when it isn't a regular file. */
function hashes(cwd: string, files: readonly string[]): Map<string, string> {
  const out = new Map<string, string>();
  const regular: string[] = [];
  for (const f of files) {
    const st = lstatSync(join(cwd, f), { throwIfNoEntry: false });
    if (st?.isFile()) regular.push(f);
    else out.set(f, st ? OTHER : GONE);
  }
  if (regular.length) {
    const lines = git(cwd, ["hash-object", "--stdin-paths"], { input: `${regular.join("\n")}\n` })
      .trim()
      .split("\n");
    regular.forEach((f, i) => {
      out.set(f, lines[i]!);
    });
  }
  return out;
}

export interface Brought {
  copied: string[];
  deleted: string[];
  /** Files that can't be brought over without losing something. If there are any, nothing was written. */
  conflicts: string[];
}

/**
 * Copy files from a worktree to the main tree, byte for byte, or delete them there. A file is only replaced
 * while the main tree still has it as it was in `base`; anything else is a conflict, and then nothing is written.
 */
export function bringFiles(root: string, wt: string, base: string, files: readonly string[]): Brought {
  const [before, ours, theirs] = [committed(root, base, files), hashes(root, files), hashes(wt, files)];
  const todo = files.filter((f) => ours.get(f) !== theirs.get(f) || theirs.get(f) === OTHER);
  const conflicts = todo.filter(
    (f) =>
      ours.get(f) !== before.get(f) ||
      theirs.get(f) === OTHER ||
      relativeInside(root, join(root, f)) === null,
  );
  if (conflicts.length) return { copied: [], deleted: [], conflicts };
  const deleted = todo.filter((f) => theirs.get(f) === GONE);
  const copied = todo.filter((f) => theirs.get(f) !== GONE);
  for (const f of deleted) rmSync(join(root, f));
  for (const f of copied) {
    mkdirSync(dirname(join(root, f)), { recursive: true });
    copyFileSync(join(wt, f), join(root, f));
  }
  return { copied, deleted, conflicts };
}
