// What a worker really changed, and bringing its files from a worktree into the main tree.

import {
  chmodSync,
  constants,
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  rmSync,
  statSync,
} from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { CnError } from "./errors.ts";
import { asListed, type Files, filesAt } from "./fingerprint.ts";
import { git } from "./git.ts";
import { realPlace, samePlace } from "./paths.ts";
import { changedBetween, committed, GONE, OTHER, suffix, type TreeState, treeState } from "./tree.ts";

/** Everything but codeneym's own run files and Claude Code's worktrees. */
const keep = (f: string) => !f.startsWith(".codeneym/run/") && !f.startsWith(".claude/worktrees/");

/** The files as they are now (hashes only), or null when that can't be known. */
export function snapshot(cwd: string): TreeState | null {
  return treeState(cwd, keep);
}

/** A checkout of that commit without any change, to compare with. */
export function sinceCommit(head: string): TreeState {
  return { head, dirty: {}, modes: true };
}

/** Files that differ from an earlier state, committed or not; null when that can't be known. */
export function changedSince(cwd: string, from: TreeState, now = snapshot(cwd)): string[] | null {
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

/** The repository's worktrees other than `root`, as git lists them. A folder in it may be gone. */
export function worktrees(root: string): string[] {
  return git(root, ["worktree", "list", "--porcelain"])
    .split(/\r?\n/)
    .filter((l) => l.startsWith("worktree "))
    .map((l) => l.slice("worktree ".length))
    .filter((x) => !samePlace(x, root));
}

/**
 * Untracked folders that are repositories of their own, such as a clone or fresh scaffolding, each with a `/` at its end:
 * git lists nothing of what is in them. Not the worktrees of this repository.
 */
export function nestedRepos(root: string): string[] {
  const folders = git(root, ["ls-files", "--others", "--exclude-standard", "-z"])
    .split("\0")
    .filter((f) => f.endsWith("/") && !f.startsWith(".claude/worktrees/"));
  if (!folders.length) return [];
  const own = worktrees(root);
  return folders.filter((f) => !own.some((x) => samePlace(x, join(root, f))));
}

/** Is this folder a worktree of the repository other than its main one? */
export function isWorktree(root: string, dir: string): boolean {
  const want = resolve(root, dir);
  return worktrees(root).some((x) => samePlace(x, want));
}

/** The worktree a result came from, or null when it is gone or git no longer has it. */
export function liveWorktree(root: string, dir: string | null | undefined): string | null {
  if (!dir) return null;
  const wt = resolve(root, dir);
  // Without its own .git, git would answer for whatever repository the folder is in.
  return existsSync(join(wt, ".git")) && isWorktree(root, wt) ? wt : null;
}

/** The commit a worktree was created from, as far as its history still has it. */
function createdFrom(wt: string): string | null {
  try {
    const created = git(wt, ["log", "--walk-reflogs", "--format=%H", "HEAD"]).trim().split("\n").at(-1);
    return created && isAncestor(wt, created, "HEAD") ? created : null;
  } catch {
    return null; // no reflog
  }
}

/**
 * The commit a worker's own changes start from: where its worktree was created or, if it has taken in newer
 * commits of the main tree since, the last one of those. Once its branch is merged, that is its own last commit.
 */
export function worktreeBase(root: string, wt: string): string {
  const head = git(wt, ["rev-parse", "HEAD"]).trim();
  const created = createdFrom(wt);
  const candidates = created ? [created] : [];
  try {
    candidates.push(git(wt, ["merge-base", head, git(root, ["rev-parse", "HEAD"]).trim()]).trim());
  } catch {
    // unrelated histories
  }
  const [a, b] = candidates;
  if (!a) return head;
  return b && isAncestor(wt, a, b) ? b : a;
}

/** What a worker did, by file: before, and when it was looked at (`valuesAt`). */
export interface Work {
  before: Files;
  after: Files;
}

/** Did this reflog entry bring commits from elsewhere, and not make one? */
const arrived = (entry: string) =>
  /^(?:merge|pull|rebase|reset|checkout|clone|branch)\b/.test(entry) &&
  !/^[^:]*\((?:pick|reword|edit|squash|fixup|continue)\)/.test(entry);

/**
 * The files that commits made in this worktree touched, with their value before the first of them. Not what merges
 * brought, nor commits of the main tree that its branch was moved on to.
 */
function ownCommits(wt: string): Files {
  const out: Files = {};
  const created = createdFrom(wt);
  if (!created) return out;
  const made = new Set(
    git(wt, ["log", "--walk-reflogs", "--format=%H %gs", "HEAD"])
      .split("\n")
      .filter((l) => !arrived(l.slice(l.indexOf(" ") + 1)))
      .map((l) => l.split(" ")[0]!),
  );
  const flags = ["--first-parent", "--no-merges", "--reverse", "--raw", "--no-renames", "--no-abbrev", "-z"];
  const parts = git(wt, ["log", ...flags, "--format=commit %H", `${created}..HEAD`]).split("\0");
  let mine = false;
  for (let i = 0; i < parts.length; i++) {
    const commit = /^\s*commit ([0-9a-f]{40,64})/.exec(parts[i]!);
    if (commit) mine = made.has(commit[1]!);
    const change = /:(\d{6}) \d{6} ([0-9a-f]{40,64}) [0-9a-f]{40,64} [A-Z]\d*$/.exec(parts[i]!);
    if (!change) continue;
    const file = parts[++i]!;
    if (mine && !Object.hasOwn(out, file) && keep(file) && !/[\r\n]/.test(file))
      out[file] = change[1] === "000000" ? GONE : change[2]! + suffix(change[1]);
  }
  return out;
}

/** Those of these names that are files here which git ignores, however they are spelled. */
function namedIgnored(wt: string, names: readonly string[]): string[] {
  const files = asListed(wt, names).filter((f) => {
    if (!f || /[*?\r\n]/.test(f) || !keep(f)) return false;
    const st = lstatSync(join(wt, f), { throwIfNoEntry: false });
    return st?.isFile() || st?.isSymbolicLink() || false;
  });
  return ignoredFiles(wt, null, files);
}

/**
 * What the worker changed in its worktree; null when that can't be known. What it only took in from the main tree
 * isn't its work: the comparison is with the last commit both have. Once its branch is merged, that is its own last
 * commit, and the commits made here say what it did. `named`: files that count although git ignores them, unless the
 * main tree has the same. No commit has those, so before they were gone.
 */
export function collectWork(root: string, wt: string, named: readonly string[]): Work | null {
  const base = worktreeBase(root, wt);
  const recent = changedSince(wt, sinceCommit(base));
  if (!recent) return null;
  const earlier = base === git(wt, ["rev-parse", "HEAD"]).trim() ? ownCommits(wt) : {};
  const tracked = [...new Set([...recent, ...Object.keys(earlier)])];
  const ignored = namedIgnored(wt, named).filter((f) => !tracked.includes(f));
  const files = [...tracked, ...ignored];
  const [after, here] = [filesAt(wt, files), filesAt(root, ignored)];
  if (!after || !here) return null;
  const before = { ...Object.fromEntries(committed(wt, base, files)), ...earlier };
  const changed = files.filter((f) => before[f] !== after[f] && here[f] !== after[f]).sort();
  const only = (of: Files): Files => Object.fromEntries(changed.map((f) => [f, of[f]!]));
  return { before: only(before), after: only(after) };
}

/** Those of these files that git ignores, here or in the worktree. */
export function ignoredFiles(root: string, wt: string | null, files: readonly string[]): string[] {
  const out = new Set<string>();
  for (const cwd of files.length ? [root, ...(wt ? [wt] : [])] : [])
    try {
      const input = files.join("\0");
      for (const f of git(cwd, ["check-ignore", "-z", "--stdin"], { input }).split("\0")) out.add(f);
    } catch {
      // none of them
    }
  return files.filter((f) => out.has(f));
}

/** Which file is this, and when was it written? Null when there is none. */
function stamp(path: string): string | null {
  const st = lstatSync(path, { throwIfNoEntry: false });
  return st ? `${st.ino}:${st.size}:${st.mtimeMs}` : null;
}

export interface Bringing {
  copy: string[];
  remove: string[];
  /** Files that can't be brought over without losing something. */
  conflicts: string[];
  /** Those of them that only git's index can make executable here (Windows). */
  executables: string[];
  /** The main tree's files as they were when they were compared. */
  stamps: Map<string, string | null>;
}

/**
 * What has to be copied from a worktree to the main tree, or deleted there. A file is only replaced while the main
 * tree has exactly the version from `before`, which is in a commit; anything else is a conflict.
 */
export function planBringing(root: string, wt: string, files: readonly string[], before: Files): Bringing {
  const stamps = new Map(files.map((f) => [f, stamp(join(root, f))]));
  const [ours, theirs] = [filesAt(root, files), filesAt(wt, files)];
  if (!ours || !theirs) throw new CnError("CN_GIT_FAILED", "cannot read the files to bring over");
  const place = realPlace(root);
  const todo = files.filter((f) => ours[f] !== theirs[f] || theirs[f] === OTHER);
  const executables =
    process.platform === "win32"
      ? todo.filter((f) => theirs[f]!.endsWith("x") && !ours[f]!.endsWith("x"))
      : [];
  const conflicts = todo.filter(
    (f) =>
      ours[f] !== before[f] ||
      theirs[f] === OTHER ||
      // A symlink isn't copied: it could point anywhere. Nor is anything written through one.
      theirs[f]!.endsWith("l") ||
      ours[f]!.endsWith("l") ||
      relative(join(place, f), realPlace(join(root, f))) !== "" ||
      executables.includes(f),
  );
  return {
    copy: todo.filter((f) => theirs[f] !== GONE),
    remove: todo.filter((f) => theirs[f] === GONE),
    conflicts,
    executables,
    stamps,
  };
}

/**
 * Byte for byte. `done` gets each file once it is there or gone, so that it is right when this throws; `writing` is
 * then the file that may be there in part.
 */
export function bring(
  root: string,
  wt: string,
  plan: Bringing,
  done: { copied: string[]; deleted: string[]; writing?: string },
): void {
  // Somebody may write a file after it was compared, while others are copied.
  const target = (f: string) => {
    const path = join(root, f);
    if (stamp(path) !== plan.stamps.get(f)) throw new Error(`${f} changed in the main tree just now`);
    return path;
  };
  for (const f of plan.remove) {
    rmSync(target(f));
    done.deleted.push(f);
  }
  for (const f of plan.copy) {
    mkdirSync(dirname(join(root, f)), { recursive: true });
    const path = target(f);
    done.writing = f;
    copyFileSync(join(wt, f), path, plan.stamps.get(f) === null ? constants.COPYFILE_EXCL : 0);
    // Copying onto a file that exists keeps that file's mode.
    if (process.platform !== "win32") chmodSync(path, statSync(join(wt, f)).mode & 0o777);
    done.copied.push(f);
    delete done.writing;
  }
}
