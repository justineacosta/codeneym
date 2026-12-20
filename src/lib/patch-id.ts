// Stable patch identity for verdict binding (PARALLEL_EXECUTION §5): `git patch-id --stable`
// of the reviewed diff. Survives rebases that don't change the code; any code change alters it.

import { execFileSync } from "node:child_process";
import { CnError } from "./errors.ts";
import { git } from "./git.ts";

/** patch-id of the diff base..head (or base..working tree when head is null); null for an empty diff. */
export function patchId(cwd: string, base: string, head: string | null): string | null {
  const diff = git(cwd, ["diff", "--no-color", "--no-ext-diff", base, ...(head ? [head] : [])]);
  return patchIdOfDiff(cwd, diff);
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
