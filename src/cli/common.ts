// Helpers shared by the CLI command modules (commands.ts, orchestration.ts).

import { dirname, resolve } from "node:path";
import { CnError } from "../lib/errors.ts";
import { gitRoot } from "../lib/git.ts";
import { safeSessionId, WORK_ID_RE } from "../lib/paths.ts";
import { brokenFiles } from "../lib/run.ts";
import { loadWork, readRecordedSession, type WorkState } from "../lib/workspace.ts";
import { type Parsed, req, str } from "./args.ts";

export interface Result {
  exit: number;
  text: string;
  json: Record<string, unknown>;
}

export function ok(cmd: string, text: string, data: Record<string, unknown> = {}, exit = 0): Result {
  return { exit, text, json: { schema: `codeneym.${cmd}/1`, ok: exit === 0, ...data } };
}

/** Project root: --project, else the git root of the cwd, else the cwd. */
export function project(p: Parsed): string {
  const explicit = str(p, "project");
  if (explicit) return resolve(explicit);
  try {
    return gitRoot(process.cwd());
  } catch {
    return process.cwd();
  }
}

/** Plugin root: --plugin-root, else two levels above the running dist/cli.mjs. */
export function pluginRoot(p: Parsed): string {
  const given = str(p, "plugin-root");
  if (given && !given.includes("${")) return resolve(given);
  const script = process.argv[1] ?? "";
  return resolve(dirname(script), "..");
}

export function workId(p: Parsed): string {
  const id = req(p, "work");
  if (!WORK_ID_RE.test(id)) throw new CnError("CN_WORK_INVALID_ID", JSON.stringify(id), 2);
  return id;
}

/** Lines about damaged files, for commands that look at every work item and leave those out. */
export function brokenNotes(root: string): string[] {
  return brokenFiles(root).map((f) => `WARNING: can't read ${f}; it was left out.`);
}

export function requireWork(root: string, id: string): WorkState {
  const w = loadWork(root, id);
  if (!w) throw new CnError("CN_WORK_NOT_FOUND", id, 1);
  return w;
}

/** Session id: --session unless missing or an unsubstituted placeholder; else .codeneym/run/.session. */
export function sessionId(p: Parsed, root: string): string {
  const given = str(p, "session");
  const candidate = given && !given.includes("${") ? given : readRecordedSession(root);
  const safe = candidate ? safeSessionId(candidate) : null;
  if (!safe) throw new CnError("CN_LEDGER_SESSION_UNKNOWN", undefined, 4);
  return safe;
}

export function dataDir(p: Parsed): string {
  const d = req(p, "data-dir");
  if (d.includes("${"))
    throw new CnError(
      "CN_ARG_INVALID",
      "--data-dir still contains a placeholder; pass the plugin data path",
      2,
    );
  return resolve(d);
}

/** --data-dir when given and usable, else null (optional ledger access). */
export function optionalDataDir(p: Parsed): string | null {
  const d = str(p, "data-dir");
  return d && !d.includes("${") ? resolve(d) : null;
}

export function csv(v: string | undefined): string[] {
  return (v ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}
