# P0 spikes: results index (2026-12-15)

| Spike | Question | Outcome | Decision | Pending |
|---|---|---|---|---|
| [Platform checks](P0-plugin-platform-checks.md) | engines, optionalDependencies, uninstall data, context delivery | All work as documented; `defaultEnabled:false` also blocks `--plugin-dir` | Confirms TD-022; relaxes TD-036's `optionalDependencies` caution | none |
| [S1](S1-hook-latency.md) | Can Node exec-form hooks meet p95 ≤ 60 ms? | Yes on Windows with a slim bundle (56.8 ms); no with zod classic + pino (94.6 ms). 5/5 startups delivered SessionStart context | TD-005 stands + TD-037 | macOS/Linux numbers and the 20-startup run (`spikes.yml`, needs a push) |
| [S2](S2-mcp-sdk-v2.md) | MCP SDK v2 recipe | Annotations, `_meta`, structured output, `isError` all work; tool called inside Claude Code | TD-010 stands | Negotiated protocol revision (Plan 3) |
| [S3](S3-mcp-http-hono.md) | Streamable HTTP on Hono | Web-standard transport on Hono 5, 20 concurrent calls OK, Host validation 403, Claude Code connected | TD-013 (Hono) stands | OAuth spike at the start of P3 |
| [S4](S4-storage.md) | Memory storage | `node:sqlite` + FTS5: 4.3 ms search p95, 0 lost writes | TD-038 | Node 24 CI run (`spikes.yml`) |
| [S5](S5-command-parser.md) | Command parser | Structural parsers 60/60 with an "opaque program → ask" rule; none fits 60 ms on every call | TD-039 two-tier (pre-filter + sh-syntax) | none |

Model spend during P0 (signed-in local runs): **$1.25 across 9 short headless sessions**.

## P0 gate (TESTING_STRATEGY §12)
| Gate item | Status |
|---|---|
| `pnpm check` green (lint, typecheck, 42 tests, plugin build, contract, skill size, prompt copies, context budget) | ✅ locally (Windows, Node 26) |
| CI on Ubuntu × Node 24/26 (Linux-only by decision, TD-040) | ✅ running on PR #1 |
| Smoke install in real Claude Code | ✅ local (isolated config + one signed-in session); `smoke.yml` for CI with the eval key |
| S1–S5 reports with decisions | ✅ |
| `optionalDependencies` / `engines` behaviour recorded | ✅ |

**Gate verdict:** met locally. Two items stay open until a push: the CI matrix and the
`spikes.yml` Linux numbers (S1 latency on Linux, S4 Node 24). Windows and macOS are measured manually (TD-040). They can't change a decision unless
Node 24 lacks FTS5, in which case TD-038 falls back to NDJSON.
