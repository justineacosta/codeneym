# codeneym repository: notes for Claude

- This repo is a Claude Code plugin marketplace. Plugins live in `plugins/`; TypeScript sources in
  `src/`; dev scripts in `scripts/`; tests in `tests/`; behavioural evals in `evals/`.
- Never hand-edit `plugins/*/dist/`. Edit `src/` and run `pnpm build`.
- Before claiming a change works, run `pnpm check` (or the narrower `pnpm test` / `pnpm check:static`)
  and report the result.
- Skills must pass `pnpm check:skills` (anatomy, budgets, no `$<digit>` placeholders, links).
- One document per topic: `docs/*.md`, listed in the README. New design decisions go into
  `docs/ARCHITECTURE.md` (Decisions). `docs/archive/` holds records of earlier stages; don't update it.
- Don't add runtime dependencies, network calls or telemetry.
