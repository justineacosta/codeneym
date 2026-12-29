import { realpathSync, statSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";

/** Convert any native path to forward slashes for output and glob matching. */
export function toPosix(p: string): string {
  return p.split(sep).join("/").replace(/\\/g, "/");
}

/** The real location of a path: symlinks, junctions and Windows short names resolved, also when its last parts don't exist yet. */
export function realPlace(p: string): string {
  const abs = resolve(p);
  try {
    return realpathSync.native(abs);
  } catch {
    const parent = dirname(abs);
    return parent === abs ? abs : join(realPlace(parent), relative(parent, abs));
  }
}

/** Do two paths name the same folder or file? */
export function samePlace(a: string, b: string): boolean {
  return relative(realPlace(a), realPlace(b)) === "";
}

/**
 * Return `target` relative to `root` in POSIX form, or `null` when it lies outside `root`.
 * Comparison is case-insensitive on Windows, where the file system is. A path that only looks
 * outside, because it uses another name for the same folder, counts as inside.
 */
export function relativeInside(root: string, target: string): string | null {
  const absRoot = resolve(root);
  const absTarget = isAbsolute(target) ? resolve(target) : resolve(absRoot, target);
  return below(absRoot, absTarget) ?? below(realPlace(absRoot), realPlace(absTarget));
}

function below(absRoot: string, absTarget: string): string | null {
  // path.win32.relative already compares case-insensitively.
  const rel = relative(absRoot, absTarget);
  if (rel === "") return "";
  if (rel.startsWith("..") || isAbsolute(rel)) return null;
  return toPosix(rel);
}

/** Which paths, relative to `root`, are folders that exist? */
export const foldersIn = (root: string) => (path: string) =>
  statSync(join(root, path), { throwIfNoEntry: false })?.isDirectory() ?? false;

/**
 * A picture, snapshot or log that Playwright wrote. Newer versions keep git from seeing them, older ones don't.
 * By name and type, so that code put into that folder still counts as a change.
 */
export function isBrowserOutput(file: string): boolean {
  return /^\.playwright-mcp\/[\w.-]+\.(?:ya?ml|log|png|jpe?g|webp|pdf|webm)$/i.test(file);
}

/** Session ids come from Claude Code; keep only safe file-name characters. */
export function safeSessionId(id: string): string | null {
  const clean = id.trim();
  if (!/^[A-Za-z0-9_.-]{1,128}$/.test(clean) || clean.includes("..")) return null;
  return clean;
}

export function sessionsDir(dataDir: string): string {
  return join(dataDir, "sessions");
}

export function ledgerPath(dataDir: string, sessionId: string): string {
  return join(sessionsDir(dataDir), `${sessionId}.json`);
}

export function logsDir(dataDir: string): string {
  return join(dataDir, "logs");
}

export function codeneymDir(projectDir: string): string {
  return join(projectDir, ".codeneym");
}

export function runDir(projectDir: string): string {
  return join(projectDir, ".codeneym", "run");
}

export function workDir(projectDir: string, workId: string): string {
  return join(runDir(projectDir), workId);
}

export const WORK_ID_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;
