// git via execFile with argument arrays (no shell), HOOKS design §4.2.

import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdtempSync, rmSync, statSync, utimesSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { CnError } from "./errors.ts";
import { isBrowserOutput } from "./paths.ts";

export function git(
  cwd: string,
  args: string[],
  o: { env?: NodeJS.ProcessEnv; input?: string } = {},
): string {
  try {
    return execFileSync("git", args, {
      cwd,
      encoding: "utf8",
      maxBuffer: 32 * 1024 * 1024,
      stdio: [o.input === undefined ? "ignore" : "pipe", "pipe", "pipe"],
      ...(o.input === undefined ? {} : { input: o.input }),
      ...(o.env ? { env: { ...process.env, ...o.env } } : {}),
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

/** Untracked, not-ignored files (optionally limited to `-- paths`), without codeneym's and Claude Code's own. */
export function untrackedFiles(cwd: string, pathArgs: string[] = []): string[] {
  return git(cwd, ["ls-files", "--others", "--exclude-standard", "-z", ...pathArgs])
    .split("\0")
    .filter(Boolean)
    .filter((f) => !f.endsWith("/") && !f.startsWith(".codeneym/") && !f.startsWith(".claude/worktrees/"))
    .filter((f) => !isBrowserOutput(f));
}

/**
 * The diff base..head, or base..working tree when head is null. `git diff <base>` leaves out files git
 * doesn't track yet, so those are marked "intent to add" in a throwaway copy of the index: the result is
 * the diff they will have once committed, and the user's own index stays as it is.
 */
export function rangeDiff(cwd: string, base: string, head: string | null, flags: string[] = []): string {
  return withRange(cwd, base, head, (diff) => diff(flags));
}

/** Like rangeDiff, limited to the files `keep` accepts. A rename counts as a deletion and a new file. */
export function filteredDiff(
  cwd: string,
  base: string,
  head: string | null,
  keep: (file: string) => boolean,
): string {
  return withRange(cwd, base, head, (diff) => {
    const names = diff(["--no-renames", "--name-only", "-z"]).split("\0").filter(Boolean);
    // One section per file, in the same order; content lines never start with "diff --git".
    const parts = diff(["--no-renames"])
      .split(/^(?=diff --git )/m)
      .filter(Boolean);
    // If git printed something else in between, compare everything: stricter, never looser.
    if (parts.length !== names.length) return parts.join("");
    return parts.filter((_, i) => keep(names[i]!)).join("");
  });
}

function withRange(
  cwd: string,
  base: string,
  head: string | null,
  use: (diff: (flags: string[]) => string) => string,
): string {
  const args = (flags: string[]) => [
    "diff",
    "--no-color",
    "--no-ext-diff",
    ...flags,
    base,
    ...(head ? [head] : []),
  ];
  const files = head ? [] : untrackedFiles(cwd);
  if (files.length === 0) return use((flags) => git(cwd, args(flags)));
  const dir = mkdtempSync(join(tmpdir(), "codeneym-index-"));
  try {
    const own = resolve(cwd, git(cwd, ["rev-parse", "--git-path", "index"]).trim());
    const env = { GIT_INDEX_FILE: join(dir, "index"), GIT_LITERAL_PATHSPECS: "1" };
    if (existsSync(own)) {
      copyFileSync(own, env.GIT_INDEX_FILE);
      // git trusts a file's time stamp only if it is older than the index, so a copy that looks newer
      // than the original hides edits made in the same second as the last `git add`.
      const second = Math.floor(statSync(own).mtimeMs / 1000);
      utimesSync(env.GIT_INDEX_FILE, second, second);
    }
    git(cwd, ["add", "--intent-to-add", "--pathspec-from-file=-", "--pathspec-file-nul"], {
      env,
      input: files.join("\0"),
    });
    return use((flags) => git(cwd, args(flags), { env }));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
