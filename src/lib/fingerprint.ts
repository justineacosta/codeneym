// What a task's files are at one moment, as one value per file (`valuesAt` in tree.ts). Two checkouts with the same
// files give the same fingerprint, committed or not.

import { createHash } from "node:crypto";
import { lstatSync } from "node:fs";
import { join } from "node:path";
import { filteredDiff, git, rangeDiff } from "./git.ts";
import { ownedContent } from "./patch-id.ts";
import { normalisePath, scopeViolations } from "./task.ts";
import { GONE, valuesAt } from "./tree.ts";

/** Path → value, or "-" for a file that is gone. */
export type Files = Record<string, string>;
export type Print =
  { files: Files } | { files: null; why: "none owned" | "too many" | "only ignored" | "git failed" };

/** Most files whose values a run keeps for one task. */
export const MAX_PRINT = 2000;

/** Every file git knows or could add, with its mode in the index. */
function listed(cwd: string): Map<string, string | null> {
  const out = new Map<string, string | null>();
  const lines = (args: string[]) => git(cwd, ["ls-files", "-z", ...args]).split("\0");
  for (const f of lines(["--others", "--exclude-standard"])) if (f && !f.endsWith("/")) out.set(f, null);
  for (const line of lines(["--stage"])) {
    const m = /^(\d{6}) [0-9a-f]+ \d\t([\s\S]+)$/.exec(line);
    if (m && m[1] !== "160000") out.set(m[2]!, m[1]!);
  }
  for (const f of out.keys()) if (/[\r\n]/.test(f)) out.delete(f);
  return out;
}

const sorted = (f: Files): Files =>
  Object.fromEntries(Object.entries(f).sort(([a], [b]) => (a < b ? -1 : 1)));

/** What to look up: the files a task owns, exactly these, or both. */
export type Ask = { owned: readonly string[]; files?: readonly string[] } | { files: readonly string[] };

/** What two spellings of one file have in common: on Windows, case doesn't count. */
export const inLowerCase = (f: string) => (process.platform === "win32" ? f.toLowerCase() : f);

/** Files that git ignores, but that a task names one by one: they exist, and `files` doesn't have them. */
function named(cwd: string, owned: readonly string[], files: readonly string[]): string[] {
  const have = new Set(files.map(inLowerCase));
  return [...new Set(owned.map(normalisePath))].filter((f) => {
    if (!f || /[*?\r\n]/.test(f) || have.has(inLowerCase(f))) return false;
    const st = lstatSync(join(cwd, f), { throwIfNoEntry: false });
    return st?.isFile() || st?.isSymbolicLink() || false;
  });
}

/** Do a task's folders and globs match files that git ignores? True when that can't be told. */
function ownsIgnored(cwd: string, owned: readonly string[]): boolean {
  const folders = owned.map((o) => normalisePath(o).replace(/[^/]*[*?].*$/, "") || ".");
  const args = ["ls-files", "--others", "--ignored", "--exclude-standard", "-z", "--", ...folders];
  try {
    const files = git(cwd, args, { env: { GIT_LITERAL_PATHSPECS: "1" } })
      .split("\0")
      .filter((f) => f && !f.startsWith(".codeneym/") && !f.startsWith(".claude/worktrees/"));
    return scopeViolations(files, owned).length < files.length;
  } catch {
    return true;
  }
}

/**
 * The fingerprints of several tasks, with one look at the files. `limit` holds for each of them. With `ignored`, a
 * file that git ignores counts if a task names it; `unlisted` has those. A task that owns nothing but other
 * ignored files has no fingerprint then.
 */
export function lookUp(
  cwd: string,
  asks: Record<string, Ask>,
  limit: number,
  ignored: boolean,
): { prints: Record<string, Print>; unlisted: Set<string> } {
  const prints: Record<string, Print> = {};
  const unlisted = new Set<string>();
  try {
    const modes = listed(cwd);
    const all = [...modes.keys()];
    const mine: Record<string, readonly string[]> = {};
    for (const [id, ask] of Object.entries(asks)) {
      let files: readonly string[];
      if (!("owned" in ask)) files = ask.files;
      else if (!ask.owned.length) {
        prints[id] = { files: null, why: "none owned" };
        continue;
      } else {
        const others = new Set(scopeViolations(all, ask.owned));
        files = all.filter((f) => !others.has(f));
        if (ignored) files = [...files, ...named(cwd, ask.owned, files)];
        if (ask.files) files = [...new Set([...files, ...ask.files])];
        if (ignored && !files.length && ownsIgnored(cwd, ask.owned)) {
          prints[id] = { files: null, why: "only ignored" };
          continue;
        }
      }
      if (files.length > limit) prints[id] = { files: null, why: "too many" };
      else mine[id] = files;
    }
    const values = valuesAt(cwd, [...new Set(Object.values(mine).flat())], modes);
    for (const [f, value] of Object.entries(values)) if (!modes.has(f) && value !== GONE) unlisted.add(f);
    for (const [id, files] of Object.entries(mine))
      prints[id] = { files: sorted(Object.fromEntries(files.map((f) => [f, values[f]!]))) };
  } catch {
    for (const id of Object.keys(asks)) prints[id] ??= { files: null, why: "git failed" };
  }
  return { prints, unlisted };
}

