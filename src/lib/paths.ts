import { isAbsolute, join, relative, resolve, sep } from "node:path";

/** Convert any native path to forward slashes for output and glob matching. */
export function toPosix(p: string): string {
  return p.split(sep).join("/").replace(/\\/g, "/");
}

/**
 * Return `target` relative to `root` in POSIX form, or `null` when it lies outside `root`.
 * Comparison is case-insensitive on Windows, where the file system is.
 */
export function relativeInside(root: string, target: string): string | null {
  const absRoot = resolve(root);
  const absTarget = isAbsolute(target) ? resolve(target) : resolve(absRoot, target);
  // path.win32.relative already compares case-insensitively.
  const rel = relative(absRoot, absTarget);
  if (rel === "") return "";
  if (rel.startsWith("..") || isAbsolute(rel)) return null;
  return toPosix(rel);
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
