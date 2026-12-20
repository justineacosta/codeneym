// Append-only run journal: .codeneym/run/<work-id>/journal.md (SECURITY_AND_GOVERNANCE §6).
// One line per event: `time · actor · task · event · outcome`. Redacted before writing.

import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { workDir } from "./paths.ts";
import { redact } from "./redact.ts";

export interface JournalEntry {
  actor: string;
  event: string;
  task?: string | null;
  outcome?: string | null;
}

export function journalPath(projectDir: string, workId: string): string {
  return join(workDir(projectDir, workId), "journal.md");
}

function clean(s: string, max: number): string {
  return redact(
    s
      .replace(/[\r\n]+/g, " ")
      .replace(/·/g, "-")
      .trim(),
  ).slice(0, max);
}

export function formatEntry(e: JournalEntry, now = new Date()): string {
  return [
    now.toISOString().slice(0, 19).replace("T", " "),
    clean(e.actor, 60) || "main",
    clean(e.task ?? "", 12) || "-",
    clean(e.event, 60),
    clean(e.outcome ?? "", 300) || "-",
  ].join(" · ");
}

export function appendJournal(projectDir: string, workId: string, e: JournalEntry, now = new Date()): string {
  const path = journalPath(projectDir, workId);
  if (!existsSync(path)) {
    mkdirSync(workDir(projectDir, workId), { recursive: true });
    appendFileSync(
      path,
      `# Run journal: ${workId}\n\n> Append-only. time · actor · task · event · outcome\n\n`,
      "utf8",
    );
  }
  const line = formatEntry(e, now);
  appendFileSync(path, `- ${line}\n`, "utf8");
  return line;
}

export function readJournal(projectDir: string, workId: string, tail?: number): string[] {
  const path = journalPath(projectDir, workId);
  if (!existsSync(path)) return [];
  const lines = readFileSync(path, "utf8")
    .split(/\r?\n/)
    .filter((l) => l.startsWith("- "))
    .map((l) => l.slice(2));
  return tail ? lines.slice(-tail) : lines;
}
