// Session evidence ledger (ARCHITECTURE §4.1, schema codeneym.ledger/1).
// Stored at ${CLAUDE_PLUGIN_DATA}/sessions/<session_id>.json. Written by hooks and `ledger waive`.

import { readdirSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import { readJson, withLock, writeJsonAtomic } from "./fsx.ts";
import { ledgerPath, sessionsDir } from "./paths.ts";

export const LEDGER_SCHEMA = "codeneym.ledger/1";
const MAX_RECORDS = 200;

export interface VerifyRecord {
  kind: "verify";
  gen: number;
  cmd: string;
  runner: string;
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
  createdAt: string;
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
}

export function recordVerify(
  l: Ledger,
  r: { cmd: string; runner: string; outcome: "pass" | "fail"; exit: number | null; agentType: string | null },
  now = new Date(),
): void {
  l.records.push({ kind: "verify", gen: l.gen, ...r, at: now.toISOString() });
  if (r.outcome === "pass") l.editsSinceLastPass = 0;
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
}

/**
 * Verified = a `pass` record at the current generation (ARCHITECTURE §3.2). `failed` = the most
 * recent verification at this generation failed. A waiver for the current generation counts.
 */
export function evidence(l: Ledger): Evidence {
  const atGen = l.records.filter((r) => r.gen === l.gen);
  const verifies = l.records.filter((r): r is VerifyRecord => r.kind === "verify");
  const lastPass = [...verifies].reverse().find((r) => r.outcome === "pass");
  // The most recent record at the current generation decides (a waiver after a failure wins,
  // a passing run after a waiver wins).
  const last = atGen[atGen.length - 1];
  const base = { gen: l.gen, editsSinceLastPass: l.editsSinceLastPass, lastPass };
  if (l.gen === 0) return { state: "no-changes", ...base };
  if (last?.kind === "verify" && last.outcome === "pass") return { state: "verified", ...base };
  if (last?.kind === "verify") return { state: "failed", ...base, lastFail: last };
  if (last?.kind === "waiver") return { state: "waived", ...base, waiver: last };
  return { state: "unverified", ...base };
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
