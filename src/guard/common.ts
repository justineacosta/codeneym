import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { loadProjectConfig, readGuardOptions, stricterDecision } from "../lib/config.ts";
import { type HookInput, projectDir } from "../lib/hook-io.ts";
import { relativeInside } from "../lib/paths.ts";
import type { GuardEnv, Verdict } from "./bash-rules.ts";
import type { WriteEnv } from "./write-rules.ts";

export function guardEnvs(
  input: HookInput | null,
  env: NodeJS.ProcessEnv = process.env,
): { bash: GuardEnv; write: WriteEnv } {
  const project = projectDir(input, env);
  const opts = readGuardOptions(env);
  const cfg = loadProjectConfig(project).config;
  const home = homedir();
  const lines = (args: string[], cwd: string): string[] =>
    execFileSync("git", args, {
      cwd,
      timeout: 1500,
      maxBuffer: 16 * 1024 * 1024,
      stdio: ["ignore", "pipe", "ignore"],
      windowsHide: true,
    })
      .toString()
      .split("\0")
      .filter(Boolean);
  let branch: string | null | undefined;
  let dirty: boolean | null | undefined;
  return {
    bash: {
      project,
      cwd: input?.cwd || project,
      destructive: stricterDecision(opts.destructive, cfg.guard.destructive),
      protectedBranches: cfg.guard.protectedBranches,
      home,
      currentBranch: () => {
        if (branch !== undefined) return branch;
        branch = readBranch(project);
        return branch;
      },
      isDirty: () => {
        if (dirty !== undefined) return dirty;
        try {
          const out = execFileSync("git", ["status", "--porcelain", "--untracked-files=no"], {
            cwd: input?.cwd || project,
            timeout: 1500,
            stdio: ["ignore", "pipe", "ignore"],
            windowsHide: true,
          }).toString();
          dirty = out.trim().length > 0;
        } catch {
          dirty = null;
        }
        return dirty;
      },
      withoutCopy: (paths, cwd) => {
        const found = new Set<string>();
        for (const p of paths) {
          const abs = resolve(cwd, p);
          const rel = relativeInside(project, abs);
          if (rel === null) continue; // other rules cover paths outside the project
          try {
            const args = [
              "ls-files",
              "--others",
              "--exclude-standard",
              "-z",
              "--",
              rel === "" ? "." : `./${rel}`,
            ];
            for (const f of lines(args, project)) found.add(f);
          } catch {
            // Not a repository, or git is missing or too slow: the normal permissions decide.
          }
        }
        return [...found];
      },
      changed: (paths, cwd, staged) => {
        try {
          return lines(["diff", "--name-only", "-z", ...(staged ? ["HEAD"] : []), "--", ...paths], cwd);
        } catch {
          return []; // not a repository, or no commit yet: the normal permissions decide
        }
      },
      // Switching a rule off would loosen a project that wants these commands blocked.
      skip: cfg.guard.destructive === "deny" ? [] : opts.skipRules,
    },
    write: { project, home, secrets: opts.secrets, protectedPaths: cfg.guard.protectedPaths },
  };
}

/** Read the current branch from .git/HEAD without spawning git (handles linked worktrees). */
export function readBranch(project: string): string | null {
  try {
    let gitDir = join(project, ".git");
    let head: string;
    try {
      head = readFileSync(join(gitDir, "HEAD"), "utf8");
    } catch {
      const pointer = readFileSync(gitDir, "utf8"); // worktree: "gitdir: <path>"
      const m = /^gitdir:\s*(.+)$/m.exec(pointer);
      if (!m) return null;
      gitDir = m[1]!.trim();
      head = readFileSync(join(gitDir, "HEAD"), "utf8");
    }
    const m = /^ref:\s*refs\/heads\/(.+)$/m.exec(head.trim());
    return m ? m[1]!.trim() : null;
  } catch {
    return null;
  }
}

export function toOutput(v: Verdict | null): Record<string, unknown> | undefined {
  if (!v) return undefined;
  return {
    hookSpecificOutput: {
      hookEventName: "PreToolUse",
      permissionDecision: v.decision,
      permissionDecisionReason: `codeneym-guard [${v.rule}]: ${v.reason}`,
    },
  };
}

/** Opt-in fail-closed: internal errors become a deny (never for spawn failures, which can't reach us). */
export function failClosedOutput(env: NodeJS.ProcessEnv = process.env): Record<string, unknown> | undefined {
  if (!readGuardOptions(env).failClosed) return undefined;
  return toOutput({
    decision: "deny",
    rule: "internal-error",
    reason:
      "the guard could not analyse this call and failClosed is on, so it is blocked. Retry, or turn failClosed off in /plugin settings.",
  });
}
