# codeneym repository: notes for Claude

- This repo is a Claude Code plugin marketplace. Plugins live in `plugins/`; TypeScript sources in
  `src/`; dev scripts in `scripts/`; tests in `tests/`; behavioural evals in `evals/`.
- Never hand-edit `plugins/*/dist/`. Edit `src/` and run `pnpm build`.
- Before claiming a change works, run `pnpm check` (or the narrower `pnpm test` / `pnpm check:static`)
  and report the result.
- Skills must pass `pnpm check:skills` (anatomy, budgets, no `$<digit>` placeholders, links).
- The approved design is in `docs/architecture/`; deviations go into
  `docs/architecture/TECHNICAL_DECISIONS.md` and the Stage 3 reports.
- Don't add runtime dependencies, network calls or telemetry.
