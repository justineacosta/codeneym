// Stable patch identity for verdict binding (PARALLEL_EXECUTION §5): `git patch-id --stable`
// of the reviewed diff. Survives rebases that don't change the code; any code change alters it.

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { lstatSync } from "node:fs";
import { join } from "node:path";
import { CnError } from "./errors.ts";
import { filteredDiff, git, rangeDiff } from "./git.ts";
import { scopeViolations } from "./task.ts";

/** patch-id of the diff base..head (or base..working tree, new files included, when head is null); null when empty. */
export function patchId(cwd: string, base: string, head: string | null): string | null {
  return patchIdOfDiff(cwd, rangeDiff(cwd, base, head));
}

/** patch-id of the part of a diff that touches a task's own files; of the whole diff when it declares none. */
export function taskPatchId(
  cwd: string,
  base: string,
  head: string | null,
  owned: readonly string[],
): string | null {
  if (owned.length === 0) return patchId(cwd, base, head);
  return patchIdOfDiff(
    cwd,
    filteredDiff(cwd, base, head, (f) => scopeViolations([f], owned).length === 0),
  );
}

/** Does the diff touch only files that `owned` covers? */
export function coversDiff(
  cwd: string,
  base: string,
  head: string | null,
  owned: readonly string[],
): boolean {
  const names = rangeDiff(cwd, base, head, ["--no-renames", "--name-only", "-z"]).split("\0").filter(Boolean);
  return owned.length === 0 || scopeViolations(names, owned).length === 0;
}

/**
 * Fingerprint of the content of a task's own files in a checkout, whether committed or not. The same
 * files give the same value in a worktree and in the main tree. Null when it can't be known.
 */
export function ownedContent(cwd: string, owned: readonly string[]): string | null {
  if (owned.length === 0) return null;
  try {
    const listed = git(cwd, ["ls-files", "--cached", "--others", "--exclude-standard", "-z"]).split("\0");
    const files = [...new Set(listed)]
      .filter((f) => f && !/[\r\n]/.test(f) && scopeViolations([f], owned).length === 0)
      .filter((f) => lstatSync(join(cwd, f), { throwIfNoEntry: false })?.isFile())
      .sort();
    const hashes = files.length
      ? git(cwd, ["hash-object", "--stdin-paths"], { input: `${files.join("\n")}\n` })
      : "";
    return createHash("sha256")
      .update(JSON.stringify([files, hashes.trim()]))
      .digest("hex");
  } catch {
    return null;
  }
}

export function patchIdOfDiff(cwd: string, diff: string): string | null {
  if (!diff.trim()) return null;
  try {
    const out = execFileSync("git", ["patch-id", "--stable"], {
      cwd,
      input: diff,
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
      stdio: ["pipe", "pipe", "pipe"],
      windowsHide: true,
      timeout: 30_000,
    }).trim();
    const id = out.split(/\s+/)[0];
    return id && /^[0-9a-f]{40,64}$/.test(id) ? id : null;
  } catch (err) {
    throw new CnError("CN_GIT_FAILED", `git patch-id: ${(err as Error).message.split("\n")[0]}`);
  }
}
