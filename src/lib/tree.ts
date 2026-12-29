// What the project's files looked like at one moment, to notice edits that no edit tool made
// (cat > file, sed -i, scripts), and what a file is worth comparing by: its content, whether it can be executed,
// and where a symlink points. Only hashes are kept, never content. Read-only: git's index and object store
// stay as they are.

import { lstatSync, readlinkSync } from "node:fs";
import { join } from "node:path";
import { git } from "./git.ts";
import { isBrowserOutput, toPosix } from "./paths.ts";

export interface TreeState {
  head: string | null;
  /** Files that differ from HEAD: their value (`valuesAt`), or "-" when deleted. */
  dirty: Record<string, string>;
  /** The values say more than the content. States from before 0.4.0-rc.4 don't have this. */
  modes?: true;
}

const MAX_FILES = 1000;
const MAX_HASHED = 20 * 1024 * 1024;
export const GONE = "-";
/** Neither a file nor a symlink, such as a folder. */
export const OTHER = "?";
const WINDOWS = process.platform === "win32";
const list = (out: string) => out.split("\0").filter(Boolean);

/** What git's file mode adds to the hash. */
export const suffix = (mode: string | undefined) => (mode === "100755" ? "x" : mode === "120000" ? "l" : "");
/** The value without what the mode added. */
const content = (value: string | undefined) => value?.replace(/[xl]$/, "");

/** Commit and changed paths, with git's mode of each tracked one, from `git status --porcelain=v2 --branch -z`. */
function readStatus(cwd: string): { head: string | null; files: Map<string, string | null> } {
  const flags = ["--porcelain=v2", "--branch", "-z", "--no-renames", "--untracked-files=all"];
  let head: string | null = null;
  const files = new Map<string, string | null>();
  for (const e of list(git(cwd, ["--no-optional-locks", "status", ...flags]))) {
    const oid = /^# branch\.oid ([0-9a-f]+)$/.exec(e)?.[1];
    if (oid) head = oid;
    // `? path`, `1 <7 fields> path` or, in a merge conflict, `u <9 fields> path`. The mode in the working
    // tree is the fifth field, or the sixth in a conflict.
    const m =
      /^\? ()([\s\S]+)$/.exec(e) ??
      /^1 (?:\S+ ){4}(\S+) (?:\S+ ){2}([\s\S]+)$/.exec(e) ??
      /^u (?:\S+ ){5}(\S+) (?:\S+ ){3}([\s\S]+)$/.exec(e);
    if (m) files.set(m[2]!, m[1] || null);
  }
  return { head, files };
}

/**
 * The value of each file as it is on disk: the hash git gives its content, then `x` if it can be executed or `l`
 * for a symlink (the hash is of its target). `modes` has git's mode of tracked files. Windows has no executable
 * bit on disk, so there git's index decides.
 */
export function valuesAt(
  cwd: string,
  files: readonly string[],
  modes: ReadonlyMap<string, string | null>,
): Record<string, string> {
  const out: Record<string, string> = {};
  const regular: string[] = [];
  const bits: string[] = [];
  let filemode: boolean | undefined;
  const trusted = () => {
    filemode ??= !/^false$/m.test(
      git(cwd, ["config", "--type=bool", "--default=true", "--get", "core.filemode"]),
    );
    return filemode;
  };
  for (const f of files) {
    const st = lstatSync(join(cwd, f), { throwIfNoEntry: false });
    if (!st) out[f] = GONE;
    else if (st.isSymbolicLink()) {
      const target = readlinkSync(join(cwd, f));
      const input = WINDOWS ? toPosix(target) : target;
      out[f] = `${git(cwd, ["hash-object", "--stdin"], { input }).trim()}l`;
    } else if (st.isFile()) {
      const known = suffix(modes.get(f) ?? undefined);
      const onDisk = (st.mode & 0o100) !== 0 ? "x" : "";
      const differs = !WINDOWS && known !== "l" && onDisk !== known;
      regular.push(f);
      bits.push(differs && trusted() ? onDisk : known);
    } else out[f] = OTHER;
  }
  if (regular.length) {
    const input = `${regular.join("\n")}\n`;
    const hashes = git(cwd, ["hash-object", "--stdin-paths"], { input }).trim().split("\n");
    if (hashes.length !== regular.length) throw new Error("git hash-object: unexpected answer");
    regular.forEach((f, i) => {
      out[f] = hashes[i]! + bits[i]!;
    });
  }
  return out;
}

/** The current state of the repository whose root is `cwd`, or null when it can't be known (no repository, git missing, too many files). */
export function treeState(cwd: string, keep: (file: string) => boolean): TreeState | null {
  try {
    const { head, files: all } = readStatus(cwd);
    const files = [...all.keys()].filter(
      (f) => !f.endsWith("/") && !/[\r\n]/.test(f) && !isBrowserOutput(f) && keep(f),
    );
    if (files.length > MAX_FILES) return null;
    const dirty: Record<string, string> = {};
    const small = files.filter((f) => {
      const st = lstatSync(join(cwd, f), { throwIfNoEntry: false });
      if (!st?.isFile() || st.size <= MAX_HASHED) return true;
      dirty[f] = `${st.size}:${st.mtimeMs}`;
      return false;
    });
    for (const [f, value] of Object.entries(valuesAt(cwd, small, all))) if (value !== OTHER) dirty[f] = value;
    return { head, dirty, modes: true };
  } catch {
    return null;
  }
}

/** Longest list of paths given to one git command; Windows allows about 32,000 characters. */
const MAX_ARGS = 20_000;

/** The value of files as committed in `head`; "-" for files it doesn't have. */
export function committed(cwd: string, head: string | null, files: readonly string[]): Map<string, string> {
  const out = new Map(files.map((f) => [f, GONE]));
  if (!head) return out;
  for (let i = 0; i < files.length; ) {
    const some: string[] = [];
    for (let size = 0; i < files.length && (size === 0 || size + files[i]!.length < MAX_ARGS); i++) {
      some.push(files[i]!);
      size += files[i]!.length + 3;
    }
    for (const line of list(git(cwd, ["ls-tree", "-z", "--full-tree", head, "--", ...some]))) {
      const m = /^(\d{6}) blob ([0-9a-f]{40,64})\t([\s\S]+)$/.exec(line);
      if (m) out.set(m[3]!, m[2]! + suffix(m[1]));
    }
  }
  return out;
}

/**
 * Files that differ between two states. Committing or staging a file isn't a change. Without `modes`, or when one
 * of the states doesn't know them, only the content counts.
 */
export function changedBetween(
  cwd: string,
  a: TreeState,
  b: TreeState,
  keep: (file: string) => boolean,
  modes = true,
): string[] {
  const value = modes && a.modes && b.modes ? (v: string | undefined) => v : content;
  const moved =
    a.head && b.head && a.head !== b.head
      ? list(git(cwd, ["diff", "--name-only", "--no-renames", "-z", a.head, b.head])).filter(
          (f) => !/[\r\n]/.test(f) && keep(f),
        )
      : [];
  const files = [...new Set([...Object.keys(a.dirty), ...Object.keys(b.dirty), ...moved])].filter(
    (f) => a.head !== b.head || value(a.dirty[f]) !== value(b.dirty[f]),
  );
  const missing = (s: TreeState) =>
    committed(
      cwd,
      s.head,
      files.filter((f) => !(f in s.dirty)),
    );
  const [ca, cb] = [missing(a), missing(b)];
  return files.filter((f) => value(a.dirty[f] ?? ca.get(f)) !== value(b.dirty[f] ?? cb.get(f))).sort();
}