/** The fingerprints of several tasks: the files they own that git knows or could add. */
export function fingerprints(
  cwd: string,
  tasks: Record<string, readonly string[]>,
  limit = MAX_PRINT,
): Record<string, Print> {
  const asks = Object.fromEntries(Object.entries(tasks).map(([id, owned]) => [id, { owned }]));
  return lookUp(cwd, asks, limit, false).prints;
}

export function fingerprint(cwd: string, owned: readonly string[], limit = MAX_PRINT): Print {
  return fingerprints(cwd, { it: owned }, limit).it!;
}

/** What a VERIFIED record keeps of a task's files. */
export function recordable(cwd: string, ask: Ask): Print {
  return lookUp(cwd, { it: ask }, MAX_PRINT, true).prints.it!;
}

/**
 * These names as git writes them, each once: a contract or a report may spell them in another case, which on Windows
 * is the same file. `more`: names git gave for files it no longer lists.
 */
export function asListed(cwd: string, files: readonly string[], more: readonly string[] = []): string[] {
  if (!files.length || process.platform !== "win32") return [...new Set(files)];
  const names = new Map([...listed(cwd).keys(), ...more].map((f) => [inLowerCase(f), f]));
  for (const f of files) if (!names.has(inLowerCase(f))) names.set(inLowerCase(f), f);
  return [...new Set(files.map((f) => names.get(inLowerCase(f))!))];
}

/** Those of these files that git doesn't list, such as ignored ones. */
export function notListed(cwd: string, files: readonly string[]): string[] {
  const all = listed(cwd);
  return files.filter((f) => !all.has(f));
}

/** The values of these files; null when they can't be known. */
export function filesAt(cwd: string, files: readonly string[]): Files | null {
  try {
    return sorted(valuesAt(cwd, files, listed(cwd)));
  } catch {
    return null;
  }
}

/** One value for all files that exist. */
export function digest(files: Files | null): string | null {
  if (!files) return null;
  const there = Object.entries(files).filter(([, v]) => v !== GONE);
  return `2:${createHash("sha256").update(JSON.stringify(there)).digest("hex")}`;
}

/**
 * One value for the files that changed since `base`, exactly as `head` or the working tree has them; with `owned`, only
 * those. Unlike a patch-id it tells whitespace and binary content apart. It is made from what git's diff says about each
 * file, its mode and the id of its content, because that is the same before and after a commit, whatever git does with line
 * ends. Null when it can't be known, as with a submodule.
 */
export function changeDigest(
  cwd: string,
  base: string,
  head: string | null,
  owned: readonly string[] = [],
): string | null {
  try {
    const flags = ["--full-index", "-U0"];
    const diff = owned.length
      ? filteredDiff(cwd, base, head, (f) => scopeViolations([f], owned).length === 0, flags)
      : rangeDiff(cwd, base, head, ["--no-renames", ...flags]);
    const about = diff.split("\n").flatMap((line) => {
      if (/^(?:diff --git |new file mode |deleted file mode |new mode )/.test(line)) return [line];
      const index = /^index [0-9a-f]+\.\.([0-9a-f]+)( \d+)?$/.exec(line);
      return index ? [`${index[1]}${index[2] ?? ""}`] : [];
    });
    // Submodules have no content here, and files in a merge conflict have several.
    if (about.some((l) => / 160000$/.test(l)) || /^(?:\* Unmerged path |diff --(?:cc|combined) )/m.test(diff))
      return null;
    return createHash("sha256").update(about.join("\n")).digest("hex");
  } catch {
    return null;
  }
}

/** The digest of the files a task owns, however many. Not of ignored ones, which often exist in one checkout only. */
export function ownedDigest(cwd: string, owned: readonly string[]): string | null {
  return digest(fingerprint(cwd, owned, Number.POSITIVE_INFINITY).files);
}

/** Are a task's files what they were when `stored` was made, by this version or an older one? */
export function sameOwned(cwd: string, owned: readonly string[], stored: string): boolean {
  return (stored.startsWith("2:") ? ownedDigest(cwd, owned) : ownedContent(cwd, owned)) === stored;
}
