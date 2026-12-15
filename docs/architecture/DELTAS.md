# codeneym: Stage 3 Documentation Deltas

> Stage 3 entry checklist item 2 (DEVELOPMENT_ROADMAP §2). Date: 2026-12-15.
> Method: re-downloaded the official pages listed below from `https://code.claude.com/docs/en/<page>.md`
> and diffed them line by line against the 2026-12-14 cache that Stage 2 was verified against.

## 1. Pages re-checked

| Page | Changed lines | Design impact |
|---|---|---|
| `hooks` | 0 | none |
| `skills` | 10 | Wording only: the "features that don't apply to MCP skills" list was rephrased. Same content (`${CLAUDE_SESSION_ID}` still not substituted for MCP skills; plugin skills unaffected). |
| `sub-agents` | 0 | none |
| `workflows` | 17 | Resume semantics reworded ("Resume a run"; failed runs, including usage-limit failures, rerun later agents). No API change. `review-lenses.js` fallback design unchanged. |
| `plugin-evals` | 0 | none |
| `headless` | 0 | none |
| `plugins/manifest-reference` | 0 | none. Re-read for implementation: `userConfig` option fields are strict, and `title` **and `description` are required** for every option. |
| `plugins/marketplace-reference` | 0 | none |
| `plugins/components` | 0 | none |
| `plugins/loading` | 0 | none |
| `plugins/dependencies` | 0 | none |

## 2. Release check (entry checklist item 3)

- Latest release in the changelog: **2.1.347**. Installed locally: **2.1.346**.
- Relevant 2.1.347 notes:
  - `$N` argument placeholders: `$N` is now one digit, and `$N` right after capitals stays literal.
    **Implementation rule:** codeneym skills use `$ARGUMENTS` only, never `$1`-style placeholders,
    and never write prices or literal `$<digit>` text in skill bodies. Enforced by `check-skills`.
  - Fixed: subagents couldn't write `.md` files whose names start with `report`, `summary`,
    `findings` or `analysis`. On 2.1.346 this bug is present. **Implementation rule:** run-workspace
    files written by agents use names that don't start with those words (`task-<n>-report.md`,
    `review-<n>.md`, `research-<slug>.md`). Enforced by naming in the CLI and skills.
- **`engines` floor stays `>=2.1.346`**: it's the version installed here and the version every
  live test in Stage 3 runs against. Raising it to 2.1.347 would make the plugin refuse to load on
  the only version we can test.

## 3. Result

No design change required. Two implementation rules added above. Stage 2 documents stay the source
of truth.
