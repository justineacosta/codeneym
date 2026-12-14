# Spike S4: memory storage (`node:sqlite` vs NDJSON)

Date: 2026-12-15. Windows 11, Node v26.7.0. Both stores implement the same `MemoryStore`
interface (`spikes/s4-storage/types.ts`).

| Store | Insert 10k | Search p95 (200 queries, 10k entries) | Two processes writing 5 s concurrently | Lost or corrupted |
|---|---|---|---|---|
| **A: `node:sqlite` (`DatabaseSync`) + FTS5, WAL, `busy_timeout`** | 4.7 s | **4.3 ms** | 10,806 written / 10,806 found | **0** |
| B: NDJSON + lock file + in-memory scan | 3.4 s | 8.3 ms | 13,739 / 13,739 | 0 |

- **FTS5 is available** in Node 26's bundled SQLite (virtual table, `bm25()` ranking).
- **No experimental warning** printed on Node 26. In any case, stderr output wouldn't break a
  stdio MCP server, since stdout carries the protocol. The plan's concern is therefore minor.
- **Node 24:** not installed locally. `.github/workflows/spikes.yml` (`s4-storage`, 3 OSes ×
  Node 24/26) confirms availability and FTS5 on the floor version. *Pending a push.*

## Decision (provisional until the Node 24 CI run)
**A: `node:sqlite` + FTS5** for the memory MCP server: BM25 ranking, twice as fast search, safe
concurrent writers through WAL, and **no native module**, since it's built into Node.

Consequence for **TECH_STACK §4.9** (TD-038): use `node:sqlite` instead of `better-sqlite3`
everywhere local SQLite is needed (memory server, CLI, runner, local backend mode). This removes
the only native dependency from the stack. Drizzle's SQLite support for `node:sqlite` is checked
in P3 (fallback: Drizzle's raw-SQL mode, or keep `better-sqlite3` in the server only).

Fallback if Node 24's `node:sqlite` lacks FTS5 or is unstable: B (NDJSON), which passed every
check with 2× slower search.
