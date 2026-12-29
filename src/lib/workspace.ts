// Run workspace: .codeneym/run/<work-id>/ (ARCHITECTURE §4, PROJECT_STRUCTURE §6).

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Track } from "./config.ts";
import { CnError } from "./errors.ts";
import { readStored, type Stored, writeJsonAtomic } from "./fsx.ts";
import { codeneymDir, runDir, WORK_ID_RE, workDir } from "./paths.ts";

export const WORK_SCHEMA = "codeneym.work/1";
export const PHASES = ["orient", "define", "plan", "build", "verify", "review", "release", "done"] as const;
export type Phase = (typeof PHASES)[number];

export interface WorkState {
  schema: typeof WORK_SCHEMA;
  id: string;
  title: string;
  track: Track;
  phase: Phase;
  status: "active" | "done" | "abandoned";
  artifacts: { spec?: string; plan?: string; planHash?: string };
  tasks: { total: number; done: number[] };
  createdAt: string;
  updatedAt: string;
}

export function isWorkState(v: unknown): v is WorkState {
  return (
    typeof v === "object" &&
    v !== null &&
    (v as WorkState).schema === WORK_SCHEMA &&
    typeof (v as WorkState).id === "string" &&
    typeof (v as WorkState).artifacts === "object" &&
    typeof (v as WorkState).tasks === "object"
  );
}

const storedWork = (projectDir: string, id: string): Stored<WorkState> =>
  readStored(join(workDir(projectDir, id), "state.json"), isWorkState);

export function unreadable(id: string, file: string): CnError {
  return new CnError(
    "CN_STATE_UNREADABLE",
    `.codeneym/run/${id}/${file}: repair it, or move it away to start again`,
    9,
  );
}

/** A work item that can't be read is an error, never "no such item": the next command would replace it. */
export function loadWork(projectDir: string, id: string): WorkState | undefined {
  const s = storedWork(projectDir, id);
  if (s.state === "broken") throw unreadable(id, "state.json");
  return s.state === "ok" ? s.value : undefined;
}

export function writeWork(projectDir: string, w: WorkState): void {
  writeJsonAtomic(join(workDir(projectDir, w.id), "state.json"), w);
}

/** Every work item's folder with what its state file says. */
export function workItems(projectDir: string): { id: string; stored: Stored<WorkState> }[] {
  try {
    return readdirSync(runDir(projectDir), { withFileTypes: true })
      .filter((d) => d.isDirectory() && WORK_ID_RE.test(d.name))
      .map((d) => ({ id: d.name, stored: storedWork(projectDir, d.name) }));
  } catch {
    return [];
  }
}

export function listWork(projectDir: string): WorkState[] {
  return workItems(projectDir)
    .flatMap(({ stored }) => (stored.state === "ok" ? [stored.value] : []))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function activeWork(projectDir: string): WorkState | undefined {
  return listWork(projectDir).find((w) => w.status === "active");
}

/** Ensure .codeneym/ and its .gitignore exist (ignores run/). */
export function ensureCodeneymDir(projectDir: string): void {
  const dir = codeneymDir(projectDir);
  mkdirSync(join(dir, "run"), { recursive: true });
  const gi = join(dir, ".gitignore");
  if (!existsSync(gi)) writeFileSync(gi, "# codeneym run workspace (local only)\nrun/\n", "utf8");
}

/** Next free sequence number for files named `<prefix>-<n>.md` in a work dir. */
export function nextSeq(projectDir: string, id: string, prefix: string): number {
  let max = 0;
  try {
    for (const n of readdirSync(workDir(projectDir, id))) {
      const m = new RegExp(`^${prefix}-(\\d+)\\.md$`).exec(n);
      if (m) max = Math.max(max, Number(m[1]));
    }
  } catch {
    // none yet
  }
  return max + 1;
}

export function sessionFile(projectDir: string): string {
  return join(runDir(projectDir), ".session");
}

export function readRecordedSession(projectDir: string): string | null {
  try {
    const s = readFileSync(sessionFile(projectDir), "utf8").trim();
    return s || null;
  } catch {
    return null;
  }
}

/** Stable fingerprint of a plan (line endings normalised). */
export function planHash(md: string): string {
  return createHash("sha256").update(md.replace(/\r\n/g, "\n")).digest("hex").slice(0, 16);
}
