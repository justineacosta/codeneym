// git via execFile with argument arrays (no shell), HOOKS design §4.2.

import { execFileSync } from "node:child_process";
import { CnError } from "./errors.ts";

export function git(cwd: string, args: string[], maxBuffer = 32 * 1024 * 1024): string {
  try {
    return execFileSync("git", args, {
      cwd,
      encoding: "utf8",
      maxBuffer,
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
      timeout: 30_000,
    });
  } catch (err) {
    const e = err as { code?: string; stderr?: string };
    if (e.code === "ENOENT") throw new CnError("CN_GIT_FAILED", "git is not installed or not on PATH", 2);
    throw new CnError(
      "CN_GIT_FAILED",
      `git ${args[0]}: ${(e.stderr ?? "").toString().trim().split("\n")[0] ?? ""}`,
    );
  }
}

export function gitRoot(cwd: string): string {
  try {
    return git(cwd, ["rev-parse", "--show-toplevel"]).trim();
  } catch (err) {
    if (err instanceof CnError && err.message.includes("not installed")) throw err;
    throw new CnError("CN_GIT_NOT_A_REPO", undefined, 2);
  }
}

/** Resolve a ref to a commit SHA, or throw CN_GIT_INVALID_RANGE (exit 3). */
export function resolveRef(cwd: string, ref: string): string {
  if (!/^[A-Za-z0-9._/@{}~^:+-]{1,200}$/.test(ref) || ref.startsWith("-")) {
    throw new CnError("CN_GIT_INVALID_RANGE", `unsafe ref ${JSON.stringify(ref)}`, 3);
  }
  try {
    return git(cwd, ["rev-parse", "--verify", "--quiet", `${ref}^{commit}`]).trim();
  } catch {
    throw new CnError("CN_GIT_INVALID_RANGE", `cannot resolve ${JSON.stringify(ref)}`, 3);
  }
}
