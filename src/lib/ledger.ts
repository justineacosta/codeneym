// Session evidence ledger (ARCHITECTURE §4.1, schema codeneym.ledger/1).
// Stored at ${CLAUDE_PLUGIN_DATA}/sessions/<session_id>.json. Written by hooks and `ledger waive`.

import { readdirSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import type { BrowserRecord } from "./browser.ts";
import { type Enforcement, loadProjectConfig } from "./config.ts";
import { readJson, withLock, writeJsonAtomic } from "./fsx.ts";
import { matchesAny } from "./glob.ts";
import { ledgerPath, sessionsDir } from "./paths.ts";
import { changedBetween, type TreeState, treeState } from "./tree.ts";

export const LEDGER_SCHEMA = "codeneym.ledger/1";
const MAX_RECORDS = 200;

export interface VerifyRecord {
  kind: "verify";
  gen: number;
  cmd: string;
  runner: string;
  /** Every runner a passing `a && b` line covered; absent when it is only `runner`. */
  runners?: string[];
  /** Only linters, formatters or type checkers ran. */
  static?: true;
  outcome: "pass" | "fail";
  exit: number | null;
  agentType: string | null;
  at: string;
}

export interface WaiverRecord {
  kind: "waiver";
  gen: number;
  reason: string;
  at: string;
  shown?: boolean;
}

export type LedgerRecord = VerifyRecord | WaiverRecord;

export interface Ledger {
  schema: typeof LEDGER_SCHEMA;
  sessionId: string;
  cwd: string;
  gen: number;
  editsSinceLastPass: number;
  lastEdit: { gen: number; path: string; agentType: string | null; at: string } | null;
  records: LedgerRecord[];
  stopGate: { gen: number; blocks: number; advisedGen: number };
  lastHookAt: string | null;
  /** The user's own evidence level as the last hook got it: Claude Code gives options to hooks only. */
  enforcement?: Enforcement;
  createdAt: string;
  /** The files when edits outside the edit tools were last looked for; null when unknown. */
  tree?: TreeState | null;
  /** A shell command that isn't a check ran since then, so files may have changed. */
  shell?: boolean;
  /** When the last of those commands ended. */
  shellAt?: string;
  /** What the browser showed. Not part of the evidence state. */
  browser?: BrowserRecord[];
  /** Hashes of texts aimed at AI agents that the user was already told about. */
  planted?: string[];
  /** Hashes of the last page snapshot's lines, to see what an action changed. */
  browserPage?: string[] | null;
  /** An edit tool changed a file since then; that change is already counted. */
  edited?: boolean;
}

export function newLedger(sessionId: string, cwd: string, now = new Date()): Ledger {
  return {
    schema: LEDGER_SCHEMA,
    sessionId,
    cwd,
    gen: 0,
    editsSinceLastPass: 0,
    lastEdit: null,
    records: [],
    stopGate: { gen: 0, blocks: 0, advisedGen: 0 },
    lastHookAt: null,
    createdAt: now.toISOString(),
  };
}

function isLedger(v: unknown): v is Ledger {
  return (
    typeof v === "object" &&
    v !== null &&
    (v as Ledger).schema === LEDGER_SCHEMA &&
    typeof (v as Ledger).gen === "number" &&
    Array.isArray((v as Ledger).records)
  );
}

export function readLedger(dataDir: string, sessionId: string): Ledger | undefined {
  const v = readJson(ledgerPath(dataDir, sessionId));
  if (!isLedger(v)) return undefined;
  // Fill fields added after the first v1 drafts.
  v.stopGate ??= { gen: 0, blocks: 0, advisedGen: 0 };
  v.stopGate.advisedGen ??= 0;
  v.editsSinceLastPass ??= 0;
  return v;
}

/** Read-modify-write under the per-session lock. Creates the ledger if missing. */
export function updateLedger<T>(dataDir: string, sessionId: string, cwd: string, fn: (l: Ledger) => T): T {
  const path = ledgerPath(dataDir, sessionId);
  return withLock(path, () => {
    const ledger = readLedger(dataDir, sessionId) ?? newLedger(sessionId, cwd);
    const result = fn(ledger);
    if (ledger.records.length > MAX_RECORDS) ledger.records = ledger.records.slice(-MAX_RECORDS);
    writeJsonAtomic(path, ledger);
    return result;
  });
}

export function recordEdit(l: Ledger, path: string, agentType: string | null, now = new Date()): void {
  l.gen += 1;
  l.editsSinceLastPass += 1;
  l.lastEdit = { gen: l.gen, path, agentType, at: now.toISOString() };
  l.edited = true;
}

export interface Look {
  tree: TreeState | null;
  keep: (file: string) => boolean;
}

/** Look at the project's files. Slow (it runs git), so do it before taking the ledger's lock. */
export function lookAtTree(cwd: string): Look {
  const { ignore } = loadProjectConfig(cwd).config.evidence;
  const keep = (f: string) => !matchesAny(f, ignore);
  return { tree: treeState(cwd, keep), keep };
}

/**
 * Look for edits that no edit tool made, and count them as one change. Files that changed although
 * only checks ran were written by those checks (reports, caches): they become the new baseline.
 */
export function observeTree(l: Ledger, { tree, keep }: Look, now = new Date()): void {
  if (tree && l.tree && l.shell && !l.edited) {
    let changed: string[] = [];
    try {
      changed = changedBetween(l.cwd, l.tree, tree, keep);
    } catch {
      // The old commit is gone (history rewritten and pruned): start from here.
    }
    if (changed.length > 0) recordEdit(l, changed[0]!, null, now);
  }
  l.tree = tree;
  l.shell = false;
  l.edited = false;
}

/** The ledger with shell edits counted, for readers outside the hooks. */
export function currentLedger(dataDir: string, sessionId: string): Ledger | undefined {
  const l = readLedger(dataDir, sessionId);
  if (!l?.shell) return l;
  const look = lookAtTree(l.cwd);
  return updateLedger(dataDir, sessionId, l.cwd, (x) => {
    observeTree(x, look);
    return x;
  });
}

export function recordVerify(
  l: Ledger,
  r: Omit<VerifyRecord, "kind" | "gen" | "at"> & { gen?: number },
  now = new Date(),
): void {
  l.records.push({ kind: "verify", gen: l.gen, ...r, at: now.toISOString() });
  if (r.outcome === "pass" && !r.static && (r.gen ?? l.gen) === l.gen) l.editsSinceLastPass = 0;
}

/**
 * Look at the files, and tell which generation a check that began at `began` has tested. Code that
 * changed while it ran may not have been in it, so its result belongs to the generation before.
 */
export function testedGen(l: Ledger, look: Look, began: Date | null, now = new Date()): number {
  const after = (at?: string) => began !== null && at !== undefined && Date.parse(at) > began.getTime();
  const edited = after(l.lastEdit?.at);
  const shell = l.shell === true && after(l.shellAt);
  const before = l.gen;
  observeTree(l, look, now);
  return edited ? before - 1 : shell ? before : l.gen;
}

export function recordWaiver(l: Ledger, reason: string, now = new Date()): void {
  l.records.push({ kind: "waiver", gen: l.gen, reason, at: now.toISOString() });
}

export type EvidenceState = "no-changes" | "verified" | "waived" | "failed" | "unverified";

export interface Evidence {
  state: EvidenceState;
  gen: number;
  editsSinceLastPass: number;
  lastPass?: VerifyRecord;
  lastFail?: VerifyRecord;
  waiver?: WaiverRecord;
  /** Required checks without a pass at this generation, when only they keep it from being verified. */
  missing?: string[];
  /** The linter or type checker that passed, when no test has run at this generation. */
  untested?: string;
}

/**
 * Verified = a `pass` record at the current generation (ARCHITECTURE §3.2) and no open failure.
 * A failure stays open until the same runner passes: another check passing says nothing about it.
 * A waiver covers the failures before it, and the state stays `waived` while one of them is open.
 * With `required`, each of those checks needs its own pass (`verify.required: "all"`).
 * Linters and type checkers alone aren't enough, unless they are what `required` asks for.
 */
export function evidence(l: Ledger, required: readonly string[] = []): Evidence {
  const atGen = l.records.filter((r) => r.gen === l.gen);
  const verifies = l.records.filter((r): r is VerifyRecord => r.kind === "verify");
  const lastPass = [...verifies].reverse().find((r) => r.outcome === "pass" && !r.static);
  const last = atGen[atGen.length - 1];
  const open = new Map<string, VerifyRecord>();
  const waived = new Map<string, VerifyRecord>();
  const passed = new Set<string>();
  let waiver: WaiverRecord | undefined;
  // Since the last waiver.
  let tested = false;
  let untested: string | undefined;
  for (const r of atGen) {
    if (r.kind === "waiver") {
      waiver = r;
      for (const [k, f] of open) waived.set(k, f);
      open.clear();
      tested = false;
    } else if (r.outcome === "fail") {
      // Re-inserted, so the most recent failure is the last entry.
      open.delete(r.runner);
      open.set(r.runner, r);
    } else {
      if (r.static) untested = r.runner;
      else tested = true;
      for (const k of r.runners ?? [r.runner]) {
        open.delete(k);
        waived.delete(k);
        passed.add(k);
      }
    }
  }
  const base = { gen: l.gen, editsSinceLastPass: l.editsSinceLastPass, lastPass };
  if (l.gen === 0) return { state: "no-changes", ...base };
  const lastFail = [...open.values()].at(-1);
  if (lastFail) return { state: "failed", ...base, lastFail };
  if (waiver && (waived.size > 0 || last === waiver || (!tested && required.length === 0)))
    return { state: "waived", ...base, waiver };
  const missing = required.filter((k) => !passed.has(k));
  if (last && missing.length > 0) return { state: "unverified", ...base, missing };
  if (tested || (last && required.length > 0)) return { state: "verified", ...base };
  return { state: "unverified", ...base, ...(untested ? { untested } : {}) };
}

/** Delete ledgers whose last modification is older than `days`. Returns the number removed. */
export function pruneLedgers(dataDir: string, days: number, now = Date.now()): number {
  let removed = 0;
  let names: string[];
  try {
    names = readdirSync(sessionsDir(dataDir));
  } catch {
    return 0;
  }
  for (const n of names) {
    if (!n.endsWith(".json")) continue;
    const p = join(sessionsDir(dataDir), n);
    try {
      if (now - statSync(p).mtimeMs > days * 86_400_000) {
        rmSync(p, { force: true });
        removed++;
      }
    } catch {
      // ignore races with other sessions
    }
  }
  return removed;
}
