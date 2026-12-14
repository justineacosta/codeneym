import { DatabaseSync } from "node:sqlite";
import type { Entry, MemoryStore } from "./types.ts";

export function openSqliteStore(file: string): MemoryStore {
  const db = new DatabaseSync(file);
  db.exec("PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;");
  db.exec(`CREATE TABLE IF NOT EXISTS entries(id TEXT PRIMARY KEY, project TEXT, kind TEXT, text TEXT, ts INTEGER);
    CREATE VIRTUAL TABLE IF NOT EXISTS entries_fts USING fts5(text, content='entries', content_rowid='rowid');
    CREATE TRIGGER IF NOT EXISTS entries_ai AFTER INSERT ON entries BEGIN INSERT INTO entries_fts(rowid, text) VALUES (new.rowid, new.text); END;`);
  const ins = db.prepare(
    "INSERT OR REPLACE INTO entries(id, project, kind, text, ts) VALUES (?, ?, ?, ?, ?)",
  );
  const q =
    db.prepare(`SELECT e.id, e.text, bm25(entries_fts) AS score FROM entries_fts JOIN entries e ON e.rowid = entries_fts.rowid
    WHERE entries_fts MATCH ? AND e.project = ? ORDER BY score LIMIT ?`);
  return {
    put: (e: Entry) => void ins.run(e.id, e.project, e.kind, e.text, e.ts),
    search: (project, query, limit) =>
      q.all(
        query
          .split(/\s+/)
          .filter(Boolean)
          .map((w) => `"${w.replace(/"/g, "")}"`)
          .join(" OR "),
        project,
        limit,
      ) as Array<{ id: string; text: string; score: number }>,
    close: () => db.close(),
  };
}
