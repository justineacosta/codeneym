# Spike S1: hook latency and Windows/PATH behaviour

Date: 2026-12-15. Measured on a Windows 11 developer machine (Node v26.7.0, Claude Code 2.1.346).
Every number is a cold `node <bundle>.mjs` process spawned with piped stdin, including process
creation: what Claude Code pays per hook call. The machine was under normal desktop load, so
absolute numbers vary by about ±10 ms between runs. Comparisons were therefore made
**interleaved** (round-robin across variants within one run, 500 iterations).

## Results (Windows, interleaved, n = 500)

| Variant | Bundle | p50 | p95 | p99 |
|---|---|---|---|---|
| empty script (bare Node startup) | ~0 KB | 38.8 ms | 47.3 ms | 56.2 ms |
| **policy-shaped with `zod/mini`** (200 regex rules, schema validation) | **34 KB** | **46.9 ms** | **56.8 ms** | **68.6 ms** |
| policy-shaped with full `zod` + pino (P0 hook-kit as built) | 918 KB | 75.2 ms | 94.6 ms | 112.5 ms |

Earlier single runs (n = 1,000) of the full-zod hook-kit build gave p95 73–77 ms (minimal and
policy-shaped). Stubbing pino alone saved little (765 KB, p95 ≈ 85 ms). A V8 compile-cache loader
(`module.enableCompileCache`) helped only in combination with the slim build (p95 78 ms vs 85 ms)
and is not worth its complexity next to the zod/mini result.

**Where the time goes:** bare Node startup is about 39 ms p50 on Windows. The bundle size, almost
entirely **zod 4 classic (834 KB of 860 KB input)**, adds about 30 ms of parse and compile time.

## Decision
- **TD-005 stands** (Node exec-form hooks), with a new constraint, **TD-037**:
  *Hook entry bundles must not include `zod` classic or `pino`.* Hot-path hooks validate input
  with `zod/mini` and log through a tiny append-only NDJSON writer, with redaction (the
  `@codeneym/telemetry` redaction functions are dependency-free and reusable). MCP servers, the
  CLI and the runner keep full zod and pino.
- **Budget check:** zod/mini policy-shaped p95 **56.8 ms ≤ 60 ms**, p99 **68.6 ms ≤ 150 ms** on
  Windows (the slowest platform for process spawn). macOS and Linux are expected to be faster;
  confirm with `.github/workflows/spikes.yml` (s1-latency matrix, manual dispatch). *Pending:
  needs a push to run.*
- **Plan 2 work item:** refactor `@codeneym/hook-kit` to `zod/mini` schemas (the shared hook
  schemas get a mini variant) and a lazy minimal logger. Add a CI gate failing any hook bundle
  > 100 KB.
- **The fallback ladder** (mod `tool.check`, then Bun binaries) is **provisionally not needed**.
  The margin is thin: 56.8 ms is 3.2 ms under budget, with ±10 ms run-to-run noise, from one
  Windows machine on Node 26. Plan 2 re-measures the real guard bundle on the CI matrix before
  this is final.
- **Known gap:** the P0 `@codeneym/hook-kit` and the hello hook still bundle zod classic and
  pino (918 KB), so they don't yet meet TD-037. Plan 2's first task converts hook-kit.

## Broken / empty PATH
- **5 of 5** real headless Claude Code startups on Windows (`--plugin-dir`, signed in) ran the
  SessionStart hook and delivered its context (`hook_response`, exit 0). Cost $0.43. The
  20-startup run moves to CI.
- `node` resolves from PATH in Claude Code's hook environment here. When PATH is empty, `node`
  can't be resolved by name (expected), but invoking it by absolute path works.
- **Mitigation kept as designed:** startup context hooks fail open; guard PreToolUse fails closed
  (`onFailure:"block"`). `doctor` checks `node` on PATH. The issue superpowers cites
  (anthropics/claude-code#43127) did not reproduce in 5 runs; CI repeats it 20× per OS.
